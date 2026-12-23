import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AdminLibraryOverview, AdminLibraryPreview } from '@/features/ai/adminTypes'
import type { AiLibraryEntry } from '@/features/ai/types'
import { notificationHref } from '@/features/notifications/links'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const notifications = { body: { success: true, data: [], meta: { unread_count: 0 } } }

/** A console admin with exactly these permissions (the Owner gets everything through `makeUser(['super_admin'])`). */
const adminWith = (permissions: string[]) =>
  makeUser(['super_admin'], [], {
    name: 'Platform Admin',
    admin: { level: 'admin', role: 'custom', role_name: 'Custom', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
  })
const owner = () => makeUser(['super_admin'], [], { name: 'Platform Admin' })

function withBase(handler: ApiHandler): ApiHandler {
  return (request) => {
    const result = handler(request)
    if (result) return result
    if (request.path === '/account/notifications') return notifications
    if (request.path === '/chat/unread') return ok({ conversations: 0, messages: 0 })
    return undefined
  }
}

describe('library notifications (console)', () => {
  it('maps library notifications to the library page', () => {
    expect(notificationHref({ type: 'legal_source', source: 'lib-1' }, 'admin')).toBe('/admin/ai?tab=library')
    expect(notificationHref({ type: 'legal_library' }, 'admin')).toBe('/admin/ai?tab=library')
  })
})

// ── Legal library: publication workflow and import preview ────────────────

const overview: AdminLibraryOverview = {
  acts: { with_text: 1, link_only: 0, repealed: 0 },
  judgments: { total: 0, by_court: [] },
  index: { sources: 1, indexed: 1, passages: 3, embedded: 3, embedding_model: null, embeddings_available: false },
  catalogue: { acts: 0, in_library: 0, verified_on: null },
  active_run: null,
  publication: { draft: 1, published: 4, archived: 0 },
}

const draftEntry = {
  uuid: 'lib-1',
  kind: 'act' as const,
  title: 'Bharatiya Nyaya Sanhita, 2023',
  short_name: 'BNS',
  citations: [],
  court: null,
  decided_on: null,
  year: 2023,
  source_url: 'https://example.test/bns',
  sections_count: 1,
  publication_status: 'draft' as const,
  published_at: null,
  category: null,
  title_hi: null,
}

const entryDetail = (status: 'draft' | 'published' | 'archived'): AiLibraryEntry & { publication_status: string } => ({
  ...draftEntry,
  publication_status: status,
  aliases: [],
  summary: null,
  sections: [{ number: '101', heading: 'Murder', text: 'Whoever commits murder…' }],
})

function libraryApi(extra: ApiHandler) {
  return mockApi(
    withBase((request) => {
      const handled = extra(request)
      if (handled) return handled
      const { method, path } = request
      if (method !== 'GET') return undefined
      if (path === '/admin/ai/library') return ok(paged([draftEntry]))
      if (path === '/admin/ai/library/overview') return ok(overview)
      if (path === '/admin/ai/library/import-options') return ok({ sources: [], high_courts: [], years: { min: 1950, max: 2026 }, max_per_run: 100, license: 'CC-BY-4.0' })
      if (path === '/admin/ai/library/imports') return ok(paged([], 0, 1, 8))
      if (path === '/admin/ai/library/categories') return ok({ items: [{ key: 'criminal', label: 'Criminal law', entries: 1 }], uncategorised: 0 })
    }),
  )
}

describe('legal library workflow', () => {
  it('says only published entries are used, then publishes and archives a draft', async () => {
    let status: 'draft' | 'published' | 'archived' = 'draft'
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/library/lib-1') return ok(entryDetail(status))
      if (method === 'POST' && path === '/admin/ai/library/lib-1/publish') {
        status = 'published'
        return ok({ ...draftEntry, publication_status: 'published' })
      }
      if (method === 'POST' && path === '/admin/ai/library/lib-1/archive') {
        status = 'archived'
        return ok({ ...draftEntry, publication_status: 'archived' })
      }
    })
    renderRoute('/admin/ai/library', owner())

    const summary = await screen.findByTestId('library-publication-summary')
    expect(summary).toHaveTextContent('uses only published entries')
    await waitFor(() => expect(screen.getByTestId('library-publication-summary')).toHaveTextContent('Published · 4'))
    const row = await screen.findByTestId('library-row')
    expect(within(row).getByTestId('library-publication')).toHaveTextContent('Draft')
    await userEvent.click(within(row).getByRole('button', { name: 'View Bharatiya Nyaya Sanhita, 2023' }))

    const workflow = await within(row).findByTestId('library-workflow')
    expect(workflow).toHaveTextContent('Not used by the assistant')
    await userEvent.click(within(workflow).getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/library/lib-1/publish')).toHaveLength(1))

    await userEvent.click(await within(row).findByRole('button', { name: 'Archive' }))
    const archive = within(row).getByRole('button', { name: 'Archive entry' })
    expect(archive).toBeDisabled()
    await userEvent.type(within(row).getByLabelText(/^Why archive it/), 'Replaced by a newer import.')
    await userEvent.click(archive)
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/library/lib-1/archive')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/library/lib-1/archive')[0])).toEqual({ reason: 'Replaced by a newer import.' })
    expect(await within(row).findByRole('button', { name: 'Publish again' })).toBeInTheDocument()
  })

  it('checks an import file first and commits only after review', async () => {
    const preview: AdminLibraryPreview = {
      uuid: 'pv-1',
      counts: { total: 3, new: 1, update: 0, duplicate: 1, invalid: 1 },
      rows: [
        { row: 1, kind: 'act', title: 'Bharatiya Sakshya Adhiniyam, 2023', outcome: 'new', reasons: [], entry: null },
        { row: 2, kind: 'act', title: 'Bharatiya Nyaya Sanhita, 2023', outcome: 'duplicate', reasons: ['The library already has this entry with the same content.'], entry: null },
        { row: 3, kind: 'act', title: 'Indian Penal Code', outcome: 'invalid', reasons: ['Act text from India Code cannot be imported without written permission.'], entry: null },
      ],
      expires_at: '2026-12-12T07:00:00+00:00',
      expired: false,
      committed_at: null,
      result: null,
    }
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/ai/library/import-previews') return ok(preview, 201)
      if (method === 'POST' && path === '/admin/ai/library/import-previews/pv-1/commit') {
        return ok({ preview: 'pv-1', publication: 'published', created: 1, updated: 0, unchanged: 0, imported: [], run: null }, 201)
      }
    })
    renderRoute('/admin/ai/library', owner())

    const card = await screen.findByTestId('library-import')
    await userEvent.click(within(card).getByRole('tab', { name: 'Check first (preview)' }))
    await userEvent.upload(within(card).getByTestId('library-preview-file'), new File(['{"sources":[]}'], 'acts.json', { type: 'application/json' }))
    await userEvent.click(within(card).getByRole('button', { name: 'Check file' }))

    const result = await within(card).findByTestId('library-preview-result')
    expect(result).toHaveTextContent('Act text from India Code cannot be imported without written permission.')
    expect(result).toHaveTextContent('1 entry will be imported and published.')
    expect(calls(fetchMock, 'POST', '/admin/ai/library/import-previews/pv-1/commit')).toHaveLength(0)
    expect((calls(fetchMock, 'POST', '/admin/ai/library/import-previews')[0].init?.body as FormData).get('file')).toBeInstanceOf(File)

    await userEvent.click(within(result).getByRole('button', { name: 'Import 1 entry' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/library/import-previews/pv-1/commit')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/library/import-previews/pv-1/commit')[0])).toEqual({ publish: true })
    expect(await within(card).findByTestId('library-preview-committed')).toHaveTextContent('Imported: 1 new, 0 updated (Published).')
  })

  it('shows a view-only admin no import, publish or delete controls', async () => {
    libraryApi(({ method, path }) => (method === 'GET' && path === '/admin/ai/library/lib-1' ? ok(entryDetail('draft')) : undefined))
    renderRoute('/admin/ai/library', adminWith(['legal.view']))

    const row = await screen.findByTestId('library-row')
    expect(screen.queryByTestId('library-import')).toBeNull()
    expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull()
    await userEvent.click(within(row).getByRole('button', { name: 'View Bharatiya Nyaya Sanhita, 2023' }))
    const workflow = await within(row).findByTestId('library-workflow')
    expect(within(workflow).queryByRole('button', { name: 'Publish' })).toBeNull()
    expect(within(workflow).queryByRole('button', { name: 'Save details' })).toBeNull()
  })
})
