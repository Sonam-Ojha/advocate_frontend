import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { clearOutbox } from '@/features/chat/queries'
import type { ChatSettings, Conversation, ConversationDetail, InboxPage, Message } from '@/features/chat/types'
import { calls, mockApi, ok, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

afterEach(() => clearOutbox())

const ME = '00000000-0000-4000-8000-000000000001'
const ravi = { uuid: 'u-ravi', name: 'Ravi Kumar', initials: 'RK', role: 'client' as const, presence: { online: true, last_seen_at: null } }

function conversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    uuid: 'c-1',
    type: 'direct',
    title: 'Ravi Kumar',
    initials: 'RK',
    other: ravi,
    case: null,
    group: null,
    unread_count: 0,
    muted: false,
    muted_until: null,
    archived: false,
    pinned: false,
    last_message: {
      uuid: 'm-1',
      type: 'text',
      text: 'Is the hearing still on Monday?',
      deleted: false,
      mine: false,
      sender_name: 'Ravi Kumar',
      attachment_kind: null,
      system: null,
      created_at: '2026-12-11T09:00:00+00:00',
    },
    last_message_at: '2026-12-11T09:00:00+00:00',
    closed: false,
    created_at: '2026-12-01T09:00:00+00:00',
    ...overrides,
  }
}

function message(overrides: Partial<Message> = {}): Message {
  return {
    uuid: 'm-1',
    client_message_id: null,
    type: 'text',
    body: 'Is the hearing still on Monday?',
    deleted: false,
    edited: false,
    forwarded: false,
    announcement: false,
    pinned: false,
    system: null,
    sender: ravi,
    reply_to: null,
    attachments: [],
    reactions: [],
    status: null,
    created_at: '2026-12-11T09:00:00+00:00',
    edited_at: null,
    ...overrides,
  }
}

const settings: ChatSettings = {
  last_seen_visibility: 'everyone',
  read_receipts: true,
  reactions: ['👍', '❤️'],
  limits: { max_files: 5, max_upload_mb: 20, max_length: 4000, edit_minutes: 60, voice_max_seconds: 300, types: ['pdf', 'jpg', 'png'] },
}

const inbox = (items: Conversation[], unread = { conversations: 1, messages: 3 }): InboxPage => ({
  items,
  pagination: { page: 1, per_page: 30, total: items.length, last_page: 1 },
  unread,
})

function chatApi(extra?: ApiHandler): ApiHandler {
  return (request) => {
    const result = extra?.(request)
    if (result) return result
    const { method, path } = request
    if (path === '/chat/unread') return ok({ conversations: 1, messages: 3 })
    if (path === '/chat/settings') return ok(settings)
    if (path === '/chat/group-invitations') return ok({ items: [] })
    if (path === '/account/notifications') return { body: { success: true, data: [], meta: { unread_count: 0 } } }
    if (method === 'GET' && path === '/chat/conversations') return ok(inbox([conversation({ unread_count: 3 })]))
    return undefined
  }
}

describe('chat: inbox', () => {
  it('lists conversations with their last message and unread count, and badges the nav', async () => {
    mockApi(chatApi())
    renderRoute('/advocate/chat', advocateUser())

    const row = await screen.findByTestId('conversation-row')
    expect(within(row).getByText('Ravi Kumar')).toBeInTheDocument()
    expect(within(row).getByTestId('last-message')).toHaveTextContent('Is the hearing still on Monday?')
    expect(within(row).getByTestId('unread-badge')).toHaveTextContent('3')
    // The Messages nav item carries the unread total from GET /chat/unread.
    await waitFor(() => expect(screen.getAllByTestId('nav-badge').length).toBeGreaterThan(0))
    expect(screen.getAllByTestId('nav-badge')[0]).toHaveTextContent('3')
    expect(screen.getAllByRole('button', { name: 'New chat' }).length).toBeGreaterThan(0)
  })

  it('filters the inbox through the API', async () => {
    const fetchMock = mockApi(chatApi())
    renderRoute('/advocate/chat', advocateUser())
    await screen.findByTestId('conversation-row')
    await userEvent.click(screen.getByRole('button', { name: 'Unread' }))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/chat/conversations').some(({ url }) => url.searchParams.get('filter') === 'unread')).toBe(true))
  })

})

