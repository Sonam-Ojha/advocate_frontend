import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReportRun, ReportSchedule, ReportTypesPayload } from '@/features/admin/reports/types'
import type { RevenuePayment, RevenueReport, RevenueTotals, SubscriptionMetricsReport } from '@/features/admin/revenue/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const admin = (permissions: string[], locale = 'en') =>
  makeUser(['super_admin'], [], {
    locale,
    admin: { level: 'admin', role: 'custom', role_name: 'Finance', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
  })

const range = { from: '2026-11-13', to: '2026-12-12', timezone: 'Asia/Kolkata', days: 30 }
const previousRange = { from: '2026-10-14', to: '2026-11-12', timezone: 'Asia/Kolkata', days: 30 }

const totals = (overrides: Partial<RevenueTotals> = {}): RevenueTotals => ({
  gross_minor: 1_500_000,
  discounts_minor: 300_000,
  tax_minor: 0,
  collected_minor: 1_200_000,
  payments: 12,
  refunds_minor: 100_000,
  net_minor: 1_100_000,
  net_excluding_tax_minor: 1_100_000,
  paying_users: 10,
  arppu_minor: 110_000,
  ...overrides,
})

const revenue = (overrides: Partial<RevenueReport> = {}): RevenueReport => ({
  range,
  previous_range: previousRange,
  currency: 'INR',
  interval: 'day',
  filters: { plan: null },
  basis: 'collected_cash',
  refunds_status: 'ready',
  totals: totals(),
  previous: totals({ gross_minor: 1_200_000, discounts_minor: 200_000, collected_minor: 1_000_000, refunds_minor: 0, net_minor: 1_000_000, payments: 10, paying_users: 8, arppu_minor: 125_000 }),
  growth_percent: { collected: 20, net: 10, payments: 20, paying_users: 25 },
  attempts: { total: 15, succeeded: 12, failed: 3, cancelled: 0, open: 0, failed_amount_minor: 299_700, success_rate_percent: 80 },
  series: [
    { period: '2026-12-01', start: '2026-12-01', end: '2026-12-01', gross_minor: 750_000, discounts_minor: 150_000, tax_minor: 0, collected_minor: 600_000, refunds_minor: 0, net_minor: 600_000, payments: 6 },
    { period: '2026-12-02', start: '2026-12-02', end: '2026-12-02', gross_minor: 750_000, discounts_minor: 150_000, tax_minor: 0, collected_minor: 600_000, refunds_minor: 100_000, net_minor: 500_000, payments: 6 },
  ],
  by_plan: [{ plan_code: 'pro-monthly', plan_name: 'Pro monthly', payments: 12, collected_minor: 1_200_000, refunds_minor: 100_000, net_minor: 1_100_000, share_percent: 100 }],
  by_provider: [{ gateway: 'razorpay', payments: 12, collected_minor: 1_200_000, refunds_minor: 100_000, net_minor: 1_100_000, share_percent: 100 }],
  test_data: { label: 'test', gateways: ['mock'], payments: 4, gross_minor: 199_600, collected_minor: 199_600, refunds_minor: 0, net_minor: 199_600 },
  other_currencies: { payments: 0 },
  ...overrides,
})

const payment: RevenuePayment = {
  uuid: 'pay-1',
  account: { uuid: 'user-9', name: 'Asha Verma', email: 'as***@example.com', phone: '******3210' },
  plan: { code: 'pro-monthly', name: 'Pro monthly' },
  gateway: 'razorpay',
  test: false,
  status: 'paid',
  purpose: 'new',
  base_minor: 125_000,
  discount_minor: 25_000,
  tax_minor: 0,
  amount_minor: 100_000,
  refunded_minor: 0,
  currency: 'INR',
  failure_code: null,
  invoice_number: 'INV-2026-0001',
  paid_at: '2026-12-02T05:30:00+00:00',
  created_at: '2026-12-02T05:29:00+00:00',
}

const metric = (value: number | null, reason: string | null = null) => ({ value, status: value === null ? ('insufficient_data' as const) : ('ready' as const), reason: value === null ? reason : null })

const subscriptionMetrics = (): SubscriptionMetricsReport => ({
  range,
  currency: 'INR',
  filters: { plan: null },
  at: { start: '2026-11-12T18:30:00+00:00', end: '2026-12-12T10:00:00+00:00' },
  basis: { recurring_revenue: 'payments_and_invoices', new_and_renewed: 'payments', cancelled_and_expired: 'subscription_events', trials: 'subscriptions', refunds: 'ready' },
  excluded_from_recurring_revenue: ['free_plans', 'trials', 'free_launch', 'complimentary', 'test_gateways'],
  recurring: {
    mrr_minor: 450_000,
    arr_minor: 5_400_000,
    mrr_start_minor: 400_000,
    mrr_growth_percent: 12.5,
    active_paid_subscribers: 9,
    paid_subscribers_start: 8,
    series: [
      { month: '2026-11', at: '2026-11-30T18:29:59+00:00', mrr_minor: 420_000, arr_minor: 5_040_000, paid_subscribers: 8 },
      { month: '2026-12', at: '2026-12-12T10:00:00+00:00', mrr_minor: 450_000, arr_minor: 5_400_000, paid_subscribers: 9 },
    ],
  },
  collected: { collected_minor: 1_200_000, refunds_minor: 100_000, net_minor: 1_100_000, note: 'cash_received_in_range' },
  movements: { new: 3, renewed: 5, upgraded: 1, other_paid: 0, cancelled: 1, cancel_requests: 2, expired: 1, trials_expired: 4 },
  trials: { started: 10, active_at_end: 6, active_basis: 'subscription_events', converted: 2, conversion: metric(20), note: 'cohort_may_include_running_trials' },
  conversion: { free_to_paid: { registered: 0, converted: 0, ...metric(null, 'no_registrations') } },
  churn: {
    subscribers_at_start: 8,
    churned_subscribers: 1,
    subscriber_churn: metric(12.5),
    subscriber_retention: metric(87.5),
    revenue_churn: metric(10),
    net_revenue_retention: metric(95),
  },
  per_user: {
    advocates: 40,
    arpu: metric(11_250),
    arppu: metric(50_000),
    monthly_churn_percent: 12.2,
    history_months: 1.4,
    ltv: { ...metric(null, 'less_than_3_months_history'), label: 'estimated' },
  },
  plans: [{ plan_code: 'pro-monthly', plan_name: 'Pro monthly', paid_subscribers: 9, mrr_minor: 450_000, payments_in_range: 9, share_percent: 100 }],
  complimentary: { lifetime_active: 2, temporary_active: 3, granted_in_range: 1 },
})

const types: ReportTypesPayload = {
  types: [
    { type: 'revenue', available: true, reason: null, permission: 'analytics.view', metrics: ['period', 'gross_minor', 'collected_minor', 'net_minor', 'currency'] },
    { type: 'payment_failures', available: true, reason: null, permission: 'payments.view', metrics: ['payment', 'account', 'amount_minor'] },
    { type: 'referrals', available: false, reason: 'source_not_built', permission: 'referrals.view', metrics: ['section', 'key'] },
  ],
  frequencies: ['daily', 'weekly', 'monthly', 'custom'],
  formats: ['csv', 'pdf'],
  channels: ['in_app', 'email'],
  default_timezone: 'Asia/Kolkata',
}

const schedule: ReportSchedule = {
  uuid: 'sched-1',
  name: 'Weekly revenue',
  type: 'revenue',
  permission: 'analytics.view',
  frequency: 'weekly',
  days_of_week: [1],
  days_of_month: [],
  run_time: '07:00',
  timezone: 'Asia/Kolkata',
  format: 'csv',
  channel: 'in_app',
  metrics: null,
  filters: {},
  active: true,
  archived: false,
  recipient_count: 1,
  last_run_at: null,
  next_run_at: '2026-12-14T01:30:00+00:00',
  created_at: '2026-12-01T00:00:00+00:00',
}

const run: ReportRun = {
  uuid: 'run-1',
  schedule: { uuid: 'sched-1', name: 'Weekly revenue', type: 'revenue' },
  period_start: '2026-12-01',
  period_end: '2026-12-07',
  trigger: 'schedule',
  status: 'completed',
  format: 'csv',
  downloadable: true,
  file_size: 1024,
  row_count: 7,
  error_code: null,
  recipients_notified: 1,
  recipients_skipped: 1,
  started_at: '2026-12-08T01:30:00+00:00',
  completed_at: '2026-12-08T01:31:00+00:00',
  created_at: '2026-12-08T01:30:00+00:00',
}

const unavailableRun: ReportRun = { ...run, uuid: 'run-2', status: 'unavailable', downloadable: false, error_code: 'source_not_built', recipients_notified: null, recipients_skipped: null }

const otherAdmin = {
  uuid: 'pa-2',
  user: { uuid: 'user-2', name: 'Ravi Kumar', email: 'ravi@example.com', status: 'active', is_advocate: false, last_login_at: null },
  level: 'admin',
  is_owner: false,
  is_me: false,
  role: { uuid: 'role-1', name: 'Finance', preset: 'finance' },
  status: 'active',
  status_reason: null,
  status_changed_at: null,
  granted_by: null,
  granted_at: null,
}

/** The D2 endpoints with the fixtures above; `extra` answers first. */
function api(extra?: ApiHandler) {
  return mockApi((request) => {
    const answer = extra?.(request)
    if (answer) return answer
    const { method, path } = request
    if (method === 'GET' && path === '/admin/analytics/revenue') return ok(revenue())
    if (method === 'GET' && path === '/admin/analytics/revenue/payments') return ok(paged([payment], 1, 1, 20))
    if (method === 'GET' && path === '/admin/analytics/subscription-metrics') return ok(subscriptionMetrics())
    if (method === 'GET' && path === '/admin/reports/types') return ok(types)
    if (method === 'GET' && path === '/admin/reports/schedules') return ok(paged([schedule], 1, 1, 20))
    if (method === 'GET' && path === '/admin/reports/runs') return ok(paged([run, unavailableRun], 2, 1, 20))
    if (method === 'GET' && path === '/admin/admins') return ok({ ...paged([otherAdmin], 1, 1, 50), invitations: [] })
    if (method === 'GET' && path === '/admin/reports/runs/run-1/download') return ok({ csv: true })
    if (method === 'POST' && path === '/admin/reports/schedules') return ok({ ...schedule, uuid: 'sched-2' }, 201)
    return undefined
  })
}

function stubDownloads() {
  const createObjectURL = vi.fn(() => 'blob:report')
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
  return createObjectURL
}

describe('Super Admin revenue dashboard (Phase 17, group D2)', () => {
  it('shows the summary cards with the previous-period comparison and keeps test data apart', async () => {
    api()
    renderRoute('/admin/analytics/revenue', admin(['analytics.view']))

    expect(await screen.findByRole('heading', { level: 1, name: 'Revenue dashboard' })).toBeInTheDocument()
    const collected = await screen.findByTestId('revenue-card-collected')
    expect(within(collected).getByText('₹12,000.00')).toBeInTheDocument()
    expect(within(collected).getByTestId('compare-collected')).toHaveAttribute('data-direction', 'up')
    expect(within(collected).getByText('Up 20% compared with the previous period')).toBeInTheDocument()
    expect(within(collected).getByText('Previous: ₹10,000.00')).toBeInTheDocument()
    // Gross is the list price; a rise in refunds is shown as a rise, coloured as a warning sign.
    expect(within(screen.getByTestId('revenue-card-gross')).getByText('₹15,000.00')).toBeInTheDocument()
    expect(within(screen.getByTestId('revenue-card-gross')).getByTestId('compare-gross')).toHaveTextContent('+25%')
    expect(within(screen.getByTestId('revenue-card-refunds')).getByText('No previous-period figure to compare')).toBeInTheDocument()
    expect(within(screen.getByTestId('revenue-card-arppu')).getByText('Down 12% compared with the previous period')).toBeInTheDocument()
    expect(within(screen.getByTestId('revenue-card-success')).getByText('80%')).toBeInTheDocument()

    // Test (mock gateway) payments only in their own labelled panel, never in the cards.
    const test = screen.getByTestId('revenue-test-data')
    expect(within(test).getByText('Test / sandbox data')).toBeInTheDocument()
    expect(within(test).getByTestId('figure-test')).toBeInTheDocument()
    expect(within(test).getAllByText('₹1,996.00').length).toBeGreaterThan(0)
    expect(within(screen.getByTestId('revenue-cards')).queryByText('₹1,996.00')).toBeNull()
    expect(within(screen.getByTestId('revenue-by-plan')).getByText('Pro monthly')).toBeInTheDocument()
    expect(within(screen.getByTestId('revenue-by-provider')).getByText('Razorpay')).toBeInTheDocument()
    // No export without analytics.export.
    expect(screen.queryByTestId('export-revenue')).toBeNull()
  })

  it('hides the payment drill-down without payments.view and never asks for it', async () => {
    const fetchMock = api()
    renderRoute('/admin/analytics/revenue', admin(['analytics.view']))
    await screen.findByTestId('revenue-cards')
    expect(screen.queryByTestId('revenue-payments')).toBeNull()
    expect(calls(fetchMock, 'GET', '/admin/analytics/revenue/payments')).toHaveLength(0)
  })

  it('shows the drill-down with masked contacts to payments.view, changes granularity and exports through apiBlob', async () => {
    const createObjectURL = stubDownloads()
    const fetchMock = api(({ path }) => (path === '/admin/analytics/revenue/export' ? ok({ csv: true }) : undefined))
    renderRoute('/admin/analytics/revenue', admin(['analytics.view', 'analytics.export', 'payments.view']))

    const drill = await screen.findByTestId('revenue-payments')
    expect(await within(drill).findByText('Asha Verma')).toBeInTheDocument()
    expect(within(drill).getByText('as***@example.com')).toBeInTheDocument()
    // Phase 17 group B: each row opens the payment detail (payments.view).
    expect(within(drill).getByTestId('revenue-payment-link')).toHaveAttribute('href', '/admin/payments/pay-1')
    expect(calls(fetchMock, 'GET', '/admin/analytics/revenue/payments')[0].url.searchParams.get('test')).toBe('exclude')

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Show revenue by' }), 'month')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/analytics/revenue').at(-1)!.url.searchParams.get('interval')).toBe('month'))

    await userEvent.click(screen.getByTestId('export-revenue'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/analytics/revenue/export')).toHaveLength(1))
    expect(calls(fetchMock, 'GET', '/admin/analytics/revenue/export')[0].url.searchParams.get('section')).toBe('series')
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
  })
})

