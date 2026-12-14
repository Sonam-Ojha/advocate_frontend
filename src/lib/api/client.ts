import { env } from '@/config/env'
import i18n from '@/lib/i18n'
import { isReauthRequired, requestReauth } from './adminReauth'
import { getSelectedPractice, reportPracticeUnavailable } from './practice'
import { getSocketId } from './socket'
import { isMaintenance, reportMaintenance } from './platform'
import { reportSessionRefusal, sessionRefusal } from './sessionEvents'
import { isSubscriptionRefusal, reportSubscriptionRefusal } from './subscription'
import type { ApiEnvelope, ApiSuccess } from './types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly errors?: Record<string, string[]>
  /** Extra details sent with the error (e.g. `retry_after`, `limit`, `resets_at`). */
  readonly meta?: Record<string, unknown>

  constructor(message: string, status: number, code: string, errors?: Record<string, string[]>, meta?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.errors = errors
    this.meta = meta
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  /** Override the API version for a single call (defaults to VITE_API_VERSION). */
  version?: string
}

/** Builds an absolute URL for a versioned API path, e.g. `apiUrl('/health')`. */
export function apiUrl(path: string, version: string = env.apiVersion): string {
  const clean = path.startsWith('/') ? path : `/${path}`
  return `${env.apiBaseUrl}/api/${version}${clean}`
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Asks Laravel Sanctum for the XSRF-TOKEN cookie (needed before the first
 * state-changing request of a browser session).
 */
export async function ensureCsrfCookie(force = false): Promise<void> {
  if (!force && readCookie('XSRF-TOKEN')) return
  try {
    await fetch(`${env.apiBaseUrl}/sanctum/csrf-cookie`, {
      credentials: 'include',
      headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    })
  } catch {
    // The real request below reports the network error.
  }
}

/**
 * Thin fetch wrapper for the LegalWorkspace API.
 *
 * - Sends cookies (`credentials: 'include'`) for Sanctum SPA (cookie session)
 *   authentication; state-changing requests first make sure the XSRF cookie
 *   exists and retry once after a CSRF mismatch (HTTP 419).
 * - Forwards the active UI language via `Accept-Language`.
 * - Forwards Laravel's XSRF-TOKEN cookie as `X-XSRF-TOKEN`.
 * - Sends the selected practice as `X-Practice` (Phase 08); a 403
 *   `practice_unavailable` for it forgets the selection.
 * - Unwraps the `{ success, data }` envelope and throws `ApiError` otherwise.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await apiEnvelope<T>(path, options)).data
}

/**
 * Like `apiRequest`, but returns the whole success envelope: the data plus
 * the server's (already localized) `message` and `meta`.
 */
export async function apiEnvelope<T>(path: string, options: RequestOptions = {}): Promise<ApiSuccess<T>> {
  try {
    return await envelopeOnce<T>(path, options)
  } catch (error) {
    // Phase 16: a sensitive admin action asks for the password again, then the request is sent once more.
    if (error instanceof ApiError && isReauthRequired(error.status, error.code) && (await requestReauth())) {
      return envelopeOnce<T>(path, options)
    }
    throw error
  }
}

async function envelopeOnce<T>(path: string, options: RequestOptions): Promise<ApiSuccess<T>> {
  const method = (options.method ?? 'GET').toUpperCase()
  if (!SAFE_METHODS.has(method)) {
    await ensureCsrfCookie()
    try {
      return await send<T>(path, options)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 419) throw error
      await ensureCsrfCookie(true)
    }
  }
  return send<T>(path, options)
}

async function send<T>(path: string, options: RequestOptions): Promise<ApiSuccess<T>> {
  const { response, practice } = await dispatch(path, options, 'application/json')
  return readEnvelope<T>(response, practice)
}

/**
 * Builds and sends one request: language, XSRF token, selected practice and
 * JSON / FormData body. Network failures become ApiError `network_error`;
 * an abort (AbortSignal) is rethrown as is.
 */
/**
 * Phase 18 (D1): the Super Admin console is English-only. While it is open its requests ask for English messages,
 * whatever language the person chose for the rest of the site (`AdminEnglishOnly` sets and clears this).
 */
let requestLocale: string | null = null

export function setRequestLocale(code: string | null): void {
  requestLocale = code
}

function currentLocale(): string {
  return requestLocale ?? i18n.resolvedLanguage ?? env.defaultLocale
}