describe('chat: a conversation', () => {
  const detail = (): ConversationDetail => ({
    ...conversation(),
    members: [
      { uuid: ME, name: 'Asha Verma', initials: 'AV', role: 'advocate', presence: null, member_role: 'member' },
      { ...ravi, member_role: 'member' },
    ],
    pinned_messages: [],
    can: { send: true, manage: false, pin: true },
    blocked: false,
  })

  it('sends a message with a client_message_id and shows the saved copy', async () => {
    let sentBody: FormData | null = null
    const fetchMock = mockApi(
      chatApi((request) => {
        const { method, path } = request
        if (method === 'GET' && path === '/chat/conversations/c-1') return ok(detail())
        if (method === 'GET' && path === '/chat/conversations/c-1/messages') return ok({ items: [message()], has_more: false, receipts: null })
        if (method === 'POST' && path === '/chat/conversations/c-1/read') return ok({ unread_count: 0, unread: { conversations: 0, messages: 0 } })
        if (method === 'POST' && path === '/chat/conversations/c-1/messages') {
          return ok(
            message({
              uuid: 'm-2',
              client_message_id: String(sentBody?.get('client_message_id')),
              body: 'Yes, at 10:30.',
              sender: { uuid: ME, name: 'Asha Verma', initials: 'AV', role: 'advocate', presence: null },
              status: 'sent',
              created_at: '2026-12-11T09:05:00+00:00',
            }),
            201,
          )
        }
        return undefined
      }),
    )
    // Capture the multipart body before the handler answers.
    const original = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, init) => {
      if (init?.body instanceof FormData) sentBody = init.body
      return original(input, init)
    })

    renderRoute('/advocate/chat/c-1', advocateUser({ uuid: ME }))
    expect(await screen.findByText('Is the hearing still on Monday?', { selector: '[data-testid="message"] *' })).toBeInTheDocument()

    const box = screen.getByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'Yes, at 10:30.{Enter}')

    await waitFor(() => expect(calls(fetchMock, 'POST', '/chat/conversations/c-1/messages')).toHaveLength(1))
    expect(sentBody!.get('body')).toBe('Yes, at 10:30.')
    expect(String(sentBody!.get('client_message_id'))).toMatch(/^[0-9a-f-]{36}$/)
    const list = screen.getByTestId('message-list')
    await waitFor(() => expect(within(list).getAllByTestId('message').map((item) => item.getAttribute('data-mine') === 'true')).toEqual([false, true]))
    expect(within(list).getByText('Yes, at 10:30.')).toBeInTheDocument()
    expect(box).toHaveValue('')
  })

  it('keeps a message that could not be sent and offers Retry', async () => {
    const fetchMock = mockApi(
      chatApi(({ method, path }) => {
        if (method === 'GET' && path === '/chat/conversations/c-1') return ok(detail())
        if (method === 'GET' && path === '/chat/conversations/c-1/messages') return ok({ items: [message()], has_more: false, receipts: null })
        if (method === 'POST' && path === '/chat/conversations/c-1/read') return ok({ unread_count: 0, unread: { conversations: 0, messages: 0 } })
        if (method === 'POST' && path === '/chat/conversations/c-1/messages') return { status: 422, body: { success: false, message: 'You cannot send messages here.', code: 'chat_not_allowed' } }
        return undefined
      }),
    )
    renderRoute('/advocate/chat/c-1', advocateUser({ uuid: ME }))
    const box = await screen.findByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'Hello{Enter}')

    const outgoing = await screen.findByTestId('outgoing-message')
    await waitFor(() => expect(outgoing).toHaveAttribute('data-status', 'failed'))
    await userEvent.click(within(outgoing).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/chat/conversations/c-1/messages')).toHaveLength(2))
    const ids = calls(fetchMock, 'POST', '/chat/conversations/c-1/messages').map(({ init }) => (init?.body as FormData).get('client_message_id'))
    expect(ids[0]).toBe(ids[1])
  })
})