describe('Super Admin subscription metrics (Phase 17, group D2)', () => {
  it('shows MRR apart from cash and "Not enough data yet" with the reason instead of 0', async () => {
    api()
    renderRoute('/admin/analytics/subscriptions', admin(['analytics.view']))

    const cards = await screen.findByTestId('metrics-cards')
    expect(within(cards).getByText('₹4,500.00')).toBeInTheDocument()
    expect(within(cards).getByText('₹54,000.00')).toBeInTheDocument()
    expect(screen.getByTestId('mrr-note')).toHaveTextContent('Free plans, trials, free launch and complimentary access are never included')

    const ltv = screen.getByTestId('metric-ltv')
    expect(ltv).toHaveAttribute('data-status', 'insufficient_data')
    expect(ltv).toHaveTextContent('Not enough data yet')
    expect(ltv).toHaveTextContent('Less than three months of payment history.')
    expect(ltv).not.toHaveTextContent('₹0')
    expect(screen.getByTestId('metric-free-to-paid')).toHaveTextContent('No advocates registered in the period.')
    expect(screen.getByTestId('metric-subscriber-churn')).toHaveTextContent('12.5%')
    expect(within(screen.getByTestId('metrics-per-user')).getByTestId('figure-estimated')).toBeInTheDocument()
    expect(screen.getByTestId('metrics-basis')).toHaveTextContent('Cancelled and expired counts come from the subscription history.')
    expect(within(screen.getByTestId('metrics-complimentary')).getByText('Counts only — complimentary access is never revenue.')).toBeInTheDocument()
    expect(screen.getByTestId('metrics-formulas')).toHaveTextContent('How these are calculated')
  })
})

