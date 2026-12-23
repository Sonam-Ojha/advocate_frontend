import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminLibraryOverview, AdminLibraryRun } from '@/features/ai/adminTypes'
import type { AiConversation, AiLibraryEntry, AiMessage, AiStatus } from '@/features/ai/types'
import type { DocumentItem } from '@/features/documents/types'
import { bodyOf, calls, ok, paged } from '@/test/api'
import { advocateUser, caseDetail, makeCase } from '@/test/fixtures'
import { makeUser, renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

type Request = { method: string; path: string; search: URLSearchParams; body: unknown; init?: RequestInit }
type Handler = (request: Request) => { status?: number; body: unknown } | Response | undefined

/** Like test/api mockApi, but a handler may answer with a raw Response (event streams) and sees the init. */
function mockApi(handler: Handler) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.pathname.replace(/^.*\/api\/v1/, '')
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body
    const result = handler({ method, path, search: url.searchParams, body, init })
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`))
    if (result instanceof Response) return Promise.resolve(result)
    return Promise.resolve(Response.json(result.body, { status: result.status ?? 200 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** An event stream the test feeds piece by piece. */
function controlledStream() {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) })
  return {
    response: () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=UTF-8' } }),
    send: (event: string, data: unknown) => controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)),
    close: () => controller.close(),
  }
}

const AI = ['portal.advocate.access', 'ai.assistant.use']
const advocate = () => advocateUser({ permissions: AI })

function status(overrides: Partial<AiStatus> = {}): AiStatus {
  return {
    available: true,
    reason: null,
    uses_external_provider: false,
    external_consent_at: null,
    providers: [{ provider: 'ollama', label: 'Ollama (local)', external: false }],
    languages: ['en', 'hi'],
    max_message_length: 8000,
    case_data_shared: false,
    usage: {
      daily: { requests: 0, request_limit: null, tokens: 0, token_limit: null, resets_at: '2026-12-09T18:30:00+00:00' },
      monthly: { requests: 0, request_limit: null, tokens: 0, token_limit: null, resets_at: '2026-12-31T18:30:00+00:00' },
    },
    local_available: true,
    case_ai_available: true,
    document_search: 'semantic',
    library: { acts: 1, judgments: 0 },
    actions: { general: ['explain_law'], case: ['case_summary', 'court_questions', 'case_preparation'], document: ['document_summary', 'document_analysis'] },
    streaming: true,
    ...overrides,
  }
}

function conversation(overrides: Partial<AiConversation> = {}): AiConversation {
  return {
    uuid: 'conv-1',
    title: 'Sharma v. State of UP',
    language: 'en',
    kind: 'case',
    context: { case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' }, document: null },
    message_count: 2,
    last_message_at: '2026-12-09T04:00:00+00:00',
    created_at: '2026-12-09T04:00:00+00:00',
    ...overrides,
  }
}

function message(overrides: Partial<AiMessage> = {}): AiMessage {
  return {
    uuid: 'm-1',
    role: 'user',
    content: null,
    status: 'completed',
    error_code: null,
    provider: null,
    provider_label: null,
    model: null,
    used_fallback: false,
    input_tokens: null,
    output_tokens: null,
    action: 'case_summary',
    params: null,
    sources: [],
    citations: [],
    verification: { verified: 0, not_verified: 0 },
    partial: false,
    created_at: '2026-12-09T04:00:00+00:00',
    ...overrides,
  }
}

const answer = (overrides: Partial<AiMessage> = {}) =>
  message({
    uuid: 'm-2',
    role: 'assistant',
    action: null,
    content: 'The accused is charged under Section 103 of the BNS. See also Lalita Kumari v. Govt. of U.P. (2014) 2 SCC 1.',
    provider: 'ollama',
    provider_label: 'Ollama (local)',
    ...overrides,
  })

const citedAnswer = () =>
  answer({
    sources: [
      { type: 'document', uuid: 'doc-1', title: 'FIR copy', label: 'Passage 2', excerpt: 'FIR registered under Section 103 BNS.' },
      { type: 'library', uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', label: 'Section 103', excerpt: 'Whoever commits murder…', url: 'https://www.indiacode.nic.in/bns' },
    ],
    citations: [
      {
        text: 'Section 103 of the BNS',
        kind: 'statute',
        status: 'verified',
        act: 'BNS',
        section: '103',
        source: { type: 'library', uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', section: '103', heading: 'Punishment for murder', url: 'https://www.indiacode.nic.in/bns' },
      },
      { text: 'Lalita Kumari v. Govt. of U.P.', kind: 'judgment', status: 'not_verified' },
      {
        text: 'FIR No. 12/2026',
        kind: 'judgment',
        status: 'verified',
        source: { type: 'document', uuid: 'doc-1', title: 'FIR copy' },
      },
    ],
    verification: { verified: 2, not_verified: 1 },
    partial: true,
  })

const libraryEntry: AiLibraryEntry = {
  uuid: 'lib-1',
  kind: 'act',
  title: 'Bharatiya Nyaya Sanhita, 2023',
  short_name: 'BNS',
  citations: [],
  court: null,
  decided_on: null,
  year: 2023,
  source_url: 'https://www.indiacode.nic.in/bns',
  sections_count: 358,
  aliases: [],
  summary: null,
  sections: [{ number: '103', heading: 'Punishment for murder', text: 'Whoever commits murder shall be punished with death or imprisonment for life.' }],
}

/** Status + lists; `extra` answers first. */
function aiApi(extra: Handler = () => undefined, current: () => AiStatus = () => status()) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    const { method, path } = request
    if (method === 'GET' && path === '/ai/status') return ok(current())
    if (method === 'GET' && path === '/ai/conversations') return ok(paged([]))
  })
}

describe('Legal AI: streaming answers', () => {
  it('streams an answer live, then shows the stored answer with its citations', async () => {
    const stream = controlledStream()
    let detail = { conversation: conversation(), messages: [message(), answer()] }
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok(detail)
      if (method === 'POST' && path === '/ai/conversations/conv-1/messages') return stream.response()
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await screen.findAllByTestId('ai-message-assistant')
    await userEvent.type(box, 'Is bail likely?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))

    const post = calls(fetchMock, 'POST', '/ai/conversations/conv-1/messages')[0]
    expect(new Headers(post.init?.headers).get('Accept')).toBe('text/event-stream')
    expect(bodyOf(post)).toEqual({ content: 'Is bail likely?' })

    stream.send('start', { conversation: conversation(), user_message: message({ uuid: 'm-3', action: null, content: 'Is bail likely?' }) })
    stream.send('sources', { sources: [{ type: 'case', uuid: 'case-1', title: 'Sharma v. State of UP', label: 'Case record', excerpt: 'Criminal appeal.' }] })
    stream.send('delta', { text: 'Bail depends ' })
    const live = await screen.findByTestId('ai-message-live')
    await waitFor(() => expect(live).toHaveTextContent('Bail depends'))
    stream.send('delta', { text: 'on the **gravity** of the offence.' })
    await waitFor(() => expect(within(live).getByText('gravity').tagName).toBe('STRONG'))
    expect(within(live).getByTestId('ai-sources')).toHaveTextContent('Sources used (1)')
    // Stopping is the box's button, not part of the answer.
    expect(within(live).queryByRole('button', { name: 'Stop the answer' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Stop the answer' })).toBeInTheDocument()

    const stored = answer({ uuid: 'm-4', content: 'Bail depends on the gravity of the offence.', citations: [], verification: { verified: 0, not_verified: 0 } })
    detail = { conversation: conversation({ message_count: 4 }), messages: [...detail.messages, message({ uuid: 'm-3', action: null, content: 'Is bail likely?' }), stored] }
    stream.send('done', { conversation: conversation({ message_count: 4 }), message: stored })
    stream.close()

    await waitFor(() => expect(screen.queryByTestId('ai-message-live')).toBeNull())
    expect(screen.getAllByTestId('ai-message-assistant').at(-1)).toHaveTextContent('Bail depends on the gravity of the offence.')
    expect(screen.getAllByTestId('ai-message-user').at(-1)).toHaveTextContent('Is bail likely?')
    expect(box).toHaveValue('')
  })

  it('stops reading on request and offers to refresh the stored conversation', async () => {
    const stream = controlledStream()
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [] })
      if (method === 'POST' && path === '/ai/conversations/conv-1/messages') return stream.response()
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    await userEvent.click(await screen.findByRole('button', { name: 'Summarise the case' }))
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations/conv-1/messages')[0])).toEqual({ action: 'case_summary' })
    // The pending question shows the task's label.
    expect(await screen.findByTestId('ai-message-user')).toHaveTextContent('Summarise the case')
    stream.send('delta', { text: 'The case concerns' })
    await waitFor(() => expect(screen.getByTestId('ai-message-live')).toHaveTextContent('The case concerns'))

    const before = calls(fetchMock, 'GET', '/ai/conversations/conv-1').length
    await userEvent.click(screen.getByRole('button', { name: 'Stop the answer' }))
    expect(await screen.findByTestId('ai-stopped')).toHaveTextContent('The assistant still finishes and saves it')
    expect(screen.queryByTestId('ai-message-live')).toBeNull()
    expect(screen.queryByTestId('ai-request-error')).toBeNull()
    await waitFor(() => expect(calls(fetchMock, 'GET', '/ai/conversations/conv-1').length).toBeGreaterThan(before))
  })
})

describe('Legal AI: answers with sources and citations', () => {
  it('says when a cited act is repealed or is only a link in the library, with its official page', async () => {
    const law = {
      uuid: 'lib-ipc',
      title: 'The Indian Penal Code, 1860',
      url: 'https://indiacode.gov.in/act/0a10cc58-673f-4432-8b71-0e9e758814a5',
      text_status: 'link_only' as const,
      status: 'repealed' as const,
      repealed_on: '2024-07-01',
      repealed_by: 'The Bharatiya Nyaya Sanhita, 2023',
    }
    aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') {
        return ok({
          conversation: conversation(),
          messages: [
            message(),
            answer({
              citations: [
                { text: 'Section 302 of the Indian Penal Code', kind: 'statute', status: 'not_verified', act: 'Indian Penal Code', section: '302', law },
                {
                  text: 'Section 103 of the BNS',
                  kind: 'statute',
                  status: 'verified',
                  section: '103',
                  source: { type: 'library', uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', section: '103', section_status: 'omitted' },
                  law: { uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', text_status: 'imported', status: 'in_force' },
                },
                { text: 'Section 9 of the Example Act', kind: 'statute', status: 'not_verified', law: { uuid: 'lib-x', title: 'Example Act, 2020', url: 'https://example.gov.in/act', text_status: 'imported', status: 'in_force' } },
              ],
              verification: { verified: 1, not_verified: 2 },
              // Written by the server (ProvisionGuard): the label is the client's own, in the interface language.
              provider: 'library',
              provider_label: 'label from the server',
              model: null,
            }),
          ],
        })
      }
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    const reply = await screen.findByTestId('ai-message-assistant')
    const [ipc, bns, missing] = within(reply).getAllByTestId('ai-citation')
    expect(reply).toHaveTextContent('Answered by the reference library (not written by AI)')
    expect(reply).not.toHaveTextContent('label from the server')
    // Not verified: the library has only a link, and the act is repealed.
    expect(ipc).toHaveAttribute('data-status', 'not_verified')
    expect(within(ipc).getByTestId('law-repealed')).toHaveTextContent('Repealed')
    expect(within(ipc).getByTestId('law-link-only')).toHaveTextContent('Text not imported')
    expect(within(ipc).getByTestId('ai-citation-repealed')).toHaveTextContent('The Indian Penal Code, 1860: Repealed with effect from 1 Jul 2024 by The Bharatiya Nyaya Sanhita, 2023.')
    expect(within(ipc).getByTestId('ai-citation-law')).toHaveTextContent('The library has the official link to The Indian Penal Code, 1860 but not its text')
    expect(within(ipc).getByRole('link', { name: 'Official source' })).toHaveAttribute('href', law.url)
    expect(within(ipc).queryByRole('button', { name: 'Read in the library' })).toBeNull()
    // Verified, in force: no warning badges except the section's own status.
    expect(within(bns).queryByTestId('law-repealed')).toBeNull()
    expect(within(bns).queryByTestId('law-link-only')).toBeNull()
    expect(bns).toHaveTextContent('Omitted')
    // The act's text is in the library but this provision is not.
    expect(within(missing).getByTestId('ai-citation-law')).toHaveTextContent("This provision was not found in the library's text of Example Act, 2020.")
    expect(within(missing).getByRole('link', { name: 'Official source' })).toHaveAttribute('href', 'https://example.gov.in/act')
  })

  it('marks verified and unverified citations, opens the library entry and links documents', async () => {
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), citedAnswer()] })
      if (method === 'GET' && path === '/ai/library/lib-1') return ok(libraryEntry)
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    // Header: kind badge and a link to the case.
    const context = await screen.findByTestId('ai-context')
    expect(within(context).getByTestId('ai-kind')).toHaveTextContent('Case')
    expect(within(context).getByRole('link', { name: /Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/cases/case-1')
    // A task without text shows its label.
    expect(screen.getByTestId('ai-message-user')).toHaveTextContent('Summarise the case')

    const reply = screen.getByTestId('ai-message-assistant')
    expect(within(reply).getByTestId('ai-verification')).toHaveTextContent('2 verified · 1 not verified')
    const [statute, judgment, fromDocument] = within(reply).getAllByTestId('ai-citation')
    expect(statute).toHaveAttribute('data-status', 'verified')
    expect(statute).toHaveTextContent('Verified')
    expect(statute).toHaveTextContent('Found in the library: Bharatiya Nyaya Sanhita, 2023 · Section 103 · Punishment for murder')
    expect(judgment).toHaveAttribute('data-status', 'not_verified')
    expect(judgment).toHaveTextContent('Not verified — check the source')
    expect(within(judgment).queryByRole('button')).toBeNull()
    expect(within(fromDocument).getByRole('link', { name: 'Open document' })).toHaveAttribute('href', '/advocate/documents/doc-1')

    await userEvent.click(within(statute).getByRole('button', { name: 'Read in the library' }))
    const entry = await within(statute).findByTestId('ai-library-entry')
    expect(await within(entry).findByText('Whoever commits murder shall be punished with death or imprisonment for life.')).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/ai/library/lib-1')[0].url.searchParams.get('section')).toBe('103')
    expect(within(entry).getByRole('link', { name: 'Official source' })).toHaveAttribute('href', 'https://www.indiacode.nic.in/bns')

    expect(within(reply).getByTestId('ai-partial')).toHaveTextContent('Only the first part of this long document was read')
    const sources = within(reply).getByTestId('ai-sources')
    expect(sources).toHaveTextContent('Sources used (2)')
    expect(within(sources).getAllByTestId('ai-source')[0]).toHaveTextContent('Passage 2 · FIR copy')
    expect(within(sources).getAllByTestId('ai-source')[0]).toHaveTextContent('FIR registered under Section 103 BNS.')

    // The limitations notice for case conversations.
    expect(screen.getByTestId('ai-disclaimer')).toHaveTextContent('processed only by the local AI model')
    expect(screen.getByTestId('ai-disclaimer')).toHaveTextContent('not legal advice')
    // How passages are found is said once, when the case is picked, not under every conversation.
    expect(screen.queryByTestId('ai-search-mode')).toBeNull()
  })

  it('lists conversations with kind badges and filters by kind', async () => {
    const fetchMock = aiApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/ai/conversations') {
        return ok(
          paged(
            search.get('kind') === 'document'
              ? [conversation({ uuid: 'conv-3', title: 'FIR summary', kind: 'document', context: { case: null, document: { uuid: 'doc-1', title: 'FIR copy', case_uuid: 'case-1' } } })]
              : [conversation(), conversation({ uuid: 'conv-2', title: 'Limitation', kind: 'general', context: { case: null, document: null } })],
          ),
        )
      }
    })
    renderRoute('/advocate/ai', advocate())

    const list = await screen.findByTestId('ai-conversations')
    const caseLink = await within(list).findByRole('link', { name: /Sharma v. State of UP/ })
    expect(within(caseLink).getByTestId('ai-kind')).toHaveTextContent('Case')
    expect(within(within(list).getByRole('link', { name: /Limitation/ })).queryByTestId('ai-kind')).toBeNull()

    const documentChip = within(within(list).getByTestId('ai-kind-filter')).getByRole('button', { name: 'Document' })
    await userEvent.click(documentChip)
    expect(documentChip).toHaveAttribute('aria-pressed', 'true')
    const docLink = await within(list).findByRole('link', { name: /FIR summary/ })
    expect(docLink).toHaveTextContent('Document')
    expect(docLink).toHaveTextContent('FIR copy')
    expect(calls(fetchMock, 'GET', '/ai/conversations').at(-1)!.url.searchParams.get('kind')).toBe('document')
  })
})

function makeDocument(overrides: Partial<DocumentItem> = {}): DocumentItem {
  return {
    uuid: 'doc-1',
    title: 'FIR copy',
    description: null,
    category: 'other',
    access_level: 'case_team',
    archived_at: null,
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', archived: false },
    folder: null,
    tags: [],
    file: null,
    versions_count: 1,
    text: { status: 'completed', engine: 'pdf-text', languages: 'eng', confidence: null, excerpt: null },
    shared_with: [],
    uploaded_by: { name: 'Asha Verma' },
    can_change_access: true,
    created_at: '2026-12-08T09:00:00+00:00',
    updated_at: '2026-12-08T09:00:00+00:00',
    ...overrides,
  } as DocumentItem
}

describe('Legal AI: new conversations', () => {
  it('starts a case conversation with a prepared task from the case picker', async () => {
    const fetchMock = aiApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/cases') return ok(paged([makeCase()]))
      if (method === 'POST' && path === '/ai/conversations') {
        expect(body).toMatchObject({ kind: 'case', case: 'case-1' })
        return ok({ conversation: conversation(), messages: [message(), answer()] }, 201)
      }
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), answer()] })
    })
    const { router } = renderRoute('/advocate/ai/new', advocate())

    await userEvent.click(await screen.findByRole('radio', { name: /About a case/ }))
    expect(screen.getByTestId('ai-disclaimer')).toHaveTextContent('processed only by the local AI model')
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('placeholder', 'Choose a case above to ask about it')
    const results = await screen.findByRole('list', { name: 'Matching cases' })
    await userEvent.click(await within(results).findByRole('button', { name: /Sharma v. State of UP/ }))
    expect(screen.getByTestId('picked-case')).toHaveTextContent('Sharma v. State of UP')
    expect(await screen.findByTestId('ai-search-mode')).toHaveTextContent('found by meaning')
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('placeholder', 'Ask about this case…')

    const tasks = screen.getByRole('group', { name: 'Prepared tasks' })
    expect(within(tasks).getAllByRole('button').map((b) => b.textContent)).toEqual(['Summarise the case', 'Questions the court may ask', 'Hearing preparation checklist'])
    await userEvent.click(within(tasks).getByRole('button', { name: 'Questions the court may ask' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/conv-1'))
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations')[0])).toEqual({ language: 'auto', kind: 'case', case: 'case-1', action: 'court_questions' })
  })

  it('opens a deep link for a case and asks a question about it', async () => {
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
      if (method === 'POST' && path === '/ai/conversations') return ok({ conversation: conversation(), messages: [message(), answer()] }, 201)
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), answer()] })
    })
    const { router } = renderRoute('/advocate/ai/new?case=case-1', advocate())

    expect(await screen.findByTestId('picked-case')).toHaveTextContent('Sharma v. State of UP')
    expect(screen.getByRole('radio', { name: /About a case/ })).toBeChecked()
    await userEvent.type(screen.getByRole('textbox', { name: 'Your question' }), 'What are the weak points?{Enter}')

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/conv-1'))
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations')[0])).toEqual({ content: 'What are the weak points?', language: 'auto', kind: 'case', case: 'case-1' })
  })

  it('opens a deep link for a document and runs a document task', async () => {
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/documents/doc-1') return ok({ document: makeDocument(), versions: [], case_clients: [] })
      if (method === 'POST' && path === '/ai/conversations') {
        return {
          status: 422,
          body: { success: false, code: 'ai_document_no_text', message: 'No text.' },
        }
      }
    })
    renderRoute('/advocate/ai/new?document=doc-1', advocate())

    expect(await screen.findByTestId('picked-document')).toHaveTextContent('FIR copy')
    expect(screen.getByTestId('picked-case')).toHaveTextContent('Sharma v. State of UP')
    await userEvent.click(within(screen.getByRole('group', { name: 'Prepared tasks' })).getByRole('button', { name: 'Analyse the document' }))

    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('This document has no extracted text yet')
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations')[0])).toEqual({ language: 'auto', kind: 'document', document: 'doc-1', action: 'document_analysis' })
  })

  it('explains a law section', async () => {
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        return ok({ conversation: conversation({ kind: 'general', context: { case: null, document: null } }), messages: [message({ action: 'explain_law', params: { act: 'BNS', section: '103' } }), answer()] }, 201)
      }
      if (method === 'GET' && path === '/ai/conversations/conv-1') {
        return ok({ conversation: conversation({ kind: 'general', context: { case: null, document: null } }), messages: [message({ action: 'explain_law', params: { act: 'BNS', section: '103' } }), answer()] })
      }
    })
    const { router } = renderRoute('/advocate/ai/new', advocate())

    await userEvent.click(await screen.findByRole('radio', { name: /Explain a law section/ }))
    expect(screen.queryByRole('textbox', { name: 'Your question' })).toBeNull()
    const form = screen.getByTestId('ai-explain-law')
    const explain = within(form).getByRole('button', { name: 'Explain' })
    expect(explain).toBeDisabled()
    await userEvent.type(within(form).getByRole('textbox', { name: 'Act' }), 'BNS')
    await userEvent.type(within(form).getByRole('textbox', { name: 'Section' }), '103')
    await userEvent.click(explain)

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/conv-1'))
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations')[0])).toEqual({ language: 'auto', action: 'explain_law', params: { act: 'BNS', section: '103' } })
    expect(await screen.findByTestId('ai-message-user')).toHaveTextContent('Explain Section 103 of BNS')
  })

  it('keeps the act and section when an explain-law question is refused', async () => {
    aiApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        return { status: 422, body: { success: false, code: 'validation_failed', message: 'Invalid.', errors: { 'params.section': ['The section is not valid.'] } } }
      }
    })
    renderRoute('/advocate/ai/new', advocate())

    await userEvent.click(await screen.findByRole('radio', { name: /Explain a law section/ }))
    const form = screen.getByTestId('ai-explain-law')
    await userEvent.type(within(form).getByRole('textbox', { name: 'Act' }), 'BNS')
    await userEvent.type(within(form).getByRole('textbox', { name: 'Section' }), '9999')
    await userEvent.click(within(form).getByRole('button', { name: 'Explain' }))

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Section' })).toHaveAccessibleDescription('The section is not valid.'))
    expect(screen.getByRole('textbox', { name: 'Section' })).toHaveValue('9999')
    expect(screen.getByRole('textbox', { name: 'Act' })).toHaveValue('BNS')
  })

  it('says why the box is off in a saved chat when the status cannot be loaded, and retries', async () => {
    let failing = true
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/status' && failing) return { status: 500, body: { success: false, message: 'Down.' } }
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), answer()] })
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    expect(await screen.findByTestId('ai-status-error')).toHaveTextContent("The assistant's status could not be loaded.")
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('placeholder', 'Legal AI cannot answer right now')
    failing = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByTestId('ai-status-error')).toBeNull())
    expect(calls(fetchMock, 'GET', '/ai/status').length).toBeGreaterThan(1)
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('placeholder', 'Ask about this case…')
  })

  it('explains honestly when case and document questions are not available', async () => {
    aiApi(undefined, () => status({ local_available: false, case_ai_available: false, document_search: 'unavailable' }))
    renderRoute('/advocate/ai/new?case=case-1', advocate())

    expect(await screen.findByTestId('ai-case-unavailable')).toHaveTextContent('the local AI model is not running')
    await waitFor(() => expect(screen.getByRole('radio', { name: /About a case/ })).toBeDisabled())
    expect(screen.getByRole('radio', { name: /About a document/ })).toBeDisabled()
    expect(screen.getByRole('radio', { name: /General question/ })).toBeEnabled()
    expect(screen.queryByTestId('picked-case')).toBeNull()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('does not offer tasks or questions about a document without readable text', async () => {
    aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/documents/doc-1') {
        return ok({ document: makeDocument({ text: { status: 'pending', engine: null, languages: null, confidence: null, excerpt: null } as DocumentItem['text'] }), versions: [], case_clients: [] })
      }
    })
    renderRoute('/advocate/ai/new?document=doc-1', advocate())

    const picked = await screen.findByTestId('picked-document')
    expect(picked.parentElement).toHaveTextContent('This document has no readable text yet, so the assistant cannot read it.')
    const tasks = screen.getByRole('group', { name: 'Prepared tasks' })
    for (const task of within(tasks).getAllByRole('button')) expect(task).toBeDisabled()
    const box = screen.getByRole('textbox', { name: 'Your question' })
    expect(box).toHaveAttribute('placeholder', 'This document has no readable text yet')
    expect(box).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('stops a first answer and opens its conversation with a way to reload it', async () => {
    const stream = controlledStream()
    aiApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') return stream.response()
      if (method === 'GET' && path === '/ai/conversations/conv-1') {
        return ok({ conversation: conversation({ kind: 'general', context: { case: null, document: null } }), messages: [message({ action: null, content: 'Is bail likely?' })] })
      }
    })
    const { router } = renderRoute('/advocate/ai/new', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await waitFor(() => expect(box).toBeEnabled())
    await userEvent.type(box, 'Is bail likely?{Enter}')
    stream.send('start', { conversation: conversation({ kind: 'general', context: { case: null, document: null } }), user_message: message({ uuid: 'm-3', action: null, content: 'Is bail likely?' }) })
    stream.send('delta', { text: 'Bail depends' })
    await waitFor(() => expect(screen.getByTestId('ai-message-live')).toHaveTextContent('Bail depends'))
    await userEvent.click(screen.getByRole('button', { name: 'Stop the answer' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/conv-1'))
    expect(router.state.location.search).toBe('?notice=stopped')
    expect(await screen.findByTestId('ai-stopped')).toHaveTextContent('The assistant still finishes and saves it')
    await userEvent.click(screen.getByRole('button', { name: 'Reload conversation' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.queryByTestId('ai-stopped')).toBeNull()
  })

  it('drops the stopped notice once the chat goes on', async () => {
    const stream = controlledStream()
    aiApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations/conv-1/messages') return stream.response()
      if (method === 'GET' && path === '/ai/conversations/conv-1') {
        return ok({ conversation: conversation({ kind: 'general', context: { case: null, document: null } }), messages: [message({ action: null, content: 'Is bail likely?' }), answer()] })
      }
    })
    const { router } = renderRoute('/advocate/ai/conv-1?notice=stopped', advocate())

    expect(await screen.findByTestId('ai-stopped')).toBeInTheDocument()
    const box = screen.getByRole('textbox', { name: 'Your question' })
    await waitFor(() => expect(box).toBeEnabled())
    await userEvent.type(box, 'And anticipatory bail?{Enter}')
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.queryByTestId('ai-stopped')).toBeNull()
  })

  it('opens the conversation of a failed first answer with the error and the question back in the box', async () => {
    const stream = controlledStream()
    aiApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') return stream.response()
      if (method === 'GET' && path === '/ai/conversations/conv-1') {
        return ok({ conversation: conversation({ kind: 'general', context: { case: null, document: null } }), messages: [message({ action: null, content: 'Is bail likely?' })] })
      }
    })
    const { router } = renderRoute('/advocate/ai/new', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await waitFor(() => expect(box).toBeEnabled())
    await userEvent.type(box, 'Is bail likely?{Enter}')
    stream.send('start', { conversation: conversation({ kind: 'general', context: { case: null, document: null } }), user_message: message({ uuid: 'm-3', action: null, content: 'Is bail likely?' }) })
    stream.send('error', { error_code: 'timeout' })
    stream.close()

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/conv-1'))
    // The saved chat opens with the stored question; the box gets it back once that chat is on screen.
    expect(await screen.findByRole('heading', { name: 'Sharma v. State of UP' })).toBeInTheDocument()
    expect(screen.getByTestId('ai-request-error')).toHaveTextContent('The AI provider took too long to answer.')
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue('Is bail likely?')
  })
})

describe('Legal AI: entry points', () => {
  const caseApi = () =>
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
      if (method === 'GET' && path === '/documents/doc-1') return ok({ document: makeDocument(), versions: [], case_clients: [] })
      if (method === 'GET') return ok(paged([]))
    })

  it('links from a case and a document to a new conversation about them', async () => {
    caseApi()
    renderRoute('/advocate/cases/case-1', advocate())
    expect(await screen.findByRole('link', { name: 'Ask AI about this case' })).toHaveAttribute('href', '/advocate/ai/new?case=case-1')
  })

  it('links from a document detail page', async () => {
    caseApi()
    renderRoute('/advocate/documents/doc-1', advocate())
    expect(await screen.findByRole('link', { name: 'Ask AI about this document' })).toHaveAttribute('href', '/advocate/ai/new?document=doc-1')
  })

  it('hides the links without the AI assistant permission', async () => {
    caseApi()
    renderRoute('/advocate/cases/case-1', advocateUser())
    expect(await screen.findByRole('heading', { level: 1, name: 'Sharma v. State of UP' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ask AI about this case' })).toBeNull()
  })
})

const overview = (overrides: Partial<AdminLibraryOverview> = {}): AdminLibraryOverview => ({
  acts: { with_text: 0, link_only: 0, repealed: 0 },
  judgments: { total: 0, by_court: [] },
  index: { sources: 0, indexed: 0, passages: 0, embedded: 0, embedding_model: 'nomic-embed-text', embeddings_available: true },
  catalogue: { acts: 14, in_library: 0, verified_on: '2026-12-09' },
  active_run: null,
  ...overrides,
})

const importOptions = {
  sources: ['sc_open_data', 'hc_open_data'],
  high_courts: [
    { code: '7_26', name: 'High Court of Delhi' },
    { code: '11_24', name: 'High Court of Sikkim' },
  ],
  years: { min: 1950, max: 2026 },
  max_per_run: 100,
  license: 'CC-BY-4.0',
}

const run = (overrides: Partial<AdminLibraryRun> = {}): AdminLibraryRun => ({
  uuid: 'run-1',
  type: 'sc_open_data',
  params: { year: 2024, limit: 25, offset: 0 },
  status: 'completed',
  requested: 25,
  created: 25,
  updated: 0,
  unchanged: 0,
  failed: 0,
  errors: [],
  started_at: '2026-12-09T05:00:00+00:00',
  finished_at: '2026-12-09T05:02:00+00:00',
  created_at: '2026-12-09T05:00:00+00:00',
  ...overrides,
})

/** The admin library page's own reads; `extra` answers first. */
function libraryApi(extra: Handler = () => undefined, state: { overview?: () => AdminLibraryOverview; runs?: () => AdminLibraryRun[] } = {}) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    const { method, path } = request
    if (method !== 'GET') return undefined
    if (path === '/admin/ai/library') return ok(paged([]))
    if (path === '/admin/ai/library/overview') return ok((state.overview ?? overview)())
    if (path === '/admin/ai/library/import-options') return ok(importOptions)
    if (path === '/admin/ai/library/imports') return ok(paged((state.runs ?? (() => []))(), undefined, 1, 8))
  })
}

const admin = () => makeUser(['super_admin'], ['portal.admin.access', 'admin.ai.manage'], { name: 'Platform Admin' })

describe('Super Admin: legal library', () => {
  it('is in the admin navigation and says honestly what the library holds', async () => {
    libraryApi()
    renderRoute('/admin/ai/library', admin())

    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'AI' })).toHaveAttribute('href', '/admin/ai')
    expect(await screen.findByRole('tab', { name: 'Legal library' })).toHaveAttribute('aria-selected', 'true')
    const note = screen.getByTestId('library-sources-note')
    expect(note).toHaveTextContent('only what has really been imported and checked')
    expect(note).toHaveTextContent('India Code does not allow its act texts to be copied without written permission')
    expect(await screen.findByText('The library is empty')).toBeInTheDocument()
    expect(await screen.findByText('Nothing has been imported yet')).toBeInTheDocument()
  })

  it('shows real counts, keeps link-only acts apart and starts an update check', async () => {
    let active: AdminLibraryRun | null = null
    const fetchMock = libraryApi(
      ({ method, path }) => {
        if (method === 'POST' && path === '/admin/ai/library/check-updates') {
          active = run({ uuid: 'run-2', type: 'update_check', status: 'running', params: {}, requested: 35, created: 0, unchanged: 12, finished_at: null })
          return ok(active, 202)
        }
      },
      {
        overview: () =>
          overview({
            acts: { with_text: 0, link_only: 14, repealed: 3 },
            judgments: {
              total: 35,
              by_court: [
                { court: 'Supreme Court of India', total: 25 },
                { court: 'High Court of Delhi', total: 10 },
              ],
            },
            index: { sources: 35, indexed: 35, passages: 1970, embedded: 1970, embedding_model: 'nomic-embed-text', embeddings_available: true },
            catalogue: { acts: 14, in_library: 14, verified_on: '2026-12-09' },
            active_run: active,
          }),
      },
    )
    renderRoute('/admin/ai/library', admin())

    const panel = await screen.findByTestId('library-overview')
    expect(panel).toHaveTextContent('Acts with text0')
    expect(panel).toHaveTextContent('Acts as links only14Text not imported · 3 repealed')
    expect(panel).toHaveTextContent('Judgments35Supreme Court of India 25 · High Court of Delhi 10')
    expect(panel).toHaveTextContent('Search index35 / 351,970 passages')
    expect(within(panel).queryByText('Keyword search only')).toBeNull()

    await userEvent.click(within(panel).getByRole('button', { name: 'Check for updates' }))
    expect(await within(panel).findByTestId('library-active-run')).toHaveTextContent('Update check: 12 of 35 processed')
    expect(within(panel).getByRole('button', { name: 'Rebuild search index' })).toBeDisabled()
    expect(calls(fetchMock, 'POST', '/admin/ai/library/check-updates')).toHaveLength(1)
  })

  it('rejects invalid pasted JSON locally and shows the server validation errors per entry', async () => {
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/ai/library') {
        return {
          status: 422,
          body: {
            success: false,
            code: 'validation_failed',
            message: 'The given data was invalid.',
            errors: { 'sources.0.source_url': ['The source address field is required.'], 'sources.1.sections': ['The sections field is required.'] },
          },
        }
      }
    })
    renderRoute('/admin/ai/library', admin())

    const card = await screen.findByTestId('library-import')
    await userEvent.click(within(card).getByRole('radio', { name: 'Paste JSON' }))
    const box = within(card).getByRole('textbox', { name: 'JSON' })
    await userEvent.click(box)
    await userEvent.paste('{"kind": "act",')
    await userEvent.click(within(card).getByRole('button', { name: 'Import' }))
    expect(within(card).getByTestId('library-problem')).toHaveTextContent('This is not valid JSON')
    expect(calls(fetchMock, 'POST', '/admin/ai/library')).toHaveLength(0)

    await userEvent.clear(box)
    await userEvent.paste('{"sources": [{"kind": "act", "title": "BNS"}, {"kind": "act", "title": "IPC"}]}')
    await userEvent.click(within(card).getByRole('button', { name: 'Import' }))

    const errors = await within(card).findByTestId('library-errors')
    expect(errors).toHaveTextContent('Entry 1: The source address field is required.')
    expect(errors).toHaveTextContent('Entry 2: The sections field is required.')
    expect(errors).not.toHaveTextContent('source_url')
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/library')[0])).toEqual({ sources: [{ kind: 'act', title: 'BNS' }, { kind: 'act', title: 'IPC' }] })
  })

  it('imports a JSON file, lists, views and deletes entries', async () => {
    let entries = [
      { uuid: 'lib-1', kind: 'act' as const, title: 'Bharatiya Nyaya Sanhita, 2023', short_name: 'BNS', citations: [], court: null, decided_on: null, year: 2023, source_url: 'https://www.indiacode.nic.in/bns', sections_count: 1 },
    ]
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/library') return ok(paged(entries))
      if (method === 'POST' && path === '/admin/ai/library') return ok({ imported: entries, replaced: 1, created: 0, updated: 1, unchanged: 0 }, 201)
      if (method === 'GET' && path === '/admin/ai/library/lib-1') return ok(libraryEntry)
      if (method === 'DELETE' && path === '/admin/ai/library/lib-1') {
        entries = []
        return ok(null)
      }
    })
    renderRoute('/admin/ai/library', admin())

    const card = await screen.findByTestId('library-import')
    await userEvent.upload(within(card).getByTestId('library-file'), new File(['{"kind":"act"}'], 'bns.json', { type: 'application/json' }))
    expect(card).toHaveTextContent('Selected: bns.json')
    await userEvent.click(within(card).getByRole('button', { name: 'Import' }))
    expect(await within(card).findByTestId('library-imported')).toHaveTextContent('Imported 1 entry (1 replaced).')
    const post = calls(fetchMock, 'POST', '/admin/ai/library')[0]
    expect(post.init?.body).toBeInstanceOf(FormData)
    expect((post.init?.body as FormData).get('file')).toBeInstanceOf(File)

    const row = await screen.findByTestId('library-row')
    expect(row).toHaveTextContent('BNS · 2023 · 1 section')
    expect(within(row).queryByTestId('law-link-only')).toBeNull()
    await userEvent.click(within(row).getByRole('button', { name: 'View Bharatiya Nyaya Sanhita, 2023' }))
    expect(await within(row).findByText('Whoever commits murder shall be punished with death or imprisonment for life.')).toBeInTheDocument()

    await userEvent.click(within(row).getByRole('button', { name: 'Delete' }))
    await userEvent.click(within(within(row).getByRole('group')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('The library is empty')).toBeInTheDocument()
    expect(calls(fetchMock, 'DELETE', '/admin/ai/library/lib-1')).toHaveLength(1)
  })

  it('refuses a file that is not JSON before uploading', async () => {
    const fetchMock = libraryApi()
    renderRoute('/admin/ai/library', admin())
    const card = await screen.findByTestId('library-import')
    await userEvent.upload(within(card).getByTestId('library-file'), new File(['x'], 'bns.pdf', { type: 'application/pdf' }), { applyAccept: false })
    expect(within(card).getByTestId('library-problem')).toHaveTextContent('Choose a .json file.')
    expect(within(card).getByRole('button', { name: 'Import' })).toBeDisabled()
    expect(calls(fetchMock, 'POST', '/admin/ai/library')).toHaveLength(0)
  })

  it('marks repealed and link-only acts, filters the list and shows status, amendments and judgment text', async () => {
    const ipc = {
      uuid: 'lib-ipc', kind: 'act' as const, title: 'The Indian Penal Code, 1860', short_name: 'IPC', citations: [], court: null, decided_on: null, year: 1860,
      source_url: 'https://indiacode.gov.in/act/0a10cc58-673f-4432-8b71-0e9e758814a5', sections_count: 0, text_status: 'link_only' as const, origin: 'catalogue' as const,
      status: 'repealed' as const, act_number: '45', enacted_on: '1860-10-06', repealed_on: '2024-07-01', repealed_by: 'The Bharatiya Nyaya Sanhita, 2023',
    }
    const judgment = {
      uuid: 'lib-j', kind: 'judgment' as const, title: 'Asha Rani v. State of NCT of Delhi', short_name: null, citations: [], court: 'High Court of Delhi', decided_on: '2024-04-09',
      year: 2024, source_url: 'https://example.org/asha.pdf', sections_count: 0, text_status: 'imported' as const, origin: 'hc_open_data' as const, case_number: 'CRL.M.C./1411/2023',
    }
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/library') return ok(paged([ipc, judgment]))
      if (method === 'GET' && path === '/admin/ai/library/lib-ipc') {
        return ok({ ...ipc, aliases: ['Indian Penal Code'], summary: null, sections: [], body: null, status_note: 'India Code has no central record of this repealed act.', version: 1, amendments: [] })
      }
      if (method === 'GET' && path === '/admin/ai/library/lib-j') {
        return ok({
          ...judgment, aliases: [], summary: null, sections: [], body: `IN THE HIGH COURT OF DELHI ${'x'.repeat(3200)} END OF ORDER`, bench: 'A. JUDGE', version: 2, indexed: true,
          license: 'CC-BY-4.0', attribution: 'Indian High Court Judgments (AWS Open Data)', verified_at: '2026-12-09T05:02:00+00:00',
          amendments: [{ title: 'Example (Amendment) Act, 2025', act_number: '7', year: 2025, enacted_on: null, effective_on: '2025-04-01', sections: ['318'], note: 'Substituted sub-section (4).', source_url: null }],
        })
      }
    })
    renderRoute('/admin/ai/library', admin())

    const [act, order] = await screen.findAllByTestId('library-row')
    expect(within(act).getByTestId('law-repealed')).toHaveTextContent('Repealed')
    expect(within(act).getByTestId('law-link-only')).toHaveTextContent('Text not imported')
    expect(act).toHaveTextContent('IPC · Act 45 of 1860')
    expect(act).not.toHaveTextContent('0 sections')
    expect(act).toHaveTextContent('Repealed with effect from 1 Jul 2024 by The Bharatiya Nyaya Sanhita, 2023.')
    expect(order).toHaveTextContent('CRL.M.C./1411/2023 · High Court of Delhi · 9 Apr 2024')

    await userEvent.click(within(act).getByRole('button', { name: 'View The Indian Penal Code, 1860' }))
    const detail = await within(act).findByTestId('library-entry')
    expect(detail).toHaveTextContent('Only the official link and facts are stored.')
    expect(detail).toHaveTextContent('India Code has no central record of this repealed act.')
    expect(within(detail).getByTestId('library-facts')).toHaveTextContent('OriginOfficial act links')
    expect(within(detail).getByTestId('library-facts')).toHaveTextContent('Text checkedNo text to check')

    await userEvent.click(within(order).getByRole('button', { name: 'View Asha Rani v. State of NCT of Delhi' }))
    const text = await within(order).findByTestId('library-body')
    expect(text).not.toHaveTextContent('END OF ORDER')
    await userEvent.click(within(text).getByRole('button', { name: 'Show the full text' }))
    expect(text).toHaveTextContent('END OF ORDER')
    const facts = within(order).getByTestId('library-facts')
    expect(facts).toHaveTextContent('OriginHigh Court open data')
    expect(facts).toHaveTextContent('Search indexIndexed')
    expect(facts).toHaveTextContent('LicenceCC-BY-4.0 · Indian High Court Judgments (AWS Open Data)')
    expect(within(order).getByTestId('library-amendments')).toHaveTextContent('Example (Amendment) Act, 2025in effect from 1 Apr 2025 · sections 318 · Substituted sub-section (4).')

    const list = screen.getByTestId('library-list')
    await userEvent.selectOptions(within(list).getByRole('combobox', { name: 'Text' }), 'link_only')
    await userEvent.selectOptions(within(list).getByRole('combobox', { name: 'Status' }), 'repealed')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/admin/ai/library').at(-1)!
      expect([last.url.searchParams.get('text_status'), last.url.searchParams.get('status')]).toEqual(['link_only', 'repealed'])
    })
  })

  it('starts a High Court import from the open dataset and explains a refusal', async () => {
    let busy = true
    const fetchMock = libraryApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/admin/ai/library/import-options/benches') {
        return search.get('court') === '7_26' ? ok({ benches: ['dhcdb', 'dhcos'] }) : ok({ benches: [] })
      }
      if (method === 'POST' && path === '/admin/ai/library/imports') {
        if (busy) return { status: 409, body: { success: false, code: 'library_import_busy', message: 'Another import is still running. Wait for it to finish.' } }
        return ok(run({ uuid: 'run-3', type: 'hc_open_data', status: 'queued' }), 202)
      }
    })
    renderRoute('/admin/ai/library', admin())

    const card = await screen.findByTestId('library-import')
    await userEvent.click(within(card).getByRole('tab', { name: 'Court judgments' }))
    const form = await within(card).findByTestId('library-judgment-import')
    expect(form).toHaveTextContent('licence CC-BY-4.0; no account, no cost')
    // Supreme Court needs only a year and a number.
    expect(within(form).queryByRole('combobox', { name: 'High Court' })).toBeNull()
    expect(within(form).getByRole('button', { name: 'Start import' })).toBeEnabled()

    await userEvent.click(within(form).getByRole('radio', { name: 'High Court' }))
    expect(within(form).getByRole('button', { name: 'Start import' })).toBeDisabled()
    const year = within(form).getByRole('spinbutton', { name: 'Year' })
    await userEvent.clear(year)
    await userEvent.type(year, '2024')
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'High Court' }), '7_26')
    await within(form).findByRole('option', { name: 'dhcdb' })
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Bench' }), 'dhcdb')
    const many = within(form).getByRole('spinbutton', { name: 'How many' })
    await userEvent.clear(many)
    await userEvent.type(many, '10')

    await userEvent.click(within(form).getByRole('button', { name: 'Start import' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('Another import is still running.')

    busy = false
    await userEvent.click(within(form).getByRole('button', { name: 'Start import' }))
    expect(await within(form).findByTestId('library-run-started')).toHaveTextContent('Import started.')
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/library/imports')[1])).toEqual({ type: 'hc_open_data', year: 2024, limit: 10, offset: 0, court: '7_26', bench: 'dhcdb', min_size_kb: 100 })
    const benches = calls(fetchMock, 'GET', '/admin/ai/library/import-options/benches').at(-1)!
    expect([benches.url.searchParams.get('year'), benches.url.searchParams.get('court')]).toEqual(['2024', '7_26'])
  })

  it('adds the official act links and says that no act text was imported', async () => {
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/ai/library/catalogue') return ok({ imported: [], replaced: 0, created: 14, updated: 0, unchanged: 0 }, 201)
    })
    renderRoute('/admin/ai/library', admin())

    const card = await screen.findByTestId('library-import')
    await userEvent.click(within(card).getByRole('tab', { name: 'Official act links' }))
    const panel = within(card).getByTestId('library-catalogue')
    expect(panel).toHaveTextContent('No act text is imported')
    expect(await within(panel).findByTestId('library-catalogue-state')).toHaveTextContent('14 acts in the list · 0 in the library as links · links checked on 9 Dec 2026')
    await userEvent.click(within(panel).getByRole('button', { name: 'Add official act links' }))
    expect(await within(panel).findByTestId('library-catalogue-added')).toHaveTextContent('Added 14, updated 0, already present 0. No act text was imported.')
    expect(calls(fetchMock, 'POST', '/admin/ai/library/catalogue')).toHaveLength(1)
  })

  it('lists every run with what it wrote and why items were refused', async () => {
    libraryApi(() => undefined, {
      runs: () => [
        run({
          uuid: 'run-9', type: 'hc_open_data', status: 'partial', params: { year: 2024, court: '7_26', bench: 'dhcdb', limit: 10, offset: 20 }, requested: 10, created: 7, updated: 1, failed: 2,
          errors: [
            { item: '2024/7_26/dhcdb/DLHC01', code: 'text_too_short' },
            { item: '2024/7_26/dhcdb/DLHC02', code: 'text_mismatch' },
          ],
        }),
        run({ uuid: 'run-8', type: 'reindex', status: 'failed', params: {}, requested: 3, created: 0, failed: 3, errors: [{ item: null, code: 'some_new_code' }] }),
      ],
    })
    renderRoute('/admin/ai/library', admin())

    const [partial, failed] = await screen.findAllByTestId('library-run')
    expect(partial).toHaveAttribute('data-status', 'partial')
    expect(partial).toHaveTextContent('Completed with problems')
    expect(partial).toHaveTextContent('High Court judgments')
    expect(partial).toHaveTextContent('2024 · High Court of Delhi · dhcdb · up to 10 · after the first 20')
    expect(within(partial).getByTestId('library-run-counts')).toHaveTextContent('Processed 10 · new 7 · updated 1 · unchanged 0 · not imported 2')
    const problems = within(partial).getByTestId('library-run-errors')
    expect(problems).toHaveTextContent('2024/7_26/dhcdb/DLHC01: The file has no readable text (probably a scan).')
    expect(problems).toHaveTextContent('2024/7_26/dhcdb/DLHC02: The text does not match the case named in its record.')
    expect(failed).toHaveTextContent('Failed')
    expect(within(failed).getByTestId('library-run-errors')).toHaveTextContent('It could not be imported.')
  })
})
