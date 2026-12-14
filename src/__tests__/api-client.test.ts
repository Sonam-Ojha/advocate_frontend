import { describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest, apiUrl } from '@/lib/api/client'
import i18n from '@/lib/i18n'
import { mockFetchRoutes } from '@/test/utils'

describe('api client', () => {
  it('builds versioned URLs from the configured base', () => {
    expect(apiUrl('/health')).toBe('http://localhost:8000/api/v1/health')
    expect(apiUrl('config', 'v2')).toBe('http://localhost:8000/api/v2/config')
  })

  it('unwraps the success envelope and sends locale + credentials', async () => {
    const fetchMock = mockFetchRoutes({ '/config': { body: { success: true, data: { ok: 1 } } } })
    await i18n.changeLanguage('hi')

    await expect(apiRequest('/config')).resolves.toEqual({ ok: 1 })

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const headers = new Headers(init.headers)
    expect(headers.get('Accept')).toBe('application/json')
    expect(headers.get('Accept-Language')).toBe('hi')
    expect(init.credentials).toBe('include')
  })

  it('throws ApiError with the server code and validation errors', async () => {
    mockFetchRoutes({
      '/thing': {
        status: 422,
        body: { success: false, message: 'Invalid', code: 'validation_failed', errors: { name: ['Required'] } },
      },
    })

    const error = await apiRequest('/thing').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, code: 'validation_failed', errors: { name: ['Required'] } })
  })

  it('reports network failures as ApiError(network_error)', async () => {
    await expect(apiRequest('/health')).rejects.toMatchObject({ code: 'network_error', status: 0 })
  })

  it('returns a degraded health report delivered with HTTP 503', async () => {
    mockFetchRoutes({ '/health': { status: 503, body: { success: true, data: { status: 'degraded' } } } })
    await expect(apiRequest('/health')).resolves.toEqual({ status: 'degraded' })
  })
})

describe('api client CSRF handling', () => {
  it('fetches the XSRF cookie before a POST and retries once after a 419', async () => {
    let attempts = 0
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
      attempts += 1
      const body =
        attempts === 1
          ? { success: false, message: 'Session expired', code: 'csrf_mismatch' }
          : { success: true, data: { done: true } }
      return Promise.resolve(new Response(JSON.stringify(body), { status: attempts === 1 ? 419 : 200 }))
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiRequest('/auth/logout', { method: 'POST' })).resolves.toEqual({ done: true })
    expect(fetchMock.mock.calls.map(([url]) => String(url).replace('http://localhost:8000', ''))).toEqual([
      '/sanctum/csrf-cookie',
      '/api/v1/auth/logout',
      '/sanctum/csrf-cookie',
      '/api/v1/auth/logout',
    ])
  })

  it('does not request the cookie for GET requests', async () => {
    const fetchMock = mockFetchRoutes({ '/config': { body: { success: true, data: {} } } })
    await apiRequest('/config')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
