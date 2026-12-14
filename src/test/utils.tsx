import { QueryClient } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import type { AuthUser, Role } from '@/features/auth/types'
import { routes } from '@/routes/routes'

export function makeUser(roles: Role[], permissions: string[] = [], overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    uuid: '00000000-0000-4000-8000-000000000001',
    name: 'Test User',
    email: 'test@example.com',
    phone: '+910000000000',
    email_verified_at: null,
    phone_verified_at: '2026-12-08T00:00:00+00:00',
    locale: 'en',
    status: 'active',
    has_password: true,
    roles,
    permissions,
    advocate_profile: roles.includes('advocate')
      ? { enrollment_number: null, bar_council: null, verification_status: 'unverified' }
      : null,
    last_login_at: null,
    created_at: null,
    admin: roles.includes('super_admin') ? adminSummaryFor(permissions) : null,
    ...overrides,
  }
}

/** Every admin permission (Phase 16 – 18; mirrors backend `AdminPermission`). */
export const ALL_ADMIN_PERMISSIONS = Object.entries({
  dashboard: ['view'],
  advocates: ['view', 'edit', 'suspend', 'export'],
  verification: ['view', 'approve'],
  clients: ['view', 'edit', 'suspend', 'export'],
  admins: ['view', 'create', 'edit', 'suspend'],
  roles: ['view', 'edit'],
  features: ['view', 'edit'],
  complimentary: ['view', 'create', 'edit'],
  ai: ['view', 'edit'],
  announcements: ['view', 'create', 'edit', 'delete'],
  moderation: ['view', 'edit', 'suspend'],
  support: ['view', 'edit'],
  feedback: ['view', 'edit'],
  legal: ['view', 'create', 'edit', 'approve'],
  courts: ['view', 'create', 'edit'],
  cms: ['view', 'edit', 'approve'],
  audit: ['view', 'export'],
  billing: ['view', 'edit'],
  // Phase 17
  plans: ['view', 'edit'],
  subscriptions: ['view', 'edit'],
  coupons: ['view', 'edit'],
  payments: ['view', 'edit', 'refund', 'export'],
  invoices: ['view', 'export'],
  referrals: ['view', 'edit'],
  analytics: ['view', 'export'],
  expenses: ['view', 'edit', 'export'],
  reports: ['view', 'edit'],
  // Phase 18
  app_control: ['view', 'edit'],
  feature_board: ['view', 'edit'],
  notifications: ['view', 'create', 'send'],
  integrations: ['view', 'edit'],
  // Phase 19
  security: ['view', 'edit'],
  system: ['view', 'edit'],
}).flatMap(([module, actions]) => actions.map((action) => `${module}.${action}`))

/** Pre-Phase-16 portal permissions given to a test Super Admin, as the admin modules they open now. */
const LEGACY_ADMIN: Record<string, string[]> = {
  'admin.ai.manage': ['ai', 'legal'],
  'admin.billing.manage': ['billing', 'complimentary'],
  'admin.courts.manage': ['courts'],
  'admin.community.moderate': ['moderation'],
}

/**
 * The `user.admin` summary of a test Super Admin: the Owner Admin (every permission) unless the test passes legacy
 * `admin.*` permissions, which then become the matching admin modules (plus the dashboard).
 */
export function adminSummaryFor(permissions: string[]): NonNullable<AuthUser['admin']> {
  const legacy = permissions.filter((permission) => permission in LEGACY_ADMIN)
  if (legacy.length === 0) {
    return { level: 'owner', role: null, role_name: null, permissions: ALL_ADMIN_PERMISSIONS, session_active: true, reauth_fresh: true }
  }
  const modules = new Set(legacy.flatMap((permission) => LEGACY_ADMIN[permission]))
  return {
    level: 'admin',
    role: 'custom',
    role_name: 'Test role',
    permissions: ['dashboard.view', ...ALL_ADMIN_PERMISSIONS.filter((permission) => modules.has(permission.split('.')[0]))],
    session_active: true,
    reauth_fresh: true,
  }
}

/** Renders the real route tree at `path` with an optional signed-in user. */
export function renderRoute(path: string, user: AuthUser | null = null) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const result = render(
    <AppProviders queryClient={queryClient} initialUser={user}>
      <RouterProvider router={router} />
    </AppProviders>,
  )
  return { ...result, router }
}

type MockResponse = { status?: number; body: unknown }

/**
 * Stubs fetch; keys are URL suffixes such as '/health', optionally prefixed
 * with a method ('POST /auth/login'). Unmatched URLs reject; the Sanctum
 * CSRF cookie request always succeeds.
 */
export function mockFetchRoutes(responses: Record<string, MockResponse>) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    if (url.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
    const key =
      Object.keys(responses).find((k) => k.includes(' ') && k.split(' ')[0] === method && url.endsWith(k.split(' ')[1])) ??
      Object.keys(responses).find((k) => !k.includes(' ') && url.endsWith(k))
    if (!key) return Promise.reject(new Error(`Unmocked request: ${method} ${url}`))
    const { status = 200, body } = responses[key]
    return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
