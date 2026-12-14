import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  AiCostRates,
  AiCostReport,
  BusinessExpense,
  EngagementReport,
  ExpenseSummary,
  FeatureReport,
  GrowthReport,
  ProfitabilityReport,
} from '@/features/admin/business/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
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

const featureRow = (feature: string, label: string, users: number, events: number) => ({
  feature,
  label,
  events,
  user_days: users * 2,
  users,
  adoption_percent: users === 0 ? 0 : Math.round((users * 1000) / 64) / 10,
  events_per_user: users === 0 ? null : events / users,
})

const features = (): FeatureReport => ({
  range,
  filters: { role: null, plan: null, feature: null },
  label: 'actual',
  active_users: 64,
  features: [featureRow('cases', 'Cases', 40, 400), featureRow('documents', 'Documents', 20, 150), featureRow('search', 'Universal search', 0, 0)],
  most_used: ['cases', 'documents', 'search'],
  least_used: ['search', 'documents', 'cases'],
  by_day: days(3).map((date, i) => ({ date, events: 100 + i, users: 20 })),
  by_plan: [
    { plan: 'pro-monthly', users: 30, events: 300 },
    { plan: null, users: 25, events: 200 },
    { plan: 'other', users: 5, events: 50 },
  ],
  engagement: { feature_users: 45, features_per_user: 1.8, active_days_per_active_user: 4.2, events_per_active_user: 8.6 },
  tracking: { retention_days: 400 },
})

const aiCost = (): AiCostReport => ({
  range,
  filters: { provider: null, plan: null },
  label: 'estimated',
  currency: 'INR',
  totals: { requests: 200, succeeded: 190, failed: 10, conversation_turns: 120, input_tokens: 50000, output_tokens: 20000, unpriced_requests: 30 },
  estimated: {
    label: 'estimated',
    currency: 'INR',
    token_cost_minor: 12000,
    infrastructure_minor: 30000,
    total_minor: 42000,
    per_request_minor: 210.5,
    per_day_minor: 1400,
    paying_users: 7,
    per_paying_user_minor: 6000,
  },
  reported: [{ label: 'reported', currency: 'USD', cost_source: 'estimate', requests: 170, amount: 1.234567 }],
  by_provider: [
    {
      provider: 'claude',
      label: 'Claude',
      requests: 170,
      succeeded: 165,
      failed: 5,
      input_tokens: 40000,
      output_tokens: 15000,
      token_cost_minor: 12000,
      infrastructure_minor: 30000,
      estimated_minor: 42000,
      per_request_minor: 247.06,
      unpriced_requests: 0,
      cost_status: 'estimated',
    },
    {
      provider: 'ollama',
      label: 'Ollama',
      requests: 30,
      succeeded: 25,
      failed: 5,
      input_tokens: 10000,
      output_tokens: 5000,
      token_cost_minor: 0,
      infrastructure_minor: 0,
      estimated_minor: 0,
      per_request_minor: 0,
      unpriced_requests: 30,
      cost_status: 'not_configured',
    },
  ],
  by_model: [{ provider: 'claude', model: 'claude-sonnet', requests: 170, input_tokens: 40000, output_tokens: 15000, token_cost_minor: 12000, priced: true }],
  by_day: days(3).map((date) => ({ date, requests: 60, input_tokens: 1000, output_tokens: 500, token_cost_minor: 4000, infrastructure_minor: 10000, estimated_minor: 14000 })),
  by_month: [{ month: '2026-12', requests: 200, input_tokens: 50000, output_tokens: 20000, token_cost_minor: 12000, infrastructure_minor: 30000, estimated_minor: 42000 }],
  by_plan: [{ plan: null, requests: 200, input_tokens: 50000, output_tokens: 20000, estimated_minor: 42000 }],
  thresholds: { daily_threshold_minor: 10000, monthly_threshold_minor: null, days_over: ['2026-12-02'], months_over: [] },
})

