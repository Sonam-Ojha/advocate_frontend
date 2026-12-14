import { ApiError, apiRequest, isAbortError } from '@/lib/api/client'

/**
 * Phase 19 (D9, docs/SYSTEM_OPERATIONS.md): the website reports its own crashes to `POST /client-errors` — from the router's error
 * boundary and the `window` `error` / `unhandledrejection` handlers. Only the error's name, message (≤ 2000 characters) and first stack
 * frame are sent, with the route path (no query string or hash): never form values, user data or the page's content. Reports are
 * de-duplicated and capped per page load; the reporter never throws and never reports its own failures (no loop). The server cleans
 * and groups what it receives. Off in tests unless a test creates its own reporter.
 */

export interface CrashPayload {
  source: 'web'
  platform: 'web'
  message: string
  name?: string
  stack?: string
  route?: string
}

export interface CrashReporterOptions {
  /** Sends one report (default: the API). A failure is ignored. */
  send?: (payload: CrashPayload) => Promise<unknown>
  /** Most reports per page load (default 5). */
  max?: number
  /** The current path (default: `window.location.pathname`). */
  route?: () => string
}

export interface CrashReporter {
  report: (error: unknown) => void
  /** Adds the `window` handlers; returns a function that removes them. */
  install: (target?: Window) => () => void
  /** Reports sent so far (for tests). */
  readonly sent: number
}

const MAX_MESSAGE = 2000
const MAX_NAME = 120
const MAX_FRAME = 500
const MAX_ROUTE = 300

/** Noise that is not a crash of the website: the browser's own warnings and cross-origin script errors without details. */
const IGNORED = [/^ResizeObserver loop/i, /^Script error\.?$/i]

const sendToApi = (payload: CrashPayload) => apiRequest<unknown>('/client-errors', { method: 'POST', body: payload })

/** The first frame of a stack trace (Chrome `at …`, Firefox / Safari `fn@url:line:col`), without the message lines. */
export function firstFrame(stack: unknown): string | undefined {
  if (typeof stack !== 'string') return undefined
  const frame = stack
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('at ') || /@.+:\d+/.test(line))
  return frame ? frame.slice(0, MAX_FRAME) : undefined
}

/** The parts of a thrown value that may be sent (null when there is nothing worth reporting). */
export function describeError(error: unknown): { name?: string; message: string; stack?: string } | null {
  if (error === null || error === undefined) return null
  if (isAbortError(error) || error instanceof ApiError) return null // a cancelled request or a server answer, not a crash
  let name: string | undefined
  let message: string
  let stack: string | undefined
  if (error instanceof Error) {
    name = error.name || undefined
    message = error.message
    stack = firstFrame(error.stack)
  } else if (typeof error === 'string') {
    message = error
  } else {
    message = Object.prototype.toString.call(error) // never serialise an object: it may hold user data
  }
  message = message.trim()
  if (message === '' && !name) return null
  if (IGNORED.some((pattern) => pattern.test(message))) return null
  return { name: name?.slice(0, MAX_NAME), message: (message || name || 'Error').slice(0, MAX_MESSAGE), stack }
}

function currentPath(): string {
  try {
    return typeof window === 'undefined' ? '' : window.location.pathname
  } catch {
    return ''
  }
}

export function createCrashReporter(options: CrashReporterOptions = {}): CrashReporter {
  const send = options.send ?? sendToApi
  const max = options.max ?? 5
  const route = options.route ?? currentPath
  const seen = new Set<string>()
  let sent = 0
  let busy = false

  const report = (error: unknown) => {
    if (busy || sent >= max) return
    busy = true
    try {
      const parts = describeError(error)
      if (!parts) return
      const key = `${parts.name ?? ''}|${parts.message}|${parts.stack ?? ''}`
      if (seen.has(key)) return
      seen.add(key)
      sent += 1
      const path = (route() || '').split(/[?#]/)[0].slice(0, MAX_ROUTE)
      const payload: CrashPayload = { source: 'web', platform: 'web', message: parts.message }
      if (parts.name) payload.name = parts.name
      if (parts.stack) payload.stack = parts.stack
      if (path) payload.route = path
      void Promise.resolve()
        .then(() => send(payload))
        .catch(() => undefined)
    } catch {
      // Reporting must never break the page.
    } finally {
      busy = false
    }
  }

  const install = (target: Window = window) => {
    const onError = (event: ErrorEvent) => report(event.error ?? event.message)
    const onRejection = (event: PromiseRejectionEvent) => report(event.reason)
    target.addEventListener('error', onError)
    target.addEventListener('unhandledrejection', onRejection)
    return () => {
      target.removeEventListener('error', onError)
      target.removeEventListener('unhandledrejection', onRejection)
    }
  }

  return {
    report,
    install,
    get sent() {
      return sent
    },
  }
}

let active: CrashReporter | null = null
let uninstall: (() => void) | null = null

/** Starts crash reporting for this page load (called once from `main.tsx`; a no-op in tests). */
export function installCrashReporter(options: CrashReporterOptions & { force?: boolean } = {}): void {
  if (active || typeof window === 'undefined') return
  if (import.meta.env.MODE === 'test' && !options.force) return
  try {
    active = createCrashReporter(options)
    uninstall = active.install(window)
  } catch {
    active = null
  }
}

/** Reports an error caught by an error boundary (nothing happens until the reporter is installed). */
export function reportCrash(error: unknown): void {
  try {
    active?.report(error)
  } catch {
    // never throws
  }
}

/** Test helper: removes the installed reporter and its handlers. */
export function resetCrashReporter(): void {
  uninstall?.()
  uninstall = null
  active = null
}