describe('Super Admin scheduled reports (Phase 17, D18)', () => {
  it('shows schedules and history, downloads a ready report through apiBlob and labels an unavailable run', async () => {
    const createObjectURL = stubDownloads()
    const fetchMock = api()
    renderRoute('/admin/reports', admin(['reports.view', 'analytics.view']))

    const schedules = await screen.findByTestId('report-schedules')
    expect(await within(schedules).findByText('Weekly revenue')).toBeInTheDocument()
    expect(within(schedules).getByText('Weekly · Mon at 07:00 (Asia/Kolkata)')).toBeInTheDocument()
    // reports.view alone: no write actions.
    expect(screen.queryByTestId('schedule-new')).toBeNull()
    expect(screen.queryByTestId('run-sched-1')).toBeNull()

    const runs = screen.getByTestId('report-runs')
    const history = await within(runs).findByRole('table')
    expect(within(history).getByText('Data not available')).toBeInTheDocument()
    expect(within(runs).getByText('The data for this report is not available yet.')).toBeInTheDocument()
    expect(within(runs).queryByTestId('download-run-2')).toBeNull()

    await userEvent.click(within(runs).getByTestId('download-run-1'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/reports/runs/run-1/download')).toHaveLength(1))
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
  })

  it('creates a schedule: unavailable types disabled, recipients from the admins list, the payload sent', async () => {
    const fetchMock = api()
    renderRoute('/admin/reports', admin(['reports.view', 'reports.edit', 'analytics.view', 'admins.view']))

    await userEvent.click(await screen.findByTestId('schedule-new'))
    const form = await screen.findByTestId('schedule-form')
    const type = within(form).getByTestId('schedule-type')
    expect(within(type).getByRole('option', { name: 'Referral performance — The data for this report is not available yet.' })).toBeDisabled()
    // Without payments.view the payment failures report cannot be chosen either.
    expect(within(type).getByRole('option', { name: 'Payment failures — needs the payments.view permission' })).toBeDisabled()
    expect(within(type).getByRole('option', { name: 'Revenue' })).not.toBeDisabled()

    await userEvent.type(within(form).getByLabelText('Name'), 'Monday revenue')
    await userEvent.click(within(form).getByLabelText('Wednesday'))
    expect(await within(form).findByText('Ravi Kumar')).toBeInTheDocument()
    await userEvent.click(within(form).getByLabelText(/Ravi Kumar/))
    await userEvent.click(within(form).getByLabelText('Gross'))
    await userEvent.selectOptions(within(form).getByLabelText('File format'), 'pdf')
    await userEvent.selectOptions(within(form).getByLabelText('Notification'), 'email')
    expect(within(form).getByText(/Email is sent only when mail is configured/)).toBeInTheDocument()
    expect(within(form).getByText(/Anyone without access to this report when it is delivered is skipped/)).toBeInTheDocument()
    await userEvent.click(within(form).getByTestId('schedule-save'))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/reports/schedules')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/reports/schedules')[0])).toEqual({
      name: 'Monday revenue',
      type: 'revenue',
      frequency: 'weekly',
      days_of_week: [1, 3],
      days_of_month: [],
      run_time: '07:00',
      timezone: 'Asia/Kolkata',
      recipients: ['00000000-0000-4000-8000-000000000001', 'user-2'],
      format: 'pdf',
      metrics: ['period', 'collected_minor', 'net_minor', 'currency'],
      filters: {},
      channel: 'email',
    })
  })

  it('archives only after confirmation and runs a schedule for a chosen period', async () => {
    const fetchMock = api(({ method, path }) => {
      if (method === 'DELETE' && path === '/admin/reports/schedules/sched-1') return ok({ ...schedule, archived: true, active: false })
      if (method === 'POST' && path === '/admin/reports/schedules/sched-1/run') return ok({ ...run, status: 'queued', downloadable: false }, 202)
      return undefined
    })
    renderRoute('/admin/reports', admin(['reports.view', 'reports.edit', 'analytics.view']))

    await userEvent.click(await screen.findByTestId('archive-sched-1'))
    const confirm = await screen.findByRole('dialog', { name: 'Archive “Weekly revenue”?' })
    expect(calls(fetchMock, 'DELETE', '/admin/reports/schedules/sched-1')).toHaveLength(0)
    await userEvent.click(within(confirm).getByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/admin/reports/schedules/sched-1')).toHaveLength(1))

    await userEvent.click(screen.getByTestId('run-sched-1'))
    const runForm = await screen.findByTestId('run-form')
    await userEvent.type(within(runForm).getByLabelText('From'), '2026-11-01')
    await userEvent.type(within(runForm).getByLabelText('To'), '2026-11-30')
    await userEvent.click(within(runForm).getByTestId('run-submit'))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/reports/schedules/sched-1/run')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/reports/schedules/sched-1/run')[0])).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  })

  it('lists the new pages in the business analytics group in the owner order', async () => {
    api(({ path }) => (path === '/admin/expenses' ? ok({ ...paged([]), categories: [], currency: 'INR' }) : undefined))
    renderRoute('/admin/analytics/revenue', admin(['analytics.view', 'reports.view', 'expenses.view']))
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    const group = nav.querySelector('[data-nav-group="analytics"]') as HTMLElement
    const names = within(group)
      .getAllByRole('link')
      .map((link) => link.textContent?.trim())
    expect(names).toEqual(['Revenue dashboard', 'Subscription metrics', 'Feature usage', 'AI usage and costs', 'Business expenses', 'Profitability', 'Scheduled reports'])
  })
})

describe('Hindi', () => {
  it('keeps subscription metrics in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    api()
    await i18n.changeLanguage('hi')
    renderRoute('/admin/analytics/subscriptions', admin(['analytics.view'], 'hi'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Subscription metrics' })).toBeInTheDocument()
    expect((await screen.findAllByText('Monthly recurring revenue (MRR)')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Estimated').length).toBeGreaterThan(0)
  })
})