const rates = (): AiCostRates => ({
  currency: 'INR',
  providers: ['claude', 'openai', 'ollama'],
  prices: [
    {
      uuid: '11111111-1111-4111-8111-111111111111',
      provider: 'claude',
      model: null,
      input_minor_per_million: 25500,
      output_minor_per_million: 127500,
      currency: 'INR',
      effective_from: '2026-12-01',
      effective_until: null,
      notes: null,
      created_at: null,
    },
  ],
  infrastructure: [],
  settings: { daily_threshold_minor: 10000, monthly_threshold_minor: null },
})

const expense = (overrides: Partial<BusinessExpense> = {}): BusinessExpense => ({
  uuid: '22222222-2222-4222-8222-222222222222',
  category: 'hosting',
  category_label: 'Hosting',
  amount_minor: 450000,
  currency: 'INR',
  spent_on: '2026-12-05',
  vendor: 'Cloud Host Ltd',
  reference: 'INV-77',
  notes: null,
  created_by: { uuid: 'a-1', name: 'Asha Rao' },
  created_at: '2026-12-05T10:00:00+00:00',
  voided: false,
  voided_at: null,
  voided_by: null,
  void_reason: null,
  replaces: null,
  label: 'recorded',
  ...overrides,
})

const voidedExpense = expense({
  uuid: '33333333-3333-4333-8333-333333333333',
  category: 'sms',
  category_label: 'SMS',
  amount_minor: 9900,
  vendor: 'SMS Co',
  voided: true,
  voided_at: '2026-12-06T10:00:00+00:00',
  voided_by: { uuid: 'a-1', name: 'Asha Rao' },
  void_reason: 'Entered twice',
})

const summary = (): ExpenseSummary => ({
  range: { ...range, from: '2026-01-01', days: 346 },
  label: 'recorded',
  currency: 'INR',
  total_minor: 450000,
  by_category: [
    { category: 'hosting', label: 'Hosting', total_minor: 450000 },
    { category: 'sms', label: 'SMS', total_minor: 0 },
  ],
  by_month: [
    { month: '2026-11', total_minor: 0, entries: 0, by_category: {} },
    { month: '2026-12', total_minor: 450000, entries: 1, by_category: { hosting: 450000 } },
  ],
  other_currencies: [],
})

const profitability = (): ProfitabilityReport => ({
  range: { ...range, from: '2026-01-01', days: 346 },
  label: 'estimated',
  disclaimer: 'Estimated figures from recorded payments and expenses. Not audited financial statements.',
  currency: 'INR',
  totals: {
    gross_revenue_minor: 1000000,
    payments: 10,
    refunds_minor: 0,
    refunds_status: 'not_available',
    net_revenue_minor: 1000000,
    expenses_minor: 450000,
    operating_profit_minor: 550000,
    margin_percent: 55,
    ai_estimated_minor: 42000,
    ai_infrastructure_minor: 30000,
  },
  test_data: { label: 'test', gateways: ['mock'], payments: 4, gross_minor: 199600, refunds_minor: 0 },
  expenses_by_category: [{ category: 'hosting', label: 'Hosting', total_minor: 450000 }],
  by_month: [
    {
      month: '2026-12',
      gross_revenue_minor: 1000000,
      refunds_minor: 0,
      net_revenue_minor: 1000000,
      expenses_minor: 450000,
      operating_profit_minor: 550000,
      ai_estimated_minor: 42000,
      ai_infrastructure_minor: 30000,
      test_revenue_minor: 199600,
    },
  ],
  other_currencies: { payments: 0, expenses: [] },
})

