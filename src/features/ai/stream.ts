import { apiStream, type SseEvent } from '@/lib/api/client'
import type { AiConversation, AiConversationDetail, AiMessage, AiSource } from './types'

/** The answer while it streams in (Phase 10, docs/LEGAL_AI.md "Streaming"). */
export interface LiveAnswer {
  /** From the `start` event: the stored conversation and question. */
  conversation: AiConversation | null
  userMessage: AiMessage | null
  /** From the `sources` event: what the model was given. */
  sources: AiSource[]
  /** The `delta` texts so far. */
  text: string
}

export const EMPTY_LIVE_ANSWER: LiveAnswer = { conversation: null, userMessage: null, sources: [], text: '' }

/**
 * The user stopped reading the answer (stop button). The server keeps going
 * and stores the answer, so the conversation is fetched again afterwards.
 */
export class AiTurnStopped extends Error {
  readonly conversationUuid: string | null

  constructor(conversationUuid: string | null) {
    super('stopped')
    this.name = 'AiTurnStopped'
    this.conversationUuid = conversationUuid
  }
}

/** The stream ended with an `error` event, or without its `done` event. */
export class AiTurnFailed extends Error {
  readonly errorCode: string
  readonly conversationUuid: string | null

  constructor(errorCode: string, conversationUuid: string | null) {
    super(errorCode)
    this.name = 'AiTurnFailed'
    this.errorCode = errorCode
    this.conversationUuid = conversationUuid
  }
}

/** A turn that was accepted (the question is stored) but stopped or failed while streaming. */
export function isStreamedTurnError(error: unknown): error is AiTurnStopped | AiTurnFailed {
  return error instanceof AiTurnStopped || error instanceof AiTurnFailed
}

/** Conversation uuid of a stopped / failed turn (known once the `start` event arrived). */
export function turnConversation(error: unknown): string | null {
  return isStreamedTurnError(error) ? error.conversationUuid : null
}

interface TurnCallbacks {
  onUpdate: (patch: (current: LiveAnswer) => LiveAnswer) => void
}

const record = (data: unknown): Record<string, unknown> => (data && typeof data === 'object' ? (data as Record<string, unknown>) : {})

/**
 * Posts one turn with `Accept: text/event-stream` and follows the events:
 * `start` → `sources` → `delta`… → `done`. Returns the stored conversation
 * with the two new messages (also when the server answered plain JSON).
 */
export async function runAiTurn(path: string, body: object, signal: AbortSignal, { onUpdate }: TurnCallbacks): Promise<AiConversationDetail> {
  let conversationUuid: string | null = null
  try {
    const result = await apiStream<AiConversationDetail>(path, { method: 'POST', body, signal })
    if (result.type === 'json') return result.data

    let user: AiMessage | null = null
    let failure: string | null = null
    for await (const { event, data } of result.events as AsyncIterable<SseEvent>) {
      const payload = record(data)
      if (event === 'start') {
        const conversation = payload.conversation as AiConversation
        user = payload.user_message as AiMessage
        conversationUuid = conversation?.uuid ?? null
        onUpdate((current) => ({ ...current, conversation, userMessage: user }))
      } else if (event === 'sources') {
        const sources = Array.isArray(payload.sources) ? (payload.sources as AiSource[]) : []
        onUpdate((current) => ({ ...current, sources }))
      } else if (event === 'delta') {
        const text = typeof payload.text === 'string' ? payload.text : ''
        if (text) onUpdate((current) => ({ ...current, text: current.text + text }))
      } else if (event === 'done') {
        const conversation = payload.conversation as AiConversation
        const message = payload.message as AiMessage
        return { conversation, messages: user ? [user, message] : [message] }
      } else if (event === 'error') {
        failure = typeof payload.error_code === 'string' ? payload.error_code : 'provider_error'
      }
    }
    throw new AiTurnFailed(failure ?? 'provider_error', conversationUuid)
  } catch (error) {
    if (signal.aborted) throw new AiTurnStopped(conversationUuid)
    throw error
  }
}
