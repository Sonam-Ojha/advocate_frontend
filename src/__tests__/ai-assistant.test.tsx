import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiConversation, AiMessage, AiStatus } from '@/features/ai/types'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

const advocate = () => advocateUser({ permissions: ['portal.advocate.access', 'ai.assistant.use'] })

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
      daily: { requests: 3, request_limit: 50, tokens: 1200, token_limit: null, resets_at: '2026-12-09T18:30:00+00:00' },
      monthly: { requests: 9, request_limit: 1000, tokens: 5400, token_limit: 3000000, resets_at: '2026-12-31T18:30:00+00:00' },
    },
    ...overrides,
  }
}

const externalOnly = (overrides: Partial<AiStatus> = {}) =>
  status({
    available: false,
    reason: 'consent_required',
    uses_external_provider: true,
    providers: [{ provider: 'openai', label: 'OpenAI', external: true }],
    ...overrides,
  })

function conversation(overrides: Partial<AiConversation> = {}): AiConversation {
  return {
    uuid: 'conv-1',
    title: 'Limitation for money recovery',
    language: 'en',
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
    content: 'What is the limitation period for a money recovery suit?',
    status: 'completed',
    error_code: null,
    provider: null,
    provider_label: null,
    model: null,
    used_fallback: false,
    input_tokens: null,
    output_tokens: null,
    created_at: '2026-12-09T04:00:00+00:00',
    ...overrides,
  }
}

const answer = (overrides: Partial<AiMessage> = {}) =>
  message({
    uuid: 'm-2',
    role: 'assistant',
    content: 'Generally **three years** under the Limitation Act, 1963.\n- Article 19: money lent\n- Article 113: residuary',
    provider: 'ollama',
    provider_label: 'Ollama (local)',
    model: 'llama3.2',
    input_tokens: 120,
    output_tokens: 80,
    ...overrides,
  })

/** Status + empty list; `extra` answers first. */
function aiApi(extra: ApiHandler = () => undefined, current: () => AiStatus = () => status()) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    const { method, path } = request
    if (method === 'GET' && path === '/ai/status') return ok(current())
    if (method === 'GET' && path === '/ai/conversations') return ok(paged([]))
  })
}

