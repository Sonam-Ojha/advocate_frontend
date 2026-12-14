import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCrashReporter, describeError, firstFrame, installCrashReporter, reportCrash, resetCrashReporter, type CrashPayload } from '@/lib/crashReporter'
import { ApiError } from '@/lib/api/client'

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

function boom(message = 'x is undefined'): Error {
  const error = new TypeError(message)
  error.stack = `TypeError: ${message}\n    at render (https://app.example.test/assets/index-abc.js:10:20)\n    at work (https://app.example.test/assets/index-abc.js:30:5)`
  return error
}

afterEach(() => {
  resetCrashReporter()
  vi.unstubAllGlobals()
})

describe('crash reporter', () => {
  it('sends the name, message, first stack frame and the route path without its query string', async () => {
    const send = vi.fn((payload: CrashPayload) => Promise.resolve(payload))
    const reporter = createCrashReporter({ send, route: () => '/advocate/cases/abc?search=Sharma#notes' })
    reporter.report(boom())
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toEqual({
      source: 'web',
      platform: 'web',
      name: 'TypeError',
      message: 'x is undefined',
      stack: 'at render (https://app.example.test/assets/index-abc.js:10:20)',
      route: '/advocate/cases/abc',
    })
  })

  it('de-duplicates and stops after the limit for the page load', async () => {
    const send = vi.fn(() => Promise.resolve())
    const reporter = createCrashReporter({ send, max: 3, route: () => '/' })
    reporter.report(boom('same'))
    reporter.report(boom('same'))
    for (let i = 0; i < 10; i += 1) reporter.report(boom(`error ${i}`))
    await flush()
    expect(send).toHaveBeenCalledTimes(3)
    expect(reporter.sent).toBe(3)
  })

  it('never throws, even when sending fails or the route cannot be read', async () => {
    const send = vi.fn(() => Promise.reject(new Error('offline')))
    const reporter = createCrashReporter({
      send,
      route: () => {
        throw new Error('no location')
      },
    })
    expect(() => reporter.report(boom())).not.toThrow()
    const throwing = createCrashReporter({
      send: () => {
        throw new Error('sync failure')
      },
    })
    expect(() => throwing.report(boom('other'))).not.toThrow()
    await flush()
  })

  it('ignores server answers, cancelled requests, empty values and browser noise; never serialises objects', () => {
    expect(describeError(new ApiError('Not found', 404, 'not_found'))).toBeNull()
    expect(describeError(new DOMException('aborted', 'AbortError'))).toBeNull()
    expect(describeError(null)).toBeNull()
    expect(describeError('ResizeObserver loop completed with undelivered notifications.')).toBeNull()
    expect(describeError({ email: 'person@example.com' })).toEqual({ name: undefined, message: '[object Object]', stack: undefined })
    expect(describeError('x'.repeat(5000))?.message).toHaveLength(2000)
  })

  it('reads the first frame of Chrome and Firefox stacks', () => {
    expect(firstFrame('Error: a\n    at f (app.js:1:2)')).toBe('at f (app.js:1:2)')
    expect(firstFrame('f@https://app.example.test/app.js:1:2\ng@app.js:3:4')).toBe('f@https://app.example.test/app.js:1:2')
    expect(firstFrame(undefined)).toBeUndefined()
  })

  it('listens to window errors and unhandled rejections once installed, and is off in tests unless forced', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json({ success: true, data: { received: true } }, { status: 202 })))
    vi.stubGlobal('fetch', fetchMock)
    installCrashReporter()
    reportCrash(boom('not installed'))
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()

    const send = vi.fn((payload: CrashPayload) => Promise.resolve(payload))
    installCrashReporter({ force: true, send, route: () => '/advocate' })
    window.dispatchEvent(new ErrorEvent('error', { error: boom('from window'), message: 'from window' }))
    const rejection = new Event('unhandledrejection') as Event & { reason?: unknown }
    rejection.reason = boom('from a promise')
    window.dispatchEvent(rejection)
    reportCrash(boom('from the boundary'))
    await flush()
    expect(send.mock.calls.map(([payload]) => payload.message)).toEqual(['from window', 'from a promise', 'from the boundary'])
  })
})