/** The D1 endpoints with the fixtures above; `extra` answers first. */
function businessApi(extra?: ApiHandler) {
  return mockApi((request) => {
    const answer = extra?.(request)
    if (answer) return answer
    const { method, path } = request
    if (method !== 'GET') return undefined
    if (path === '/admin/analytics/growth') return ok(growth())
    if (path === '/admin/analytics/engagement') return ok(engagement())
    if (path === '/admin/analytics/features') return ok(features())
    if (path === '/admin/analytics/ai-cost') return ok(aiCost())
    if (path === '/admin/analytics/ai-cost/rates') return ok(rates())
    if (path === '/admin/analytics/profitability') return ok(profitability())
    if (path === '/admin/expenses') return ok({ ...paged([expense(), voidedExpense]), categories: [{ value: 'hosting', label: 'Hosting' }, { value: 'sms', label: 'SMS' }], currency: 'INR' })
    if (path === '/admin/expenses/summary') return ok(summary())
    if (path === '/admin/analytics/export' || path === '/admin/expenses/export') return ok({ csv: true })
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
    expect(within(nav).getByRole('link', { name: 'Feature usage' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'AI usage and costs' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Profitability' })).toBeInTheDocument()
    // Expenses need their own module permission.
    expect(within(nav).queryByRole('link', { name: 'Business expenses' })).toBeNull()
    expect(nav.querySelector('[data-nav-group="growth"]')).not.toBeNull()
    expect(nav.querySelector('[data-nav-group="analytics"]')).not.toBeNull()
    // Groups without built pages stay hidden.
    expect(nav.querySelector('[data-nav-group="subscriptions"]')).toBeNull()
  })

  it('hides every analytics item from an admin without the analytics and expenses modules', async () => {
    mockApi(({ path }) => (path === '/admin/support' ? ok(paged([])) : undefined))
    renderRoute('/admin/analytics/growth', admin(['support.view']))
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).queryByRole('link', { name: 'User growth' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Business expenses' })).toBeNull()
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

  it('shows feature usage: most used, adoption and usage by plan', async () => {
    businessApi()
    renderRoute('/admin/analytics/features', admin(['analytics.view', 'analytics.export']))

    const most = await screen.findByTestId('most-used')
    expect(within(most).getAllByRole('listitem')[0]).toHaveTextContent('Cases')
    expect(within(screen.getByTestId('least-used')).getAllByRole('listitem')[0]).toHaveTextContent('Universal search')
    const table = screen.getByTestId('feature-table')
    expect(within(table).getByRole('progressbar', { name: 'Adoption of Cases' })).toBeInTheDocument()
    const plans = screen.getByTestId('feature-by-plan')
    expect(within(plans).getByText('No paid plan')).toBeInTheDocument()
    expect(within(plans).getByText('Other plans (small groups merged)')).toBeInTheDocument()
    expect(screen.getByTestId('export-features')).toBeInTheDocument()
  })

  it('labels AI costs as estimated, keeps reported cost apart and flags an unconfigured local model', async () => {
    businessApi()
    renderRoute('/admin/analytics/ai-cost', admin(['analytics.view']))

    const totals = await screen.findByTestId('ai-cost-totals')
    expect(within(totals).getByText('₹420.00')).toBeInTheDocument()
    expect(within(totals).getAllByTestId('figure-estimated').length).toBeGreaterThanOrEqual(4)
    expect(screen.getByText('Estimated — not a provider bill')).toBeInTheDocument()
    expect(screen.getByText('30 requests have no price')).toBeInTheDocument()
    expect(screen.getByTestId('threshold-alert')).toHaveTextContent('Days above ₹100.00')
    expect(within(screen.getByTestId('ai-cost-providers')).getByTestId('not-configured-ollama')).toHaveTextContent('Not configured')
    const reported = screen.getByTestId('ai-cost-reported')
    expect(within(reported).getByTestId('figure-reported')).toBeInTheDocument()
    expect(within(reported).getByText('Per-provider price setting')).toBeInTheDocument()
    // Without ai.edit the rates are read-only.
    expect(await within(screen.getByTestId('ai-prices')).findByText('Provider default')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add token price' })).toBeNull()
    expect(screen.queryByRole('button', { name: /End the rate/ })).toBeNull()
    expect(within(screen.getByTestId('ai-thresholds')).getByText('Off')).toBeInTheDocument()
  })

  it('adds a token price in minor units and ends a rate with a date (ai.edit)', async () => {
    const fetchMock = businessApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/analytics/ai-cost/prices') return { status: 201, body: { success: true, data: rates().prices[0], message: 'Price saved.' } }
      if (method === 'POST' && path === '/admin/analytics/ai-cost/prices/11111111-1111-4111-8111-111111111111/end')
        return { status: 200, body: { success: true, data: rates().prices[0], message: 'Rate ended.' } }
      return undefined
    })
    renderRoute('/admin/analytics/ai-cost', admin(['analytics.view', 'ai.edit']))

    await userEvent.click(await screen.findByRole('button', { name: 'Add token price' }))
    const form = screen.getByTestId('ai-price-form')
    await userEvent.selectOptions(within(form).getByLabelText(/Provider/), 'openai')
    await userEvent.type(within(form).getByLabelText(/Input price per million/), '255')
    await userEvent.type(within(form).getByLabelText(/Output price per million/), '1020.50')
    await userEvent.click(within(form).getByRole('button', { name: 'Save price' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/analytics/ai-cost/prices')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/analytics/ai-cost/prices')[0])).toMatchObject({
      provider: 'openai',
      model: null,
      input_minor_per_million: 25500,
      output_minor_per_million: 102050,
    })
    expect(await screen.findByText('Price saved.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'End the rate Claude (Anthropic)' }))
    const end = await screen.findByTestId('end-rate-form')
    await userEvent.click(within(end).getByRole('button', { name: 'End' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/analytics/ai-cost/prices/11111111-1111-4111-8111-111111111111/end')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/analytics/ai-cost/prices/11111111-1111-4111-8111-111111111111/end')[0]).effective_until).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('lists expenses with voided rows marked, voids only with a reason and exports with the filters', async () => {
    const createObjectURL = stubDownloads()
    const fetchMock = businessApi(({ method, path }) =>
      method === 'POST' && path === `/admin/expenses/${expense().uuid}/void`
        ? { status: 200, body: { success: true, data: expense({ voided: true }), message: 'Expense voided.' } }
        : undefined,
    )
    renderRoute('/admin/expenses', admin(['expenses.view', 'expenses.edit', 'expenses.export']))

    const list = await screen.findByTestId('expense-list')
    expect(within(list).getByTestId(`voided-${voidedExpense.uuid}`)).toHaveTextContent('Voided')
    expect(within(list).getByText('Voided by Asha Rao: Entered twice')).toBeInTheDocument()
    expect(within(list).getByText('₹99.00')).toHaveClass('line-through')
    // Voided rows have no actions; there is no edit or delete anywhere.
    expect(within(list).getAllByRole('button', { name: /Void the expense/ })).toHaveLength(1)
    expect(within(list).queryByRole('button', { name: /Delete|Edit/ })).toBeNull()
    expect(screen.getByTestId('expense-summary')).toHaveTextContent('₹4,500.00')
    expect(screen.getAllByTestId('figure-recorded').length).toBeGreaterThan(0)

    await userEvent.click(within(list).getByRole('button', { name: /Void the expense/ }))
    const form = await screen.findByTestId('people-action-form')
    const confirm = within(form).getByRole('button', { name: 'Void' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(form).getByLabelText(/Reason/), 'ok')
    expect(confirm).toBeDisabled()
    await userEvent.type(within(form).getByLabelText(/Reason/), ' wrong bill')
    expect(confirm).toBeEnabled()
    await userEvent.click(confirm)
    await waitFor(() => expect(calls(fetchMock, 'POST', `/admin/expenses/${expense().uuid}/void`)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', `/admin/expenses/${expense().uuid}/void`)[0])).toEqual({ reason: 'ok wrong bill' })

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'all')
    await userEvent.click(screen.getByTestId('export-expenses'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/expenses/export')).toHaveLength(1))
    expect(calls(fetchMock, 'GET', '/admin/expenses/export')[0].url.searchParams.get('status')).toBe('all')
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
  })

  it('records a new expense and a correction (replace) with a required reason', async () => {
    const fetchMock = businessApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/expenses') return { status: 201, body: { success: true, data: expense(), message: 'Expense recorded.' } }
      if (method === 'POST' && path === `/admin/expenses/${expense().uuid}/replace`) return { status: 201, body: { success: true, data: expense(), message: 'Expense corrected.' } }
      return undefined
    })
    renderRoute('/admin/expenses', admin(['expenses.view', 'expenses.edit']))
    expect(screen.queryByTestId('export-expenses')).toBeNull()

    await userEvent.click(await screen.findByRole('button', { name: 'Add expense' }))
    let form = await screen.findByTestId('expense-form')
    await userEvent.selectOptions(within(form).getByLabelText(/Category/), 'sms')
    await userEvent.type(within(form).getByLabelText(/Amount/), '1250.5')
    await userEvent.type(within(form).getByLabelText(/Vendor/), 'SMS Co')
    await userEvent.click(within(form).getByRole('button', { name: 'Save expense' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/expenses')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/expenses')[0])).toMatchObject({ category: 'sms', amount_minor: 125050, vendor: 'SMS Co' })

    await userEvent.click(await screen.findByRole('button', { name: /Correct the expense/ }))
    form = await screen.findByTestId('expense-form')
    expect(within(form).getByLabelText(/Amount/)).toHaveValue('4500')
    await userEvent.clear(within(form).getByLabelText(/Amount/))
    await userEvent.type(within(form).getByLabelText(/Amount/), '4000')
    await userEvent.click(within(form).getByRole('button', { name: 'Save correction' }))
    expect(within(form).getByText('Give a reason of at least 3 characters.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', `/admin/expenses/${expense().uuid}/replace`)).toHaveLength(0)
    await userEvent.type(within(form).getByLabelText(/Reason for the correction/), 'Wrong amount')
    await userEvent.click(within(form).getByRole('button', { name: 'Save correction' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', `/admin/expenses/${expense().uuid}/replace`)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', `/admin/expenses/${expense().uuid}/replace`)[0])).toMatchObject({ amount_minor: 400000, reason: 'Wrong amount', category: 'hosting' })
  })

  it('hides expense actions from an admin who may only view', async () => {
    businessApi()
    renderRoute('/admin/expenses', admin(['expenses.view']))
    const list = await screen.findByTestId('expense-list')
    expect(within(list).queryByRole('button', { name: /Void the expense/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add expense' })).toBeNull()
    expect(screen.queryByTestId('export-expenses')).toBeNull()
  })

  it('shows profitability as estimated, not audited, with test payments apart', async () => {
    businessApi()
    renderRoute('/admin/analytics/profitability', admin(['analytics.view', 'analytics.export']))

    const totals = await screen.findByTestId('profit-totals')
    expect(within(totals).getByText('₹10,000.00')).toBeInTheDocument()
    expect(within(totals).getByText('₹5,500.00')).toBeInTheDocument()
    expect(within(totals).getByText('55%')).toBeInTheDocument()
    expect(screen.getByText('Estimated — not audited financial statements')).toBeInTheDocument()
    expect(screen.getByTestId('profit-disclaimer')).toHaveTextContent('Not audited financial statements.')
    const test = screen.getByTestId('profit-test-data')
    expect(within(test).getByTestId('figure-test')).toHaveTextContent('Test data')
    expect(within(test).getByText('₹1,996.00')).toBeInTheDocument()
    expect(screen.getByTestId('refunds-unavailable')).toBeInTheDocument()
    expect(screen.getByTestId('export-profitability')).toBeInTheDocument()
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
    renderRoute('/admin/analytics/profitability', makeUser(['super_admin'], [], { locale: 'hi', admin: admin(['analytics.view']).admin }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Profitability' })).toBeInTheDocument()
    expect((await screen.findAllByText('Estimated')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(i18n.t('adminNav.groups.analytics', { lng: 'en' })).length).toBeGreaterThan(0)
  })
})