async function dispatch(path: string, options: RequestOptions, accept: string): Promise<{ response: Response; practice: string | null }> {
  const { body, version, headers, ...init } = options
  const requestHeaders = new Headers(headers)
  requestHeaders.set('Accept', accept)
  requestHeaders.set('Accept-Language', currentLocale())
  requestHeaders.set('X-Requested-With', 'XMLHttpRequest')

  const xsrf = readCookie('XSRF-TOKEN')
  if (xsrf) requestHeaders.set('X-XSRF-TOKEN', xsrf)
  const practice = getSelectedPractice()
  if (practice) requestHeaders.set('X-Practice', practice)
  const socket = getSocketId()
  if (socket) requestHeaders.set('X-Socket-ID', socket)

  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json')
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(apiUrl(path, version), {
      credentials: 'include',
      ...init,
      headers: requestHeaders,
      body: payload,
    })
  } catch (cause) {
    if (isAbortError(cause)) throw cause
    throw new ApiError(cause instanceof Error ? cause.message : 'Network error', 0, 'network_error')
  }
  return { response, practice }
}

/** True for the error fetch / a stream read throws after `AbortController.abort()`. */
export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'
}

/** Unwraps the JSON envelope or throws ApiError (with `errors` and `meta`). */
async function readEnvelope<T>(response: Response, practice: string | null): Promise<ApiSuccess<T>> {
  const json = (await response.json().catch(() => null)) as ApiEnvelope<T> | null

  // The envelope is authoritative: e.g. /health answers 503 with
  // `success: true` and a "degraded" report that the UI should display.
  if (!json || json.success !== true) {
    const failure = json && json.success === false ? json : null
    const code = failure?.code ?? 'http_error'
    checkPracticeAvailable(response.status, code, practice)
    if (isSubscriptionRefusal(response.status, code)) reportSubscriptionRefusal(code)
    // Phase 19: a website session ended elsewhere, or a console waiting for the two-factor code.
    const refusal = sessionRefusal(response.status, code)
    if (refusal) reportSessionRefusal(refusal)
    if (isMaintenance(response.status, code)) {
      const endsAt = failure?.meta && typeof failure.meta.ends_at === 'string' ? failure.meta.ends_at : null
      reportMaintenance({ message: failure?.message ?? '', endsAt })
    }
    throw new ApiError(failure?.message ?? response.statusText ?? 'Request failed', response.status, code, failure?.errors, failure?.meta)
  }

  return json
}

/** One server-sent event: its name (`message` when unnamed) and its data (parsed JSON, or the raw text). */
export interface SseEvent {
  event: string
  data: unknown
}

/**
 * Incremental parser for `text/event-stream` (the WHATWG format): feed it
 * decoded text in any chunking, get back the complete events. Blocks end with
 * a blank line; `data:` lines are joined with "\n"; comments (`:`) and
 * `id:` / `retry:` lines are ignored.
 */
export function createSseParser() {
  let buffer = ''
  let event = ''
  let data: string[] = []

  const take = (line: string, out: SseEvent[]) => {
    if (line === '') {
      if (data.length > 0) {
        const text = data.join('\n')
        let parsed: unknown = text
        try {
          parsed = JSON.parse(text)
        } catch {
          // Not JSON: keep the text.
        }
        out.push({ event: event || 'message', data: parsed })
      }
      event = ''
      data = []
      return
    }
    if (line.startsWith(':')) return
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') event = value
    else if (field === 'data') data.push(value)
  }

  return {
    /** Adds text; returns the events completed by it. */
    push(text: string): SseEvent[] {
      buffer += text
      const out: SseEvent[] = []
      let index: number
      while ((index = buffer.search(/\r\n|\r|\n/)) !== -1) {
        // A lone "\r" at the end may be the first half of "\r\n": wait for more text.
        if (buffer[index] === '\r' && index === buffer.length - 1) break
        const line = buffer.slice(0, index)
        buffer = buffer.slice(index + (buffer.startsWith('\r\n', index) ? 2 : 1))
        take(line, out)
      }
      return out
    },
    /** End of the stream: a last block without its blank line still counts. */
    end(): SseEvent[] {
      const out: SseEvent[] = []
      if (buffer !== '') take(buffer.replace(/\r$/, ''), out)
      buffer = ''
      take('', out)
      return out
    },
  }
}

/**
 * Reads a response body as server-sent events, in order, until the stream
 * ends. Aborting `signal` stops reading (the pending read ends the stream).
 */
export async function* readSse(body: ReadableStream<Uint8Array>, signal?: AbortSignal | null): AsyncGenerator<SseEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const parser = createSseParser()
  const stop = () => void reader.cancel().catch(() => undefined)
  signal?.addEventListener('abort', stop)
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      yield* parser.push(decoder.decode(value, { stream: true }))
    }
    yield* parser.push(decoder.decode())
    yield* parser.end()
  } finally {
    signal?.removeEventListener('abort', stop)
    // Stops the download when the caller stops early (abort, error, break).
    reader.cancel().catch(() => undefined)
  }
}

/** What a streaming endpoint answered: a normal JSON envelope or a live event stream. */
export type ApiStreamResult<T> = { type: 'json'; data: T } | { type: 'stream'; events: AsyncGenerator<SseEvent> }

