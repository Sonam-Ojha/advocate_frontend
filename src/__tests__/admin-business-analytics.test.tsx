import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EngagementReport, GrowthReport } from '@/features/admin/business/types'
import i18n from '@/lib/i18n'
import { calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const admin = (permissions: string[]) =>
  makeUser(['super_admin'], [], {
    admin: { level: 'admin', role: 'custom', role_name: 'Finance', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
  })

const range = { from: '2026-11-13', to: '2026-12-12', timezone: 'Asia/Kolkata', days: 30 }
const days = (count: number) => Array.from({ length: count }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
const filters = { role: null, state: null, district: null, plan: null, verification: null }

const growth = (overrides: Partial<GrowthReport> = {}): GrowthReport => ({
  range,
  filters,
  label: 'actual',
  totals: {
    registered: 120,
    advocates: 80,
    clients: 40,
    verified_advocates: 31,
    verification_as_of: 'now',
    new_registrations: 18,
    new_advocates: 12,
    new_clients: 6,
    previous_period_registrations: 12,
    growth_rate_percent: 50,
  },
  by_day: days(3).map((date, i) => ({ date, advocates: i + 1, clients: i, total: 2 * i + 1 })),
  by_month: [{ month: '2026-12', advocates: 12, clients: 6, total: 18 }],
  conversion: { registered: 18, activated: 9, activation_rate_percent: 50, advocates_registered: 12, advocates_paid: 3, paid_conversion_rate_percent: 25 },
  by_state: {
    status: 'ready',
    min_group_size: 3,
    items: [
      { state: 'Maharashtra', key: 'maharashtra', advocates: 30, new_in_range: 5, merged_groups: null },
      { state: null, key: 'other', advocates: 4, new_in_range: null, merged_groups: 2 },
    ],
    not_given: 46,
  },
  by_district: { status: 'unavailable', reason: 'not_collected', message: 'District is not collected.' },
  ...overrides,
})

const engagement = (overrides: Partial<EngagementReport> = {}): EngagementReport => ({
  range,
  filters,
  label: 'actual',
  active_users: 64,
  dau: 21,
  wau: 40,
  mau: 64,
  as_of: '2026-12-12',
  average_dau: 18.5,
  stickiness_percent: 28.9,
  returning_users: 50,
  new_active_users: 14,
  by_platform: [
    { platform: 'web', active_users: 50 },
    { platform: 'android', active_users: 20 },
    { platform: 'ios', active_users: 4 },
    { platform: 'api', active_users: 0 },
  ],
  by_day: days(3).map((date, i) => ({ date, active_users: 10 + i })),
  retention: {
    period: 'week',
    week_starts_on: 'monday',
    min_group_size: 3,
    cohorts: [
      { week_start: '2026-11-30', users: 10, suppressed: false, weeks: [{ week: 0, active_users: 10, percent: 100 }, { week: 1, active_users: 4, percent: 40 }] },
      { week_start: '2026-12-07', users: null, suppressed: true, weeks: [{ week: 0, active_users: null, percent: null }] },
    ],
  },
  onboarding: { registered: 18, completed: 9, dismissed: 3, completion_rate_percent: 50 },
  tracking: { retention_days: 400 },
  ...overrides,
})

function businessApi(extra?: ApiHandler) {
  return mockApi((request) => {
    const answer = extra?.(request)
    if (answer) return answer
    const { method, path } = request
    if (method !== 'GET') return undefined
    if (path === '/admin/analytics/growth') return ok(growth())
    if (path === '/admin/analytics/engagement') return ok(engagement())
    if (path === '/admin/analytics/export') return ok({ csv: true })
    return undefined
  })
}

function stubDownloads() {
  const createObjectURL = vi.fn(() => 'blob:csv')
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
  return createObjectURL
}

describe('Super Admin business navigation (Phase 17)', () => {
  it('shows the analytics items only to admins with the module permission, in their groups', async () => {
    businessApi()
    renderRoute('/admin/analytics/growth', admin(['analytics.view']))

    expect(await screen.findByRole('heading', { level: 1, name: 'User growth' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'User growth' })).toHaveAttribute('href', '/admin/analytics/growth')
    expect(within(nav).getByRole('link', { name: 'Engagement analytics' })).toBeInTheDocument()
    expect(nav.querySelector('[data-nav-group="growth"]')).not.toBeNull()
    expect(nav.querySelector('[data-nav-group="analytics"]')).not.toBeNull()
    // Groups without built pages stay hidden.
    expect(nav.querySelector('[data-nav-group="subscriptions"]')).toBeNull()
  })

  it('hides every analytics item from an admin without the analytics module', async () => {
    mockApi(({ path }) => (path === '/admin/support' ? ok(paged([])) : undefined))
    renderRoute('/admin/analytics/growth', admin(['support.view']))
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).queryByRole('link', { name: 'User growth' })).toBeNull()
    expect(nav.querySelector('[data-nav-group="analytics"]')).toBeNull()
  })
})

describe('Super Admin business analytics pages (Phase 17, group D1)', () => {
  it('shows user growth with the comparison, states, the unavailable district and onboarding, and exports the CSV', async () => {
    const createObjectURL = stubDownloads()
    const fetchMock = businessApi()
    renderRoute('/admin/analytics/growth', admin(['analytics.view', 'analytics.export']))

    const totals = await screen.findByTestId('growth-totals')
    expect(within(totals).getByText('120')).toBeInTheDocument()
    expect(within(totals).getByText('80 advocates · 40 clients')).toBeInTheDocument()
    expect(within(totals).getByTestId('growth-rate')).toHaveTextContent('+50%')
    expect(within(totals).getByText('Previous period: 12')).toBeInTheDocument()
    expect(screen.getByTestId('district-unavailable')).toHaveTextContent('profiles do not collect a district')
    const states = screen.getByTestId('growth-states')
    expect(within(states).getByText('Maharashtra')).toBeInTheDocument()
    expect(within(states).getByText('Other states (2 small groups merged)')).toBeInTheDocument()
    expect(await within(screen.getByTestId('onboarding-card')).findByText('50%')).toBeInTheDocument()
    // The default range is the last 30 days.
    const first = calls(fetchMock, 'GET', '/admin/analytics/growth')[0]
    expect(first.url.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    await userEvent.selectOptions(screen.getByLabelText('Role'), 'advocate')
    await userEvent.selectOptions(screen.getByLabelText('Verification'), 'verified')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/admin/analytics/growth').at(-1)!
      expect(last.url.searchParams.get('role')).toBe('advocate')
      expect(last.url.searchParams.get('verification')).toBe('verified')
    })

    await userEvent.click(screen.getByTestId('export-growth'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/analytics/export')).toHaveLength(1))
    const exported = calls(fetchMock, 'GET', '/admin/analytics/export')[0].url.searchParams
    expect(exported.get('report')).toBe('growth')
    expect(exported.get('role')).toBe('advocate')
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
  })

  it('hides the export without analytics.export and shows the permission state on a 403', async () => {
    mockApi(({ path }) =>
      path === '/admin/analytics/growth' || path === '/admin/analytics/engagement'
        ? { status: 403, body: { success: false, code: 'forbidden', message: 'You do not have access.' } }
        : undefined,
    )
    renderRoute('/admin/analytics/growth', admin(['analytics.view']))
    expect(await screen.findByTestId('permission-denied')).toBeInTheDocument()
    expect(screen.queryByTestId('export-growth')).toBeNull()
  })

  it('shows engagement with DAU / WAU / MAU and hides small retention cohorts', async () => {
    businessApi()
    renderRoute('/admin/analytics/engagement', admin(['analytics.view']))

    const totals = await screen.findByTestId('engagement-totals')
    expect(within(totals).getByText('21')).toBeInTheDocument()
    expect(within(totals).getByText('40')).toBeInTheDocument()
    expect(within(totals).getByText('28.9%')).toBeInTheDocument()
    const returning = screen.getByTestId('engagement-returning')
    expect(within(returning).getByText('50')).toBeInTheDocument()
    const table = screen.getByTestId('retention-table')
    expect(within(table).getByText('Week 1')).toBeInTheDocument()
    expect(within(table).getByText('40%')).toBeInTheDocument()
    expect(within(table).getByText('Hidden (small group)')).toBeInTheDocument()
    expect(screen.queryByTestId('export-engagement')).toBeNull()
  })

  it('says there is no data yet instead of showing figures', async () => {
    businessApi(({ path }) =>
      path === '/admin/analytics/engagement'
        ? ok(engagement({ active_users: 0, dau: 0, wau: 0, mau: 0, stickiness_percent: null, by_day: days(3).map((date) => ({ date, active_users: 0 })) }))
        : undefined,
    )
    renderRoute('/admin/analytics/engagement', admin(['analytics.view']))
    expect(await screen.findByTestId('engagement-empty')).toHaveTextContent('No activity recorded in this period yet.')
    expect(within(screen.getByTestId('engagement-totals')).getByText('—')).toBeInTheDocument()
  })

  it('stays in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    businessApi()
    await i18n.changeLanguage('hi')
    renderRoute('/admin/analytics/growth', makeUser(['super_admin'], [], { locale: 'hi', admin: admin(['analytics.view']).admin }))
    expect(await screen.findByRole('heading', { level: 1, name: 'User growth' })).toBeInTheDocument()
    expect(screen.getAllByText(i18n.t('adminNav.groups.analytics', { lng: 'en' })).length).toBeGreaterThan(0)
  })
})
