import type { ConversationEvent, Message, MessagesState, Reaction, TypingState } from './types'

/**
 * Pure helpers that merge server pages and real-time events into the cached
 * messages of a conversation. The database is the source of truth: events only
 * patch what is cached, and a reconnect fetches `messages?after=` and merges it.
 */

const time = (message: Message) => (message.created_at ? Date.parse(message.created_at) : Number.MAX_SAFE_INTEGER)

/**
 * One message replacing the cached copy with the same uuid. Broadcasts carry no
 * `status` or `client_message_id` (they are the same for every reader), so the
 * cached values are kept; my own messages without a status count as sent.
 */
function combine(existing: Message | undefined, incoming: Message, me: string | null): Message {
  const mine = me !== null && incoming.sender?.uuid === me && incoming.type !== 'system'
  return {
    ...incoming,
    client_message_id: incoming.client_message_id ?? existing?.client_message_id ?? null,
    status: incoming.status ?? existing?.status ?? (mine ? 'sent' : null),
  }
}

/** Inserts or replaces messages by uuid, keeping the list oldest first. */
export function mergeMessages(items: Message[], incoming: Message[], me: string | null = null): Message[] {
  if (incoming.length === 0) return items
  const byUuid = new Map(items.map((message, index) => [message.uuid, index]))
  const next = [...items]
  const added: Message[] = []
  for (const message of incoming) {
    const index = byUuid.get(message.uuid)
    if (index !== undefined) next[index] = combine(next[index], message, me)
    else {
      byUuid.set(message.uuid, -1)
      added.push(combine(undefined, message, me))
    }
  }
  if (added.length === 0) return next
  // Stable sort: equal times keep the server's order.
  return [...next, ...added].map((message, index) => ({ message, index }))
    .sort((a, b) => time(a.message) - time(b.message) || a.index - b.index)
    .map(({ message }) => message)
}

export function emptyMessages(): MessagesState {
  return { items: [], has_more: false }
}

/** Older messages loaded with `before=`: placed in front, `has_more` from that page. */
export function prependPage(state: MessagesState, page: { items: Message[]; has_more: boolean }, me: string | null): MessagesState {
  return { items: mergeMessages(state.items, page.items, me), has_more: page.has_more }
}

/** Newer messages fetched with `after=` (catch-up): `has_more` of the older side is kept. */
export function appendPage(state: MessagesState, page: { items: Message[] }, me: string | null): MessagesState {
  return { ...state, items: mergeMessages(state.items, page.items, me) }
}

function patch(state: MessagesState, uuid: string, change: (message: Message) => Message): MessagesState {
  const index = state.items.findIndex((message) => message.uuid === uuid)
  if (index === -1) return state
  const items = [...state.items]
  items[index] = change(items[index])
  return { ...state, items }
}

/**
 * Ticks after a `read` / `delivered` event. Only applied when the reader is the
 * one other member (direct and two-person case threads): with more members the
 * ticks follow the slowest reader, which the server computes on the next fetch.
 */
function receipt(state: MessagesState, kind: 'read' | 'delivered', upTo: string | null): MessagesState {
  const limit = upTo === null ? -1 : state.items.findIndex((message) => message.uuid === upTo)
  // An unknown uuid is newer than what is cached: everything cached is covered.
  const last = limit === -1 ? state.items.length - 1 : limit
  let changed = false
  const items = state.items.map((message, index) => {
    if (index > last || message.status === null || message.status === 'read') return message
    if (kind === 'delivered' && message.status === 'delivered') return message
    changed = true
    return { ...message, status: kind }
  })
  return changed ? { ...state, items } : state
}

export interface EventContext {
  /** The signed-in person's uuid. */
  me: string | null
  /** How many other people are in the conversation (receipts apply only when it is one). */
  others: number
}

/** Applies one conversation event (typing is kept separately, see `applyTyping`). */
export function applyConversationEvent(state: MessagesState, event: ConversationEvent, context: EventContext): MessagesState {
  switch (event.type) {
    case 'message.sent':
    case 'message.updated':
      // An edit of a message that is not loaded (older page) is ignored; a new one is added.
      if (event.type === 'message.updated' && !state.items.some((message) => message.uuid === event.message.uuid)) return state
      return { ...state, items: mergeMessages(state.items, [event.message], context.me) }
    case 'message.deleted':
      return patch(state, event.message, (message) => ({ ...message, deleted: true, body: null, attachments: [], reactions: [], pinned: false }))
    case 'reaction.changed':
      return patch(state, event.message, (message) => ({ ...message, reactions: event.reactions as Reaction[] }))
    case 'read':
    case 'delivered':
      if (event.user === context.me || context.others !== 1) return state
      return receipt(state, event.type, event.message)
    default:
      return state
  }
}

/** How long a typing event counts (the sender repeats it while typing). */
export const TYPING_MS = 6000

export function applyTyping(state: TypingState, event: { user: string; name: string }, me: string | null, now = Date.now()): TypingState {
  if (event.user === me) return state
  return { ...state, [event.user]: { name: event.name, at: now } }
}

/** A message from someone ends their typing indicator. */
export function clearTyping(state: TypingState, user: string | undefined): TypingState {
  if (!user || !(user in state)) return state
  const next = { ...state }
  delete next[user]
  return next
}

export function activeTypers(state: TypingState | undefined, now = Date.now()): string[] {
  if (!state) return []
  return Object.values(state)
    .filter((entry) => now - entry.at < TYPING_MS)
    .map((entry) => entry.name)
}
