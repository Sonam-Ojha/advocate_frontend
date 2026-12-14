import { describe, expect, it, vi } from 'vitest'
import { applyConversationEvent, mergeMessages } from '@/features/chat/cache'
import { Outbox } from '@/features/chat/outbox'
import type { Message, MessagesState, OutgoingMessage } from '@/features/chat/types'
import { ApiError } from '@/lib/api/client'

const ME = 'me-uuid'
const OTHER = 'other-uuid'

function message(overrides: Partial<Message> = {}): Message {
  return {
    uuid: 'm-1',
    client_message_id: null,
    type: 'text',
    body: 'Hello',
    deleted: false,
    edited: false,
    forwarded: false,
    announcement: false,
    pinned: false,
    system: null,
    sender: { uuid: ME, name: 'Asha Verma', initials: 'AV', role: 'advocate', presence: null },
    reply_to: null,
    attachments: [],
    reactions: [],
    status: 'sent',
    created_at: '2026-12-11T10:00:00+00:00',
    edited_at: null,
    ...overrides,
  }
}

const fromOther = (overrides: Partial<Message> = {}) =>
  message({ sender: { uuid: OTHER, name: 'Ravi Kumar', initials: 'RK', role: 'client', presence: null }, status: null, ...overrides })

describe('chat cache: merging real-time events', () => {
  it('adds new messages in time order and keeps one copy of each', () => {
    const first = message({ uuid: 'm-1', created_at: '2026-12-11T10:00:00+00:00' })
    const second = fromOther({ uuid: 'm-2', created_at: '2026-12-11T10:01:00+00:00' })
    const merged = mergeMessages([second], [first, second], ME)
    expect(merged.map((item) => item.uuid)).toEqual(['m-1', 'm-2'])
  })

  it('keeps my own status and client id when the broadcast copy has none', () => {
    const cached = message({ uuid: 'm-1', client_message_id: 'c-1', status: 'delivered' })
    const broadcast = message({ uuid: 'm-1', client_message_id: null, status: null, body: 'Hello (edited)', edited: true })
    const [merged] = mergeMessages([cached], [broadcast], ME)
    expect(merged.body).toBe('Hello (edited)')
    expect(merged.client_message_id).toBe('c-1')
    expect(merged.status).toBe('delivered')
  })

  it('blanks a deleted message and drops its files and reactions', () => {
    const state: MessagesState = {
      items: [fromOther({ uuid: 'm-1', reactions: [{ emoji: '👍', count: 1, users: [ME] }], attachments: [] })],
      has_more: false,
    }
    const next = applyConversationEvent(state, { type: 'message.deleted', message: 'm-1' }, { me: ME, others: 1 })
    expect(next.items[0]).toMatchObject({ deleted: true, body: null, reactions: [] })
  })

  it('updates reactions and ignores edits of messages not loaded', () => {
    const state: MessagesState = { items: [fromOther({ uuid: 'm-1' })], has_more: false }
    const reacted = applyConversationEvent(state, { type: 'reaction.changed', message: 'm-1', reactions: [{ emoji: '❤️', count: 2, users: [ME, OTHER] }] }, { me: ME, others: 1 })
    expect(reacted.items[0].reactions).toEqual([{ emoji: '❤️', count: 2, users: [ME, OTHER] }])
    const ignored = applyConversationEvent(state, { type: 'message.updated', message: fromOther({ uuid: 'unknown' }) }, { me: ME, others: 1 })
    expect(ignored.items.map((item) => item.uuid)).toEqual(['m-1'])
  })

  it('marks my messages read up to the one the other person read (direct chats only)', () => {
    const state: MessagesState = {
      items: [
        message({ uuid: 'm-1', status: 'sent', created_at: '2026-12-11T10:00:00+00:00' }),
        message({ uuid: 'm-2', status: 'sent', created_at: '2026-12-11T10:01:00+00:00' }),
        message({ uuid: 'm-3', status: 'sent', created_at: '2026-12-11T10:02:00+00:00' }),
      ],
      has_more: false,
    }
    const read = applyConversationEvent(state, { type: 'read', user: OTHER, message: 'm-2' }, { me: ME, others: 1 })
    expect(read.items.map((item) => item.status)).toEqual(['read', 'read', 'sent'])
    // In a group one member's receipt says nothing about the others.
    const group = applyConversationEvent(state, { type: 'read', user: OTHER, message: 'm-2' }, { me: ME, others: 3 })
    expect(group.items.map((item) => item.status)).toEqual(['sent', 'sent', 'sent'])
    // My own read event on another device changes nothing.
    const mine = applyConversationEvent(state, { type: 'read', user: ME, message: 'm-3' }, { me: ME, others: 1 })
    expect(mine.items.map((item) => item.status)).toEqual(['sent', 'sent', 'sent'])
  })
})

describe('chat outbox: offline queue and retry', () => {
  const sent = (outgoing: OutgoingMessage) => message({ uuid: 'server-1', client_message_id: outgoing.client_message_id, body: outgoing.body })

  it('resends a failed message with the same client_message_id', async () => {
    const send = vi
      .fn<(outgoing: OutgoingMessage) => Promise<Message>>()
      .mockRejectedValueOnce(new ApiError('The server could not save the message.', 500, 'server_error'))
      .mockImplementation((outgoing) => Promise.resolve(sent(outgoing)))
    const onSent = vi.fn()
    const outbox = new Outbox(send, onSent)

    const id = outbox.enqueue({ conversation: 'c-1', body: 'Hearing moved to Monday' })
    await vi.waitFor(() => expect(outbox.forConversation('c-1')[0]?.status).toBe('failed'))
    expect(outbox.forConversation('c-1')[0].error).toBe('The server could not save the message.')

    outbox.retry(id)
    await vi.waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[0][0].client_message_id).toBe(id)
    expect(send.mock.calls[1][0].client_message_id).toBe(id)
    expect(outbox.forConversation('c-1')).toEqual([])
  })

  it('queues a message on a network failure and sends it, once, when flushed', async () => {
    const send = vi
      .fn<(outgoing: OutgoingMessage) => Promise<Message>>()
      .mockRejectedValueOnce(new ApiError('Network error', 0, 'network_error'))
      .mockImplementation((outgoing) => Promise.resolve(sent(outgoing)))
    const outbox = new Outbox(send)

    const id = outbox.enqueue({ conversation: 'c-1', body: 'Please bring the agreement' })
    await vi.waitFor(() => expect(outbox.forConversation('c-1')[0]?.status).toBe('queued'))

    outbox.flush()
    outbox.flush()
    await vi.waitFor(() => expect(outbox.forConversation('c-1')).toEqual([]))
    expect(send).toHaveBeenCalledTimes(2)
    expect(new Set(send.mock.calls.map(([outgoing]) => outgoing.client_message_id))).toEqual(new Set([id]))
  })

  it('gives every new message its own id', () => {
    const outbox = new Outbox(() => new Promise<Message>(() => undefined))
    const a = outbox.enqueue({ conversation: 'c-1', body: 'one' })
    const b = outbox.enqueue({ conversation: 'c-1', body: 'two' })
    expect(a).not.toBe(b)
    expect(outbox.forConversation('c-1').map((item) => item.status)).toEqual(['sending', 'sending'])
  })
})