/**
 * Sends a request that may be answered with server-sent events (Legal AI
 * answers, Phase 10): `Accept: text/event-stream`, with the same cookies,
 * CSRF handling (fetch on demand, one retry on 419), language and
 * `X-Practice` header as `apiRequest`. Errors before the stream starts come
 * back as JSON and are thrown as ApiError (with `errors` and `meta`); a
 * server that answers JSON instead of a stream gives `{type: 'json'}`. Pass
 * `signal` to stop: the fetch or the reading rejects with an AbortError.
 */
export async function apiStream<T>(path: string, options: RequestOptions = {}): Promise<ApiStreamResult<T>> {
  const method = (options.method ?? 'GET').toUpperCase()
  if (!SAFE_METHODS.has(method)) {
    await ensureCsrfCookie()
    try {
      return await openStream<T>(path, options)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 419) throw error
      await ensureCsrfCookie(true)
    }
  }
  return openStream<T>(path, options)
}

async function openStream<T>(path: string, options: RequestOptions): Promise<ApiStreamResult<T>> {
  const { response, practice } = await dispatch(path, options, 'text/event-stream')
  const type = response.headers.get('Content-Type') ?? ''
  if (response.ok && response.body && type.includes('text/event-stream')) {
    return { type: 'stream', events: readSse(response.body, options.signal) }
  }
  return { type: 'json', data: (await readEnvelope<T>(response, practice)).data }
}

/**
 * A JSON endpoint that does not use the envelope (the broadcasting
 * authorisation, Phase 14), with the same cookies, CSRF handling, language and
 * headers as `apiRequest`. Errors are thrown as ApiError.
 */
export async function apiRaw<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  if (!SAFE_METHODS.has(method)) {
    await ensureCsrfCookie()
    try {
      return await sendRaw<T>(path, options)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 419) throw error
      await ensureCsrfCookie(true)
    }
  }
  return sendRaw<T>(path, options)
}

async function sendRaw<T>(path: string, options: RequestOptions): Promise<T> {
  const { response, practice } = await dispatch(path, options, 'application/json')
  if (!response.ok) return (await readEnvelope<T>(response, practice)).data
  return (await response.json()) as T
}

/** The server no longer lets this user work in the practice we sent: forget it. */
function checkPracticeAvailable(status: number, code: string, practice: string | null): void {
  if (status === 403 && code === 'practice_unavailable' && practice) reportPracticeUnavailable(practice)
}

/** A file streamed by the API (preview or download), with the name the server suggests. */
export interface ApiFile {
  blob: Blob
  filename: string | null
}

/** File name from a Content-Disposition header (RFC 5987 `filename*` first). */
export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null
  const extended = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header)
  if (extended) {
    try {
      return decodeURIComponent(extended[1].trim().replace(/^"|"$/g, ''))
    } catch {
      // fall through to the plain name
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/.exec(header)
  return plain ? plain[1].trim() : null
}

/**
 * Fetches a protected file (document preview / download) with the session
 * cookie. Errors come back in the JSON envelope and are thrown as ApiError.
 * Files are never opened from a public URL: the page turns the blob into a
 * short-lived object URL instead.
 */
export async function apiBlob(path: string): Promise<ApiFile> {
  try {
    return await blobOnce(path)
  } catch (error) {
    // Phase 16: admin exports need a recent password confirmation.
    if (error instanceof ApiError && isReauthRequired(error.status, error.code) && (await requestReauth())) return blobOnce(path)
    throw error
  }
}

async function blobOnce(path: string): Promise<ApiFile> {
  const headers = new Headers({
    Accept: '*/*',
    'Accept-Language': currentLocale(),
    'X-Requested-With': 'XMLHttpRequest',
  })
  const practice = getSelectedPractice()
  if (practice) headers.set('X-Practice', practice)
  let response: Response
  try {
    response = await fetch(apiUrl(path), { credentials: 'include', headers })
  } catch (cause) {
    throw new ApiError(cause instanceof Error ? cause.message : 'Network error', 0, 'network_error')
  }
  if (!response.ok) {
    const json = (await response.json().catch(() => null)) as ApiEnvelope<unknown> | null
    const failure = json && json.success === false ? json : null
    const code = failure?.code ?? 'http_error'
    checkPracticeAvailable(response.status, code, practice)
    throw new ApiError(failure?.message ?? response.statusText ?? 'Request failed', response.status, code)
  }
  return { blob: await response.blob(), filename: filenameFromDisposition(response.headers.get('Content-Disposition')) }
}

/** Saves a blob through a temporary link (the browser's download prompt). */
export function saveBlob(file: ApiFile, fallbackName: string): void {
  const url = URL.createObjectURL(file.blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename ?? fallbackName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
