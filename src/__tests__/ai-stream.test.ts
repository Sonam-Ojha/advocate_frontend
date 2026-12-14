import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiTurnFailed, AiTurnStopped, EMPTY_LIVE_ANSWER, runAiTurn, type LiveAnswer } from '@/features/ai/stream'
import { apiStream, ApiError, createSseParser, readSse, type SseEvent } from '@/lib/api/client'
import { PRACTICE_STORAGE_KEY } from '@/lib/api/practice'

afterEach(() => {
  localStorage.clear()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

/** A text/event-stream body sent in the given chunks. */
function sseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

const sseResponse = (chunks: string[]) =>
  new Response(sseStream(chunks), { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=UTF-8' } })

async function collect(events: AsyncIterable<SseEvent>): Promise<SseEvent[]> {
  const out: SseEvent[] = []
  for await (const event of events) out.push(event)
  return out
}

describe('server-sent events parser', () => {
  it('parses named events with JSON data across arbitrary chunk boundaries', () => {
    const parser = createSseParser()
    const text = 'event: start\ndata: {"a":1}\n\nevent: delta\ndata: {"text":"Sec"}\n\nevent: delta\ndata: {"text":"tion 103"}\n\n'
    const events: SseEvent[] = []
    for (let i = 0; i < text.length; i += 7) events.push(...parser.push(text.slice(i, i + 7)))
    events.push(...parser.end())
    expect(events).toEqual([
      { event: 'start', data: { a: 1 } },
      { event: 'delta', data: { text: 'Sec' } },
      { event: 'delta', data: { text: 'tion 103' } },
    ])
  })

  it('handles CRLF, comments, multi-line and non-JSON data and a last block without a blank line', () => {
    const parser = createSseParser()
    const events = [
      ...parser.push(': keep-alive\r\nevent: note\r\ndata: line one\r'),
      ...parser.push('\ndata: line two\r\n\r\ndata: {"unnamed":true}\n\nevent: done\ndata: {"ok":true}'),
      ...parser.end(),
    ]
    expect(events).toEqual([
      { event: 'note', data: 'line one\nline two' },
      { event: 'message', data: { unnamed: true } },
      { event: 'done', data: { ok: true } },
    ])
  })

  it('reads a response body stream with multi-byte text split between chunks', async () => {
    const bytes = new TextEncoder().encode('event: delta\ndata: {"text":"धारा 103"}\n\n')
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 30))
        controller.enqueue(bytes.slice(30))
        controller.close()
      },
    })
    expect(await collect(readSse(body))).toEqual([{ event: 'delta', data: { text: 'धारा 103' } }])
  })
})

describe('apiStream', () => {
  it('asks for an event stream with the session, CSRF token and selected practice', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-1')
    document.cookie = 'XSRF-TOKEN=token-1; path=/'
    const fetchMock = vi.fn(() => Promise.resolve(sseResponse(['event: done\ndata: {"x":1}\n\n'])))
    vi.stubGlobal('fetch', fetchMock)

    const result = await apiStream('/ai/conversations', { method: 'POST', body: { content: 'Hi' } })
    expect(result.type).toBe('stream')
    if (result.type === 'stream') expect(await collect(result.events)).toEqual([{ event: 'done', data: { x: 1 } }])

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const headers = new Headers(init.headers)
    expect(headers.get('Accept')).toBe('text/event-stream')
    expect(headers.get('X-Practice')).toBe('ch-1')
    expect(headers.get('X-XSRF-TOKEN')).toBe('token-1')
    expect(init.credentials).toBe('include')
    expect(init.body).toBe(JSON.stringify({ content: 'Hi' }))
  })

  it('throws refusals before the stream as ApiError with their meta, and retries once after a CSRF mismatch', async () => {
    document.cookie = 'XSRF-TOKEN=old; path=/'
    let posts = 0
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        if (String(input).endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
        posts++
        if (posts === 1) return Promise.resolve(Response.json({ success: false, code: 'csrf_mismatch', message: 'Expired.' }, { status: 419 }))
        return Promise.resolve(
          Response.json(
            { success: false, code: 'ai_limit_reached', message: 'Limit.', meta: { limit: 'daily_requests', resets_at: '2026-12-09T18:30:00+00:00' } },
            { status: 429 },
          ),
        )
      }),
    )

    const error = await apiStream('/ai/conversations', { method: 'POST', body: {} }).catch((e: unknown) => e)
    expect(posts).toBe(2)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 429, code: 'ai_limit_reached', meta: { limit: 'daily_requests' } })
  })

  it('falls back to the JSON envelope when the server does not stream', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json({ success: true, data: { answer: 42 } }, { status: 201 }))))
    expect(await apiStream('/ai/conversations', { method: 'POST', body: {} })).toEqual({ type: 'json', data: { answer: 42 } })
  })
})

describe('runAiTurn', () => {
  const conversation = { uuid: 'conv-1', title: 'T', language: 'en', message_count: 2, last_message_at: null, created_at: null }

  it('reports start, sources and deltas, and returns the stored messages from done', async () => {
    const events = [
      `event: start\ndata: ${JSON.stringify({ conversation, user_message: { uuid: 'u-1', role: 'user', content: 'Q' } })}\n\n`,
      `event: sources\ndata: ${JSON.stringify({ sources: [{ type: 'library', uuid: 'lib-1', title: 'BNS', label: 'Section 103', excerpt: '…' }] })}\n\n`,
      'event: delta\ndata: {"text":"Murder is "}\n\n',
      'event: delta\ndata: {"text":"punishable."}\n\n',
      `event: done\ndata: ${JSON.stringify({ conversation, message: { uuid: 'a-1', role: 'assistant', content: 'Murder is punishable.' } })}\n\n`,
    ]
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(sseResponse(events))))
    let live: LiveAnswer = EMPTY_LIVE_ANSWER
    const texts: string[] = []
    const turn = await runAiTurn('/ai/conversations', { content: 'Q' }, new AbortController().signal, {
      onUpdate: (patch) => {
        live = patch(live)
        texts.push(live.text)
      },
    })
    expect(turn.messages.map((m) => m.uuid)).toEqual(['u-1', 'a-1'])
    expect(live.sources).toHaveLength(1)
    expect(texts).toContain('Murder is ')
    expect(live.text).toBe('Murder is punishable.')
  })

  it('fails with the error code when the stream ends without done', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(sseResponse([`event: start\ndata: ${JSON.stringify({ conversation, user_message: {} })}\n\n`, 'event: error\ndata: {"error_code":"provider_error"}\n\n']))))
    const error = await runAiTurn('/x', {}, new AbortController().signal, { onUpdate: () => undefined }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AiTurnFailed)
    expect(error).toMatchObject({ errorCode: 'provider_error', conversationUuid: 'conv-1' })
  })

  it('stops reading when aborted and names the stored conversation', async () => {
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`event: start\ndata: ${JSON.stringify({ conversation, user_message: {} })}\n\nevent: delta\ndata: {"text":"Partial"}\n\n`))
        // Never closes: only the abort ends it.
      },
    })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }))))
    const controller = new AbortController()
    const promise = runAiTurn('/x', {}, controller.signal, {
      onUpdate: (patch) => {
        if (patch(EMPTY_LIVE_ANSWER).text) controller.abort()
      },
    })
    const error = await promise.catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AiTurnStopped)
    expect((error as AiTurnStopped).conversationUuid).toBe('conv-1')
  })
})
