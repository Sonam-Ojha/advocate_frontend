import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TFunction } from 'i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fileProblem } from '@/features/documents/format'
import { adjustCrop, rotateCropClockwise } from '@/features/documents/forms'
import type { DocumentDetail, DocumentFolder, DocumentItem, DocumentVersion } from '@/features/documents/types'
import type { LegalCase, Paginated } from '@/features/practice/types'
import { filenameFromDisposition } from '@/lib/api/client'
import { makeUser, renderRoute } from '@/test/utils'

type Request = { method: string; path: string; search: URLSearchParams; body: unknown }
type Reply = { status?: number; body: unknown } | { file: string; filename?: string }
type Handler = (request: Request) => Reply | undefined

/**
 * Stubs fetch by API path. JSON bodies are parsed; multipart bodies are passed
 * on as FormData. `{ file }` replies stream a file body (previews and downloads).
 */
function mockApi(handler: Handler) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.pathname.replace(/^.*\/api\/v1/, '')
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body
    const result = handler({ method, path, search: url.searchParams, body })
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`))
    if ('file' in result) {
      const headers = result.filename ? { 'Content-Disposition': `attachment; filename="${result.filename}"` } : undefined
      return Promise.resolve(new Response(result.file, { status: 200, headers }))
    }
    return Promise.resolve(Response.json(result.body, { status: result.status ?? 200 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const ok = <T,>(data: T) => ({ body: { success: true, data } })
const page = <T,>(items: T[], total = items.length): Paginated<T> => ({
  items,
  pagination: { page: 1, per_page: 15, total, last_page: Math.max(1, Math.ceil(total / 15)) },
})
const requests = (fetchMock: ReturnType<typeof mockApi>, method: string, path: string) =>
  fetchMock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input), 'http://localhost'), init }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path))

const advocate = (overrides = {}) => makeUser(['advocate'], ['portal.advocate.access'], { name: 'Asha Verma', ...overrides })

function version(overrides: Partial<DocumentVersion> = {}): DocumentVersion {
  return {
    uuid: 'ver-1',
    version_number: 1,
    source: 'upload',
    original_name: 'vakalatnama.pdf',
    extension: 'pdf',
    mime_type: 'application/pdf',
    size_bytes: 245_760,
    page_count: 2,
    width: null,
    height: null,
    previewable: true,
    ocr_status: 'completed',
    uploaded_by: { name: 'Asha Verma' },
    created_at: '2026-12-08T09:00:00+00:00',
    ...overrides,
  }
}

function makeDocument(overrides: Partial<DocumentItem> = {}): DocumentItem {
  return {
    uuid: 'doc-1',
    title: 'Vakalatnama signed',
    description: null,
    category: 'vakalatnama',
    access_level: 'case_team',
    archived_at: null,
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', archived: false },
    folder: { uuid: 'folder-1', name: 'Filings' },
    tags: ['High Court'],
    file: version(),
    versions_count: 1,
    text: { status: 'completed', engine: 'pdf-text', languages: 'eng', confidence: null, excerpt: 'Vakalatnama' },
    shared_with: [],
    uploaded_by: { name: 'Asha Verma' },
    can_change_access: true,
    created_at: '2026-12-08T09:00:00+00:00',
    updated_at: '2026-12-08T09:00:00+00:00',
    ...overrides,
  }
}

function detail(doc: DocumentItem = makeDocument()): DocumentDetail {
  return {
    document: doc,
    versions: doc.file ? [doc.file] : [],
    case_clients: [
      { uuid: 'client-1', name: 'Ravi Kumar', portal: true },
      { uuid: 'client-2', name: 'Meera Joshi', portal: false },
    ],
  }
}

const folder: DocumentFolder = { uuid: 'folder-1', name: 'Filings', documents_count: 1, created_at: '2026-12-08T09:00:00+00:00' }

function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: null,
    filing_year: 2026,
    category: 'criminal',
    case_type: 'Crl.A.',
    court_name: 'District Court',
    court_location: 'Lucknow',
    judge_name: null,
    petitioner: 'Ravi Kumar',
    respondent: 'State of Uttar Pradesh',
    opposing_advocate: null,
    client_side: 'petitioner',
    status: 'active',
    priority: 'high',
    filed_on: null,
    next_hearing_date: null,
    description: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    clients: [{ uuid: 'client-1', name: 'Ravi Kumar', phone: '+919000000002', archived: false }],
    acts: [],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

// A string body: jsdom's Blob cannot be streamed by Node's Response.
const pdfBlob = () => '%PDF-1.4 test'

beforeEach(() => {
  // jsdom has no object URLs; previews and downloads only need a stable value.
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('document helpers', () => {
  it('moves crop corners inside the page and keeps a minimum size', () => {
    const full = { x: 0, y: 0, width: 1, height: 1 }
    expect(adjustCrop(full, 'nw', 0.1, 0.2)).toEqual({ x: 0.1, y: 0.2, width: 0.9, height: 0.8 })
    expect(adjustCrop(full, 'se', 0.5, 0.5)).toEqual(full)
    const shrunk = adjustCrop(full, 'se', -2, -2)
    expect(shrunk.width).toBeCloseTo(0.05)
    expect(shrunk.height).toBeCloseTo(0.05)
    expect(adjustCrop({ x: 0.5, y: 0.5, width: 0.4, height: 0.4 }, 'move', 0.5, -1)).toEqual({ x: 0.6, y: 0, width: 0.4, height: 0.4 })
  })

  it('turns a crop with its page so it covers the same area', () => {
    const crop = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
    const turned = rotateCropClockwise(crop)
    expect(turned?.x).toBeCloseTo(0.4)
    expect(turned).toMatchObject({ y: 0.1, width: 0.4, height: 0.3 })
    let back = crop as typeof crop | null
    for (let i = 0; i < 4; i++) back = rotateCropClockwise(back)
    expect(back?.x).toBeCloseTo(crop.x)
    expect(back?.y).toBeCloseTo(crop.y)
    expect(rotateCropClockwise(null)).toBeNull()
  })

  it('reads the file name from Content-Disposition, preferring the UTF-8 form', () => {
    expect(filenameFromDisposition('attachment; filename="order.pdf"')).toBe('order.pdf')
    expect(filenameFromDisposition("attachment; filename=\"x.pdf\"; filename*=UTF-8''%E0%A4%86%E0%A4%A6%E0%A5%87%E0%A4%B6.pdf")).toBe('आदेश.pdf')
    expect(filenameFromDisposition(null)).toBeNull()
  })

  it('checks file type, emptiness and size before upload', () => {
    const t = ((key: string) => key) as unknown as TFunction
    const limits = { allowed: ['pdf', 'png'], maxMb: 1 }
    expect(fileProblem(new File(['x'], 'a.pdf'), limits, t)).toBeNull()
    expect(fileProblem(new File(['x'], 'a.exe'), limits, t)).toBe('documents.upload.typeNotAllowed')
    expect(fileProblem(new File([], 'a.png'), limits, t)).toBe('documents.upload.emptyFile')
    expect(fileProblem(new File([new Uint8Array(1024 * 1024 + 1)], 'a.pdf'), limits, t)).toBe('documents.upload.tooLarge')
  })
})

describe('advocate: documents', () => {
  it('lists documents, shows text matches and sends filters to the API', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/documents') {
        return search.get('category') === 'order'
          ? ok(page([makeDocument({ uuid: 'doc-2', title: 'Bail order', category: 'order', match: '…bail is granted…' })]))
          : ok(page([makeDocument({ shared_with: [{ uuid: 'client-1', name: 'Ravi Kumar', shared_at: null }] })], 16))
      }
      if (method === 'GET' && path === '/cases') return ok(page([makeCase()]))
    })
    renderRoute('/advocate/documents', advocate())

    const list = await screen.findByRole('list', { name: 'Documents' })
    const row = within(list).getByRole('link', { name: /Vakalatnama signed/ })
    expect(row).toHaveAttribute('href', '/advocate/documents/doc-1')
    expect(within(row).getByText('Shared with 1')).toBeInTheDocument()
    expect(within(row).getByText('#High Court')).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Pages' })).getByText('Showing 1–15 of 16')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Category'), 'order')
    expect(await within(list).findByText('Bail order')).toBeInTheDocument()
    expect(within(list).getByText('…bail is granted…')).toBeInTheDocument()
    const last = requests(fetchMock, 'GET', '/documents').at(-1)
    expect(last?.url.searchParams.get('category')).toBe('order')
    expect(last?.url.searchParams.get('state')).toBe('active')
  })

  it('shows an honest empty state with a way to add documents', async () => {
    mockApi(({ path }) => (path === '/documents' ? ok(page([])) : path === '/cases' ? ok(page([])) : undefined))
    renderRoute('/advocate/documents', advocate())
    expect(await screen.findByText('No documents yet')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Add documents' })[0]).toHaveAttribute('href', '/advocate/documents/new')
  })

  it('previews a PDF from the API with the session, never a public link', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/documents/doc-1') return ok(detail())
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([folder])
      if (method === 'GET' && path === '/documents/doc-1/preview') return { file: pdfBlob() }
    })
    renderRoute('/advocate/documents/doc-1', advocate())

    expect(await screen.findByRole('heading', { level: 1, name: 'Vakalatnama signed' })).toBeInTheDocument()
    const frame = await screen.findByTitle('Vakalatnama signed')
    await waitFor(() => expect(frame).toHaveAttribute('src', 'blob:preview'))
    const preview = requests(fetchMock, 'GET', '/documents/doc-1/preview')[0]
    expect(preview.url.searchParams.get('version')).toBe('ver-1')
    expect(preview.init?.credentials).toBe('include')
    expect(screen.getByRole('link', { name: /Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/cases/case-1?tab=documents')
  })

  it('shares a document with a case client and archives it after confirmation', async () => {
    let doc = makeDocument()
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/documents/doc-1') return ok(detail(doc))
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([folder])
      if (method === 'GET' && path === '/documents/doc-1/preview') return { file: pdfBlob() }
      if (method === 'PUT' && path === '/documents/doc-1/shares') {
        const ids = (body as { clients: string[] }).clients
        doc = { ...doc, shared_with: ids.map((uuid) => ({ uuid, name: 'Ravi Kumar', shared_at: '2026-12-08T11:00:00+00:00' })) }
        return ok(detail(doc))
      }
      if (method === 'POST' && path === '/documents/doc-1/archive') {
        doc = { ...doc, archived_at: '2026-12-08T12:00:00+00:00' }
        return ok(detail(doc))
      }
    })
    renderRoute('/advocate/documents/doc-1', advocate())

    await userEvent.click(await screen.findByRole('tab', { name: /Sharing/ }))
    const panel = screen.getByTestId('share-panel')
    expect(within(panel).getByText('No portal access')).toBeInTheDocument()
    const save = within(panel).getByRole('button', { name: 'Save sharing' })
    expect(save).toBeDisabled()
    await userEvent.click(within(panel).getByRole('checkbox', { name: 'Ravi Kumar' }))
    await userEvent.click(save)
    await waitFor(() => expect(requests(fetchMock, 'PUT', '/documents/doc-1/shares')).toHaveLength(1))
    expect(JSON.parse(String(requests(fetchMock, 'PUT', '/documents/doc-1/shares')[0].init?.body))).toEqual({ clients: ['client-1'] })
    expect(await screen.findByRole('tab', { name: /Sharing.*1/ })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Archive', description: undefined }))
    expect(await screen.findByText(/This document is archived/)).toBeInTheDocument()
    expect(requests(fetchMock, 'POST', '/documents/doc-1/archive')).toHaveLength(1)
  })

  it('explains why a restricted document cannot be shared', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/documents/doc-1') return ok(detail(makeDocument({ access_level: 'restricted' })))
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([folder])
      if (method === 'GET' && path === '/documents/doc-1/preview') return { file: pdfBlob() }
    })
    renderRoute('/advocate/documents/doc-1', advocate())
    await userEvent.click(await screen.findByRole('tab', { name: /Sharing/ }))
    expect(screen.getByText(/Restricted documents cannot be shared/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Ravi Kumar' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save sharing' })).toBeNull()
  })

  it('checks files before upload, then uploads several files with one category', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } })
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([folder])
      if (method === 'POST' && path === '/cases/case-1/documents') {
        return { status: 201, body: { success: true, data: { items: [makeDocument(), makeDocument({ uuid: 'doc-2', title: 'photo' })] } } }
      }
    })
    renderRoute('/advocate/documents/new?case=case-1&folder=folder-1', advocate())

    expect(await screen.findByText('Sharma v. State of UP')).toBeInTheDocument()
    const input = await screen.findByTestId('upload-input')
    fireEvent.change(input, { target: { files: [new File(['MZ'], 'setup.exe')] } })
    expect(await screen.findByText(/This file type is not allowed/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove setup.exe' }))

    await userEvent.upload(input, [new File(['%PDF'], 'vakalatnama.pdf', { type: 'application/pdf' }), new File(['png'], 'photo.png', { type: 'image/png' })])
    expect(screen.getByText('Each file becomes its own document, titled from its file name.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Upload 2 files' }))
    expect(await screen.findByText('Choose a category.')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText(/^Category/), 'vakalatnama')
    await userEvent.type(screen.getByLabelText('Tags'), 'High Court{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Upload 2 files' }))
    expect(await screen.findByText('2 documents uploaded')).toBeInTheDocument()

    const form = requests(fetchMock, 'POST', '/cases/case-1/documents')[0].init?.body as FormData
    expect((form.getAll('files[]') as File[]).map((f) => f.name)).toEqual(['vakalatnama.pdf', 'photo.png'])
    expect(form.get('category')).toBe('vakalatnama')
    expect(form.get('folder')).toBe('folder-1')
    expect(form.get('access_level')).toBe('case_team')
    expect(form.getAll('tags[]')).toEqual(['High Court'])
    expect(form.get('title')).toBeNull()
  })

  it('scans pages: turns, reorders and saves them as one PDF', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } })
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([])
      if (method === 'POST' && path === '/cases/case-1/documents/scan') return { status: 201, body: { success: true, data: detail(makeDocument({ uuid: 'doc-9', title: 'Affidavit' })) } }
      if (method === 'GET' && path === '/documents/doc-9') return ok(detail(makeDocument({ uuid: 'doc-9', title: 'Affidavit' })))
      if (method === 'GET' && path === '/documents/doc-9/preview') return { file: pdfBlob() }
    })
    const { router } = renderRoute('/advocate/documents/new?case=case-1&mode=scan', advocate())

    const files = await screen.findByTestId('scan-files')
    expect(screen.getByTestId('scan-camera')).toHaveAttribute('capture', 'environment')
    await userEvent.upload(files, [new File(['a'], 'page-a.jpg', { type: 'image/jpeg' }), new File(['b'], 'page-b.jpg', { type: 'image/jpeg' })])
    const pages = await screen.findByRole('list', { name: 'Pages' })
    expect(within(pages).getAllByRole('listitem')).toHaveLength(2)

    await userEvent.click(screen.getByRole('button', { name: 'Turn Page 1 right' }))
    await userEvent.click(screen.getByRole('button', { name: 'Move Page 2 earlier' }))
    expect(screen.getByText('Several pages are always saved as one PDF.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Save 2 pages' }))
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/^Title/), 'Affidavit')
    await userEvent.selectOptions(screen.getByLabelText(/^Category/), 'affidavit')
    await userEvent.click(screen.getByRole('button', { name: 'Save 2 pages' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/documents/doc-9'))
    const form = requests(fetchMock, 'POST', '/cases/case-1/documents/scan')[0].init?.body as FormData
    expect((form.getAll('pages[]') as File[]).map((f) => f.name)).toEqual(['page-b.jpg', 'page-a.jpg'])
    expect(form.get('rotations[0]')).toBe('0')
    expect(form.get('rotations[1]')).toBe('90')
    expect(form.get('format')).toBe('pdf')
    expect(form.get('title')).toBe('Affidavit')
  })

  it('shows the case documents tab with folders and links to add more', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 1, documents: 1 } })
      if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([folder])
      if (method === 'GET' && path === '/documents') return ok(page([makeDocument()]))
    })
    renderRoute('/advocate/cases/case-1?tab=documents', advocate())

    const panel = await screen.findByTestId('case-documents')
    expect(screen.getByRole('tab', { name: /Documents.*1/ })).toHaveAttribute('aria-selected', 'true')
    expect(await within(panel).findByRole('link', { name: /Vakalatnama signed/ })).toHaveAttribute('href', '/advocate/documents/doc-1')
    expect(within(panel).getByRole('link', { name: 'Upload files' })).toHaveAttribute('href', '/advocate/documents/new?case=case-1')

    await userEvent.click(within(panel).getByRole('button', { name: /Filings/ }))
    await waitFor(() => expect(requests(fetchMock, 'GET', '/documents').at(-1)?.url.searchParams.get('folder')).toBe('folder-1'))
    expect(within(panel).getByRole('link', { name: 'Scan pages' })).toHaveAttribute('href', '/advocate/documents/new?case=case-1&folder=folder-1&mode=scan')
    expect(requests(fetchMock, 'GET', '/documents')[0].url.searchParams.get('case')).toBe('case-1')
  })

  it('renders the documents page in Hindi', async () => {
    mockApi(({ path }) => (path === '/documents' ? ok(page([makeDocument()])) : path === '/cases' ? ok(page([])) : undefined))
    renderRoute('/advocate/documents', advocate({ locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'दस्तावेज़' })).toBeInTheDocument()
    expect(await screen.findByText('वकालतनामा')).toBeInTheDocument()
  })
})
