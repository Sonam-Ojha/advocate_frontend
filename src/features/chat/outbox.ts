import { ApiError } from '@/lib/api/client'
import type { Message, OutgoingMessage, ReplyQuote } from './types'

/**
 * Messages on their way to the server (Phase 14, D9). Each message gets one
 * `client_message_id` when it is written and keeps it on every retry, so the
 * server stores it once however often it is sent. The queue lives only in
 * memory (never in storage, to keep confidential text off the disk): closing
 * the page drops unsent messages, which the composer says.
 *
 * A send that fails for lack of a connection waits ("queued") and goes out when
 * the browser is back online; a send the server refuses is "failed" and shows
 * Retry (same id).
 */

export interface OutgoingInput {
  conversation: string
  body: string
  files?: File[]
  reply_to?: ReplyQuote | null
  voice?: boolean
  duration?: number | null
  announcement?: boolean
}

export type SendFunction = (message: OutgoingMessage) => Promise<Message>

type Listener = () => void

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // RFC 4122 v4 from getRandomValues (older browsers).
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** A network failure (no answer at all): worth retrying by itself later. */
const isNetworkError = (error: unknown) => error instanceof ApiError && error.status === 0

export class Outbox {
  private items: OutgoingMessage[] = []
  private listeners = new Set<Listener>()
  private snapshots = new Map<string, OutgoingMessage[]>()

  private readonly send: SendFunction
  private readonly onSent: (message: Message, outgoing: OutgoingMessage) => void

  constructor(send: SendFunction, onSent: (message: Message, outgoing: OutgoingMessage) => void = () => undefined) {
    this.send = send
    this.onSent = onSent
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** The pending messages of one conversation (stable reference until it changes). */
  forConversation = (conversation: string): OutgoingMessage[] => {
    const cached = this.snapshots.get(conversation)
    if (cached) return cached
    const list = this.items.filter((item) => item.conversation === conversation)
    this.snapshots.set(conversation, list)
    return list
  }

  all(): OutgoingMessage[] {
    return this.items
  }

  /** Adds a message and sends it now (or queues it while offline). Returns its client id. */
  enqueue(input: OutgoingInput): string {
    const message: OutgoingMessage = {
      client_message_id: newId(),
      conversation: input.conversation,
      body: input.body,
      files: input.files ?? [],
      reply_to: input.reply_to ?? null,
      voice: input.voice ?? false,
      duration: input.duration ?? null,
      announcement: input.announcement ?? false,
      status: isOffline() ? 'queued' : 'sending',
      error: null,
      created_at: new Date().toISOString(),
    }
    this.items = [...this.items, message]
    this.changed()
    if (message.status === 'sending') void this.attempt(message.client_message_id)
    return message.client_message_id
  }

  /** Sends a failed or queued message again with the same client id. */
  retry(clientMessageId: string): void {
    const item = this.items.find((entry) => entry.client_message_id === clientMessageId)
    if (!item || item.status === 'sending') return
    void this.attempt(clientMessageId)
  }

  /** Gives up on an unsent message. */
  discard(clientMessageId: string): void {
    this.items = this.items.filter((entry) => entry.client_message_id !== clientMessageId)
    this.changed()
  }

  /** Back online / reconnected: sends everything that waited for a connection. */
  flush(): void {
    for (const item of this.items) if (item.status === 'queued') void this.attempt(item.client_message_id)
  }

  private update(clientMessageId: string, change: Partial<OutgoingMessage>) {
    this.items = this.items.map((entry) => (entry.client_message_id === clientMessageId ? { ...entry, ...change } : entry))
    this.changed()
  }

  private async attempt(clientMessageId: string): Promise<void> {
    this.update(clientMessageId, { status: 'sending', error: null })
    const item = this.items.find((entry) => entry.client_message_id === clientMessageId)
    if (!item) return
    try {
      const stored = await this.send(item)
      this.items = this.items.filter((entry) => entry.client_message_id !== clientMessageId)
      this.changed()
      this.onSent(stored, item)
    } catch (error) {
      if (!this.items.some((entry) => entry.client_message_id === clientMessageId)) return
      if (isNetworkError(error) || isOffline()) this.update(clientMessageId, { status: 'queued', error: null })
      else this.update(clientMessageId, { status: 'failed', error: error instanceof Error ? error.message : null })
    }
  }

  private changed() {
    this.snapshots.clear()
    this.listeners.forEach((listener) => listener())
  }
}

/** The multipart body of `POST chat/conversations/{c}/messages`. */
export function messageForm(message: OutgoingMessage): FormData {
  const form = new FormData()
  form.append('client_message_id', message.client_message_id)
  if (message.body.trim() !== '') form.append('body', message.body)
  if (message.reply_to) form.append('reply_to', message.reply_to.uuid)
  if (message.announcement) form.append('announcement', '1')
  if (message.voice) {
    form.append('voice', '1')
    if (message.duration !== null) form.append('duration', String(Math.round(message.duration)))
  }
  for (const file of message.files) form.append('files[]', file, file.name)
  return form
}
