import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RevenuePayment, RevenueReport, RevenueTotals } from '@/features/admin/revenue/types'
import i18n from '@/lib/i18n'
import { calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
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

function api(extra?: ApiHandler) {
  return mockApi((request) => {
    const answer = extra?.(request)
    if (answer) return answer
    const { method, path } = request
    if (method === 'GET' && path === '/admin/analytics/revenue') return ok(revenue())
    if (method === 'GET' && path === '/admin/analytics/revenue/payments') return ok(paged([payment], 1, 1, 20))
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

describe('Hindi', () => {
  it('keeps the revenue dashboard in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    api()
    await i18n.changeLanguage('hi')
    renderRoute('/admin/analytics/revenue', admin(['analytics.view'], 'hi'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Revenue dashboard' })).toBeInTheDocument()
  })
})
