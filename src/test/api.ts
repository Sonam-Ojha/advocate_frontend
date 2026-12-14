import { vi } from 'vitest'
import type { Paginated } from '@/features/practice/types'

export type ApiHandler = (request: {
  method: string
  path: string
  search: URLSearchParams
  body: unknown
}) => { status?: number; body: unknown } | undefined

/**
 * Stubs fetch by API path (query string parsed separately), so list requests
 * with filters can be matched and inspected. Unmatched requests reject.
 */
export function mockApi(handler: ApiHandler) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.pathname.replace(/^.*\/api\/v1/, '')
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const result = handler({ method, path, search: url.searchParams, body })
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`))
    return Promise.resolve(Response.json(result.body, { status: result.status ?? 200 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } })

export const invalid = (errors: Record<string, string[]>) => ({
  status: 422,
  body: { success: false, message: 'The given data was invalid.', code: 'validation_failed', errors },
})

export const paged = <T,>(items: T[], total = items.length, current = 1, perPage = 15): Paginated<T> => ({
  items,
  pagination: { page: current, per_page: perPage, total, last_page: Math.max(1, Math.ceil(total / perPage)) },
})

/** Requests made with a method to a path (exact match after /api/v1). */
export function calls(fetchMock: ReturnType<typeof mockApi>, method: string, path: string) {
  return fetchMock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input), 'http://localhost'), init }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.replace(/^.*\/api\/v1/, '') === path)
}

export const bodyOf = (call: { init?: RequestInit }) => JSON.parse(String(call.init?.body))