describe('Legal AI assistant', () => {
  it('is in the advocate navigation for users with the AI permission only', async () => {
    aiApi()
    renderRoute('/advocate/ai', advocate())
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'Legal AI' })).toHaveAttribute('href', '/advocate/ai')
    expect(await screen.findByTestId('ai-disclaimer')).toHaveTextContent('not legal advice')
    expect(screen.getByTestId('ai-disclaimer')).toHaveTextContent('Verify with primary sources')
  })

  it('asks for confirmation before using an external provider and records it', async () => {
    let consented = false
    const fetchMock = aiApi(
      ({ method, path }) => {
        if (method === 'POST' && path === '/ai/consent') {
          consented = true
          return ok(status({ uses_external_provider: true, external_consent_at: '2026-12-09T04:30:00+00:00', providers: [{ provider: 'openai', label: 'OpenAI', external: true }] }))
        }
      },
      () => (consented ? status({ uses_external_provider: true, external_consent_at: '2026-12-09T04:30:00+00:00' }) : externalOnly()),
    )
    renderRoute('/advocate/ai', advocate())

    const card = await screen.findByTestId('ai-consent')
    expect(card).toHaveTextContent('Messages you send here are processed by: OpenAI.')
    expect(card).toHaveTextContent('No case, client or document data is sent automatically')
    expect(card).toHaveTextContent('Do not paste confidential client information')
    // Nothing can be sent before the confirmation.
    expect(screen.getAllByRole('button', { name: 'Send' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('placeholder', 'Confirm the notice above to start')

    const accept = within(card).getByRole('button', { name: 'I understand, continue' })
    expect(accept).toBeDisabled()
    await userEvent.click(within(card).getByLabelText('I understand that my messages are sent to the providers above.'))
    await userEvent.click(accept)

    await waitFor(() => expect(screen.queryByTestId('ai-consent')).toBeNull())
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/consent')[0])).toEqual({ accepted: true })
    await userEvent.click(await screen.findByTestId('ai-usage-summary'))
    expect(await screen.findByTestId('ai-consent-given')).toHaveTextContent('You confirmed the external-provider notice on')
  })

  it('withdraws the confirmation from the usage panel', async () => {
    const fetchMock = aiApi(
      ({ method, path }) => (method === 'DELETE' && path === '/ai/consent' ? ok(externalOnly()) : undefined),
      () => status({ uses_external_provider: true, external_consent_at: '2026-12-08T04:30:00+00:00' }),
    )
    renderRoute('/advocate/ai', advocate())

    await userEvent.click(await screen.findByTestId('ai-usage-summary'))
    const usage = await screen.findByTestId('ai-usage')
    expect(usage).toHaveTextContent('3 of 50 questions')
    // No token limit today: no tokens row.
    expect(usage).not.toHaveTextContent('1,200')
    await userEvent.click(within(usage).getByRole('button', { name: 'Withdraw confirmation' }))
    await userEvent.click(within(usage).getByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/ai/consent')).toHaveLength(1))
    expect(await screen.findByTestId('ai-consent')).toBeInTheDocument()
  })

  it('explains honestly when no AI provider is set up', async () => {
    aiApi(undefined, () => status({ available: false, reason: 'not_configured', providers: [] }))
    renderRoute('/advocate/ai', advocate())
    expect(await screen.findByTestId('ai-unavailable')).toHaveTextContent('No AI provider is set up yet')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('placeholder', 'Legal AI cannot answer right now')
    expect(screen.queryByRole('group', { name: 'Suggested questions' })).toBeNull()
  })

  it('starts a conversation that answers in the language of the question and shows the answer with its provider', async () => {
    const fetchMock = aiApi(({ method, path, body }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        const content = (body as { content: string }).content
        return ok(
          {
            conversation: conversation(),
            messages: [message({ content }), answer({ used_fallback: true, content: 'Plain <b>text</b> only.\n\n**Three years** in most cases.' })],
          },
          201,
        )
      }
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [] })
    })
    const { router } = renderRoute('/advocate/ai', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await userEvent.type(box, 'Limitation for money recovery?{Shift>}{Enter}{/Shift}In Delhi.')
    expect(calls(fetchMock, 'POST', '/ai/conversations')).toHaveLength(0)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled())
    await userEvent.type(box, '{Enter}')

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/conv-1'))
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations')[0])).toEqual({ content: 'Limitation for money recovery?\nIn Delhi.', language: 'auto' })

    const reply = await screen.findByTestId('ai-message-assistant')
    // Text is never injected as HTML; bold is a real <strong>.
    expect(reply).toHaveTextContent('Plain <b>text</b> only.')
    expect(reply.querySelector('b')).toBeNull()
    expect(within(reply).getByText('Three years').tagName).toBe('STRONG')
    expect(reply).toHaveTextContent('Answered by Ollama (local)')
    expect(within(reply).getByTestId('ai-fallback')).toHaveTextContent('Fallback provider used')
    expect(screen.getByTestId('ai-message-user')).toHaveTextContent('Limitation for money recovery? In Delhi.')
    expect(screen.getByRole('heading', { name: 'Limitation for money recovery' })).toBeInTheDocument()
  })

  it('shows a failed answer with a translated error and retries the question', async () => {
    let answered = false
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') {
        return ok({ conversation: conversation(), messages: [message(), answer({ status: 'failed', content: null, error_code: 'timeout' })] })
      }
      if (method === 'POST' && path === '/ai/conversations/conv-1/messages') {
        answered = true
        return ok({ conversation: conversation({ message_count: 4 }), messages: [message({ uuid: 'm-3' }), answer({ uuid: 'm-4' })] }, 201)
      }
      if (method === 'GET' && path === '/ai/conversations') return ok(paged([conversation()]))
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    const failed = await screen.findByTestId('ai-message-failed')
    expect(failed).toHaveTextContent('The AI provider took too long to answer.')
    await userEvent.click(within(failed).getByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(answered).toBe(true))
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations/conv-1/messages')[0])).toEqual({
      content: 'What is the limitation period for a money recovery suit?',
    })
    const reply = await screen.findByTestId('ai-message-assistant')
    expect(within(reply).getByRole('list')).toHaveTextContent('Article 19: money lent')
    // The retry was the last turn: the old failure no longer offers a retry.
    expect(within(screen.getByTestId('ai-message-failed')).queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('names the limit that was reached and keeps the question', async () => {
    aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), answer()] })
      if (method === 'POST' && path === '/ai/conversations/conv-1/messages') {
        return {
          status: 429,
          body: {
            success: false,
            code: 'ai_limit_reached',
            message: 'You have reached your AI usage limit.',
            meta: { limit: 'daily_requests', resets_at: '2026-12-09T18:30:00+00:00' },
          },
        }
      }
    })
    renderRoute('/advocate/ai/conv-1', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await screen.findByTestId('ai-message-assistant')
    await userEvent.type(box, 'And for a cheque bounce complaint?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('You have reached your limit (questions per day). You can ask again after')
    expect(box).toHaveValue('And for a cheque bounce complaint?')
  })

  it('empties the box as soon as a question is sent, while the answer is on its way', async () => {
    const fetchMock = aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), answer()] })
    })
    // The answer never arrives in this test: the POST stays pending.
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => ((init?.method ?? 'GET').toUpperCase() === 'POST' ? new Promise<Response>(() => undefined) : fetchMock(input, init))),
    )
    renderRoute('/advocate/ai/conv-1', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await screen.findByTestId('ai-message-assistant')
    await userEvent.type(box, 'And for a cheque bounce complaint?')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => expect(screen.getAllByTestId('ai-message-user').at(-1)).toHaveTextContent('And for a cheque bounce complaint?'))
    expect(box).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Stop the answer' })).toBeInTheDocument()
  })

  it('explains a consent refusal from the server', async () => {
    aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [] })
      if (method === 'POST' && path === '/ai/conversations/conv-1/messages') {
        return { status: 403, body: { success: false, code: 'ai_consent_required', message: 'Consent required.' } }
      }
    })
    renderRoute('/advocate/ai/conv-1', advocate())
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your question' }), 'Hello')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('Confirm the notice about external AI providers before asking.')
  })

  it('renames a conversation, changes its language and deletes it', async () => {
    let current = conversation()
    const fetchMock = aiApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: current, messages: [message(), answer()] })
      if (method === 'PATCH' && path === '/ai/conversations/conv-1') {
        current = { ...current, ...(body as Partial<AiConversation>) }
        return ok(current)
      }
      if (method === 'DELETE' && path === '/ai/conversations/conv-1') return ok(null)
      if (method === 'GET' && path === '/ai/conversations') return ok(paged([current]))
    })
    const { router } = renderRoute('/advocate/ai/conv-1', advocate())

    await screen.findByRole('heading', { name: 'Limitation for money recovery' })
    await userEvent.click(screen.getByRole('button', { name: 'Conversation options' }))
    const options = screen.getByRole('dialog', { name: 'Conversation options' })
    const title = within(options).getByLabelText('Conversation title')
    await userEvent.clear(title)
    await userEvent.type(title, 'Money suit limitation')
    await userEvent.click(within(options).getByRole('button', { name: 'Rename' }))
    expect(await screen.findByRole('heading', { name: 'Money suit limitation' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await userEvent.selectOptions(screen.getByTestId('ai-language'), 'hi')
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/ai/conversations/conv-1')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/ai/conversations/conv-1')[0])).toEqual({ title: 'Money suit limitation' })
    expect(bodyOf(calls(fetchMock, 'PATCH', '/ai/conversations/conv-1')[1])).toEqual({ language: 'hi' })
    await waitFor(() => expect(screen.getByTestId('ai-language')).toHaveValue('hi'))
    expect(await screen.findByText('New answers will be in हिन्दी.')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByTestId('ai-language'), 'auto')
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/ai/conversations/conv-1')).toHaveLength(3))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/ai/conversations/conv-1')[2])).toEqual({ language: 'auto' })
    expect(await screen.findByText('New answers will be in the language of your question.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Conversation options' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete conversation' }))
    const confirm = screen.getByRole('group', { name: 'Delete this conversation and all its messages? This cannot be undone.' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai'))
    expect(calls(fetchMock, 'DELETE', '/ai/conversations/conv-1')).toHaveLength(1)
  })

  it('lists and searches conversations, newest first from the API', async () => {
    const fetchMock = aiApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/ai/conversations') {
        return ok(search.get('search') ? paged([]) : paged([conversation(), conversation({ uuid: 'conv-2', title: 'Bail in NDPS cases', language: 'hi' })]))
      }
    })
    renderRoute('/advocate/ai', advocate())

    const list = await screen.findByTestId('ai-conversations')
    const link = await within(list).findByRole('link', { name: /Limitation for money recovery/ })
    expect(link).toHaveAttribute('href', '/advocate/ai/conv-1')
    expect(within(list).getByRole('link', { name: /Bail in NDPS cases/ })).toHaveTextContent('हिन्दी')

    await userEvent.type(within(list).getByRole('searchbox', { name: 'Search conversations' }), 'zzz')
    expect(await within(list).findByText('No matching conversations')).toBeInTheDocument()
    expect(within(list).getByText('Try a different word.')).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/ai/conversations').at(-1)!.url.searchParams.get('search')).toBe('zzz')
    await userEvent.click(within(list).getByRole('button', { name: 'Clear filters' }))
    expect(await within(list).findByRole('link', { name: /Limitation for money recovery/ })).toBeInTheDocument()
    expect(within(list).getByRole('searchbox', { name: 'Search conversations' })).toHaveValue('')
  })

  it('hides search and filters while there are no conversations', async () => {
    aiApi()
    renderRoute('/advocate/ai', advocate())
    const list = await screen.findByTestId('ai-conversations')
    expect(await within(list).findByText('Your chats appear here.')).toBeInTheDocument()
    expect(within(list).queryByRole('searchbox')).toBeNull()
    expect(within(list).queryByTestId('ai-kind-filter')).toBeNull()
  })

  it('starts new conversations on Auto (answers in the language of the question), in Hindi too', async () => {
    const fetchMock = aiApi(({ method, path }) =>
      method === 'POST' && path === '/ai/conversations'
        ? { status: 503, body: { success: false, code: 'ai_unavailable', message: 'Unavailable.' } }
        : undefined,
    )
    renderRoute('/advocate/ai/new', advocateUser({ locale: 'hi', permissions: ['portal.advocate.access', 'ai.assistant.use'] }))

    const select = await screen.findByTestId('ai-language')
    expect(select).toHaveValue('auto')
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual(['ऑटो', 'English', 'हिन्दी'])
    await userEvent.type(screen.getByRole('textbox', { name: 'आपका प्रश्न' }), 'जमानत क्या है?{Enter}')
    expect(await screen.findByTestId('ai-request-error')).toHaveTextContent('AI सहायक अभी उपलब्ध नहीं है')
    expect(bodyOf(calls(fetchMock, 'POST', '/ai/conversations')[0])).toEqual({ content: 'जमानत क्या है?', language: 'auto' })
  })

  it('greets by first name and puts a suggested question in the box without sending it', async () => {
    const fetchMock = aiApi()
    renderRoute('/advocate/ai', advocateUser({ name: 'Adv. Asha Verma', permissions: ['portal.advocate.access', 'ai.assistant.use'] }))

    expect(await screen.findByRole('heading', { name: 'Hi, Asha' })).toBeInTheDocument()
    const suggestions = await screen.findByRole('group', { name: 'Suggested questions' })
    await userEvent.click(within(suggestions).getByRole('button', { name: 'How does anticipatory bail work under the BNSS?' }))
    const box = screen.getByRole('textbox', { name: 'Your question' })
    expect(box).toHaveValue('How does anticipatory bail work under the BNSS?')
    expect(box).toHaveFocus()
    expect(calls(fetchMock, 'POST', '/ai/conversations')).toHaveLength(0)
  })

  it('marks the new chat in the history, and "New chat" starts over', async () => {
    aiApi()
    renderRoute('/advocate/ai', advocate())

    const newChat = await screen.findByRole('link', { name: 'New chat' })
    expect(newChat).toHaveAttribute('aria-current', 'page')
    const box = screen.getByRole('textbox', { name: 'Your question' })
    await waitFor(() => expect(box).toBeEnabled())
    await userEvent.type(box, 'A half-typed question')
    await userEvent.click(newChat)
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue(''))
  })

  it('opens the chat history at its own address, not as a conversation', async () => {
    const fetchMock = aiApi()
    renderRoute('/advocate/ai/history', advocate())

    expect(await screen.findByTestId('ai-conversations')).toBeInTheDocument()
    expect(await screen.findByRole('textbox', { name: 'Your question' })).toBeInTheDocument()
    expect(screen.queryByText('This conversation could not be loaded.')).toBeNull()
    expect(calls(fetchMock, 'GET', '/ai/conversations/history')).toHaveLength(0)
  })

  it('says under the chips why case and document questions are off', async () => {
    aiApi()
    renderRoute('/advocate/ai', advocate())

    expect(await screen.findByTestId('ai-case-unavailable')).toHaveTextContent('the local AI model is not running')
    const aboutCase = screen.getByRole('radio', { name: /About a case/ })
    expect(aboutCase).toBeDisabled()
    expect(aboutCase).toHaveAccessibleDescription(/the local AI model is not running/)
    expect(screen.getByRole('radio', { name: /About a document/ })).toBeDisabled()
    expect(screen.getByRole('radio', { name: /General question/ })).toBeChecked()
  })

  it('counts the characters only near the limit', async () => {
    aiApi(undefined, () => status({ max_message_length: 20 }))
    renderRoute('/advocate/ai', advocate())

    const box = await screen.findByRole('textbox', { name: 'Your question' })
    await waitFor(() => expect(box).toHaveAttribute('maxlength', '20'))
    await userEvent.type(box, 'Twelve chars')
    expect(screen.queryByText(/ characters$/)).toBeNull()
    await userEvent.type(box, ' more!')
    expect(screen.getByText('18 / 20 characters')).toBeInTheDocument()
  })

  it('copies an answer', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    try {
      aiApi(({ method, path }) => (method === 'GET' && path === '/ai/conversations/conv-1' ? ok({ conversation: conversation(), messages: [message(), answer()] }) : undefined))
      renderRoute('/advocate/ai/conv-1', advocate())

      await screen.findByTestId('ai-message-assistant')
      fireEvent.click(screen.getByRole('button', { name: 'Copy answer' }))
      expect(writeText).toHaveBeenCalledWith(answer().content)
      expect(await screen.findByText('Answer copied')).toBeInTheDocument()
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original)
      else Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('shows a day pill before the messages of a day', async () => {
    const today = new Date(2026, 11, 9, 9, 0, 0).toISOString()
    aiApi(({ method, path }) =>
      method === 'GET' && path === '/ai/conversations/conv-1'
        ? ok({ conversation: conversation(), messages: [message({ created_at: today }), answer({ created_at: today })] })
        : undefined,
    )
    renderRoute('/advocate/ai/conv-1', advocate())

    const list = await screen.findByRole('list', { name: 'Messages' })
    await within(list).findByTestId('ai-message-assistant')
    const items = within(list).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Today')
    expect(items[1]).toHaveAttribute('data-testid', 'ai-message-user')
    expect(within(list).getAllByText('Today')).toHaveLength(1)
  })

  it('keeps Rename disabled until the title changes', async () => {
    aiApi(({ method, path }) => (method === 'GET' && path === '/ai/conversations/conv-1' ? ok({ conversation: conversation(), messages: [] }) : undefined))
    renderRoute('/advocate/ai/conv-1', advocate())

    await userEvent.click(await screen.findByRole('button', { name: 'Conversation options' }))
    const options = screen.getByRole('dialog', { name: 'Conversation options' })
    expect(within(options).getByLabelText('Conversation title')).toHaveValue('Limitation for money recovery')
    expect(within(options).getByRole('button', { name: 'Rename' })).toBeDisabled()
    await userEvent.type(within(options).getByLabelText('Conversation title'), '!')
    expect(within(options).getByRole('button', { name: 'Rename' })).toBeEnabled()
  })
})

describe('Legal AI on phones and tablets', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
  })

  it('opens straight into a new chat, with the history one tap away', async () => {
    aiApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations') return ok(paged([conversation()]))
      if (method === 'GET' && path === '/ai/conversations/conv-1') return ok({ conversation: conversation(), messages: [message(), answer()] })
    })
    const { router } = renderRoute('/advocate/ai', advocate())

    expect(await screen.findByTestId('ai-conversation')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Your question' })).toBeInTheDocument()
    expect(screen.queryByTestId('ai-conversations')).toBeNull()

    await userEvent.click(screen.getByRole('link', { name: 'Chat history' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/history'))
    expect(await screen.findByTestId('ai-conversations')).toBeInTheDocument()
    expect(screen.queryByTestId('ai-conversation')).toBeNull()
    expect(screen.getByRole('link', { name: 'New chat' })).toHaveAttribute('href', '/advocate/ai')

    await userEvent.click(await screen.findByRole('link', { name: /Limitation for money recovery/ }))
    expect(await screen.findByTestId('ai-message-assistant')).toBeInTheDocument()
    expect(screen.queryByTestId('ai-conversations')).toBeNull()

    await userEvent.click(screen.getByRole('link', { name: 'Chat history' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/ai/history'))
    expect(await screen.findByTestId('ai-conversations')).toBeInTheDocument()
  })
})
