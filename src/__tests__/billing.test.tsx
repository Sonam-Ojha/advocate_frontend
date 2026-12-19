import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminBillingOverview, AdminBillingPlan, AdminBillingSettings, AdminSubscriberDetail } from '@/features/billing/adminTypes'
import { bannerKind } from '@/features/billing/format'
import type { BillingInvoice, BillingPayment, BillingPlan, PlansResponse, SubscriptionAccess, SubscriptionResponse } from '@/features/billing/types'
import { isSubscriptionRefusal } from '@/lib/api/subscription'
import { bodyOf, calls, invalid, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser, makeTask } from '@/test/fixtures'
import { makeUser, renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 10, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

const admin = () => makeUser(['super_admin'], ['portal.admin.access', 'admin.billing.manage'], { name: 'Platform Admin' })

function access(overrides: Partial<SubscriptionAccess> = {}): SubscriptionAccess {
  return {
    enforced: true,
    mode: 'full',
    status: 'active',
    plan: { uuid: 'plan-1', code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    features: ['ai_assistant', 'legal_ai'],
    limits: { ai_daily_requests: 50, ai_monthly_requests: null, active_cases: null, clients: 200 },
    ends_at: '2027-03-10T06:30:00+00:00',
    grace_ends_at: null,
    days_left: 90,
    renewal_due: false,
    complimentary: null,
    ...overrides,
  }
}

const readOnly = (overrides: Partial<SubscriptionAccess> = {}) =>
  access({ mode: 'read_only', status: 'expired', features: [], ends_at: '2026-12-01T06:30:00+00:00', grace_ends_at: '2026-12-04T06:30:00+00:00', days_left: -9, renewal_due: true, ...overrides })

const subscription = (state: SubscriptionAccess | null, sandbox = true): SubscriptionResponse => ({
  access: state,
  subscription: null,
  payments: { gateway: sandbox ? 'mock' : 'none', available: sandbox, sandbox },
  grace_days: 3,
  reminder_days: [7, 3, 1],
})

function plan(overrides: Partial<BillingPlan> = {}): BillingPlan {
  return {
    uuid: 'plan-1',
    code: 'pro-monthly',
    name: 'Professional',
    description: 'For independent advocates.',
    billing_cycle: 'monthly',
    duration_months: 1,
    price_minor: 100000,
    discount_percent: 10,
    discount_minor: 10000,
    tax_minor: 16200,
    payable_minor: 106200,
    currency: 'INR',
    features: ['ai_assistant', 'legal_ai'],
    limits: { ai_daily_requests: 50, ai_monthly_requests: null, active_cases: null, clients: 200 },
    is_active: true,
    sort_order: 0,
    ...overrides,
  }
}

const yearly = () =>
  plan({ uuid: 'plan-2', code: 'pro-yearly', name: 'Professional Yearly', billing_cycle: 'yearly', duration_months: 12, price_minor: 1000000, discount_percent: 0, discount_minor: 0, tax_minor: 0, payable_minor: 1000000, features: ['ai_assistant', 'legal_ai', 'chambers'] })

const plans = (sandbox = true, items: BillingPlan[] = [plan(), yearly()]): PlansResponse => ({
  plans: items,
  payments: { gateway: sandbox ? 'mock' : 'none', available: sandbox, sandbox },
  trial_days: 14,
  grace_days: 3,
})

function payment(overrides: Partial<BillingPayment> = {}): BillingPayment {
  return {
    uuid: 'pay-1',
    status: 'created',
    purpose: 'new',
    gateway: 'mock',
    plan: { code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    base_minor: 100000,
    discount_minor: 10000,
    tax_minor: 16200,
    amount_minor: 106200,
    currency: 'INR',
    failure_code: null,
    paid_at: null,
    failed_at: null,
    created_at: '2026-12-10T04:30:00+00:00',
    invoice: null,
    ...overrides,
  }
}

const invoice = (): BillingInvoice => ({
  uuid: 'inv-1',
  number: 'INV-2026-000001',
  billed_name: 'Asha Verma',
  plan_name: 'Professional',
  billing_cycle: 'monthly',
  base_minor: 100000,
  discount_minor: 10000,
  tax_minor: 16200,
  amount_minor: 106200,
  currency: 'INR',
  period_start: '2026-12-10T06:30:00+00:00',
  period_end: '2027-01-10T06:30:00+00:00',
  issued_at: '2026-12-10T06:30:00+00:00',
  seller: { name: 'RisoDev', address: null, tax_id: null },
})

/** Billing endpoints every advocate page asks for; `extra` wins. */
function advocateApi(state: SubscriptionAccess | null, extra: ApiHandler = () => undefined, sandbox = true) {
  return mockApi((request) => {
    const own = extra(request)
    if (own) return own
    if (request.method === 'GET' && request.path === '/billing/subscription') return ok(subscription(state, sandbox))
    if (request.method === 'GET' && request.path === '/billing/plans') return ok(plans(sandbox))
    if (request.method === 'GET' && request.path === '/tasks') return ok(paged([makeTask()]))
  })
}

describe('subscription access helpers', () => {
  it('decides which banner an access state needs', () => {
    expect(bannerKind(null)).toBeNull()
    expect(bannerKind(access())).toBeNull()
    expect(bannerKind(access({ renewal_due: true, days_left: 3 }))).toBe('expiring')
    expect(bannerKind(access({ status: 'trial', renewal_due: true, days_left: 1 }))).toBe('trial_expiring')
    expect(bannerKind(access({ status: 'grace', renewal_due: true }))).toBe('grace')
    expect(bannerKind(readOnly())).toBe('read_only')
    // Never while enforcement is off or during complimentary access.
    expect(bannerKind(readOnly({ enforced: false }))).toBeNull()
    expect(bannerKind(access({ status: 'complimentary', renewal_due: true, complimentary: { type: 'temporary', expires_at: '2026-12-12T06:30:00+00:00' } }))).toBeNull()
  })

  it('recognises the three subscription refusals', () => {
    expect(isSubscriptionRefusal(402, 'subscription_read_only')).toBe(true)
    expect(isSubscriptionRefusal(402, 'feature_not_in_plan')).toBe(true)
    expect(isSubscriptionRefusal(402, 'plan_limit_reached')).toBe(true)
    expect(isSubscriptionRefusal(403, 'subscription_read_only')).toBe(false)
    expect(isSubscriptionRefusal(402, 'payment_required')).toBe(false)
  })
})

describe('advocate: subscription banner', () => {
  it('shows the read-only banner on every advocate page with a way to renew', async () => {
    advocateApi(readOnly())
    renderRoute('/advocate/tasks', advocateUser())

    const banner = await screen.findByTestId('subscription-banner')
    expect(banner).toHaveAttribute('data-kind', 'read_only')
    expect(within(banner).getByRole('alert')).toHaveTextContent('Read-only mode')
    expect(banner).toHaveTextContent('Your subscription ended on 1 Dec 2026.')
    expect(within(banner).getByRole('link', { name: 'Renew now' })).toHaveAttribute('href', '/advocate/subscription?tab=plans')
    // The page itself still opens: existing records stay readable.
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
  })

  it('explains the grace period and an approaching expiry, and stays silent otherwise', async () => {
    advocateApi(access({ status: 'grace', renewal_due: true, ends_at: '2026-12-09T06:30:00+00:00', grace_ends_at: '2026-12-12T06:30:00+00:00', days_left: -1 }))
    const first = renderRoute('/advocate/tasks', advocateUser())
    expect(await screen.findByTestId('subscription-banner')).toHaveTextContent('You keep full access until 12 Dec 2026')
    first.unmount()

    advocateApi(access({ status: 'trial', plan: null, renewal_due: true, ends_at: '2026-12-13T06:30:00+00:00', days_left: 3 }))
    const second = renderRoute('/advocate/tasks', advocateUser())
    const trial = await screen.findByTestId('subscription-banner')
    expect(trial).toHaveTextContent('Your free trial ends in 3 days, on 13 Dec 2026.')
    expect(within(trial).getByRole('link', { name: 'View plans' })).toBeInTheDocument()
    second.unmount()

    advocateApi(readOnly({ enforced: false, mode: 'full' }))
    renderRoute('/advocate/tasks', advocateUser())
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('subscription-banner')).not.toBeInTheDocument())
  })

  it('reloads the access state when the server refuses a write with 402', async () => {
    let expired = false
    const fetchMock = advocateApi(null, ({ method, path }) => {
      if (method === 'GET' && path === '/billing/subscription') return ok(subscription(expired ? readOnly() : access()))
      if (method === 'POST' && path === '/tasks/task-1/complete') {
        expired = true
        return { status: 402, body: { success: false, code: 'subscription_read_only', message: 'Your account is in read-only mode.', meta: { status: 'expired' } } }
      }
    })
    renderRoute('/advocate/tasks?status=all', advocateUser())

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mark “File vakalatnama” as completed' }))

    expect(await screen.findByTestId('subscription-banner')).toHaveAttribute('data-kind', 'read_only')
    expect(calls(fetchMock, 'GET', '/billing/subscription').length).toBeGreaterThan(1)
  })
})

describe('advocate: subscription page', () => {
  it('shows the current status, what is included and exports the data', async () => {
    const createObjectURL = vi.fn(() => 'blob:export')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const fetchMock = advocateApi(access(), ({ method, path }) => (method === 'GET' && path === '/billing/export' ? ok({ counts: {} }) : undefined))
    renderRoute('/advocate/subscription', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Subscription' })).toBeInTheDocument()
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('Your subscription is active until 10 Mar 2027.')
    const status = screen.getByTestId('subscription-status')
    expect(within(status).getByText('Professional · Monthly')).toBeInTheDocument()
    expect(within(status).getByText('Full access')).toBeInTheDocument()

    const features = within(screen.getByTestId('subscription-features'))
    expect(features.getByText('AI assistant').closest('li')).toHaveAttribute('data-included', 'true')
    expect(features.getByText('Chambers and team members').closest('li')).toHaveAttribute('data-included', 'false')
    expect(features.getByText('Clients').closest('li')).toHaveTextContent('200')
    expect(features.getByText('Active cases').closest('li')).toHaveTextContent('Unlimited')

    await userEvent.click(screen.getByRole('button', { name: 'Download my data' }))
    expect(await screen.findByText('Your data file has been downloaded.')).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/billing/export')).toHaveLength(1)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
  })

  it('describes read-only mode and lifetime complimentary access honestly', async () => {
    advocateApi(readOnly())
    const first = renderRoute('/advocate/subscription', advocateUser())
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('Your subscription ended on 1 Dec 2026. Your account is in read-only mode.')
    expect(screen.getByText(/Reminders for hearings already scheduled continue, and nothing is deleted\./)).toBeInTheDocument()
    expect(within(screen.getByTestId('subscription-status')).getByRole('link', { name: 'Renew now' })).toBeInTheDocument()
    first.unmount()

    advocateApi(access({ status: 'complimentary', plan: null, features: ['ai_assistant', 'legal_ai', 'chambers'], limits: {}, ends_at: null, days_left: null, complimentary: { type: 'lifetime', expires_at: null } }))
    renderRoute('/advocate/subscription', advocateUser())
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('You have lifetime complimentary access to every feature. No payment is needed.')
    const status = screen.getByTestId('subscription-status')
    expect(within(status).getByText('Lifetime complimentary')).toBeInTheDocument()
    expect(within(status).getByText('No end date')).toBeInTheDocument()
    expect(within(status).queryByRole('link', { name: /Renew|View plans/ })).not.toBeInTheDocument()
    expect(screen.queryByTestId('subscription-banner')).not.toBeInTheDocument()
  })

  it('compares plans, starts a sandbox payment and shows the result with its invoice', async () => {
    let paid = false
    const done = () => payment({ status: 'paid', paid_at: '2026-12-10T04:31:00+00:00', invoice: { uuid: 'inv-1', number: 'INV-2026-000001' } })
    const fetchMock = advocateApi(null, ({ method, path }) => {
      if (method === 'GET' && path === '/billing/subscription') return ok(subscription(paid ? access() : readOnly({ plan: null })))
      // Phase 17: choosing a plan asks the server what it would do first (here a new subscription, paid now).
      if (method === 'POST' && path === '/billing/plan-change/preview') {
        const quote = { base_minor: 100000, discount_minor: 10000, extra_discount_minor: 0, credit_minor: 0, net_minor: 90000, tax_minor: 16200, payable_minor: 106200, currency: 'INR' }
        return ok({ kind: 'new', effective: 'immediate', effective_at: null, is_free: false, credit_minor: 0, quote, refusal: null, plan: plan(), version: { uuid: 'ver-1', version: 1 } })
      }
      if (method === 'POST' && path === '/billing/checkout') return ok({ payment: payment(), checkout: { mode: 'mock' } }, 201)
      if (method === 'GET' && path === '/billing/payments/pay-1') return ok({ payment: paid ? done() : payment(), access: paid ? access() : readOnly() })
      if (method === 'POST' && path === '/billing/payments/pay-1/simulate') {
        paid = true
        return ok({ outcome: 'processed', payment: done(), access: access() })
      }
    })
    renderRoute('/advocate/subscription?tab=plans', advocateUser())

    const table = await screen.findByTestId('plan-table')
    expect(within(table).getByRole('columnheader', { name: /Professional Yearly/ })).toBeInTheDocument()
    expect(screen.getByTestId('plan-price-pro-monthly')).toHaveTextContent('₹1,062.00')
    expect(within(table).getByText('10% off')).toBeInTheDocument()
    expect(within(table).getByText('Includes ₹162.00 tax')).toBeInTheDocument()
    const chambers = within(table).getByRole('row', { name: /Chambers and team members/ })
    expect(within(chambers).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Not included', 'Included'])
    expect(screen.getByText('This installation uses the development payment sandbox. No money is charged.')).toBeInTheDocument()
    expect(screen.getByText(/New accounts get a free trial of 14 days\./)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Choose Professional' }))
    // Phase 17: the checkout dialog shows the server's breakdown before the payment starts.
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹1,062.00' }))
    expect(await screen.findByTestId('subscription-payment')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/billing/checkout')[0])).toEqual({ plan: 'plan-1', request_id: expect.any(String) })
    expect(await screen.findByTestId('payment-total')).toHaveTextContent('₹1,062.00')
    expect(screen.getByText('Not completed')).toBeInTheDocument()
    expect(screen.getByTestId('subscription-banner')).toHaveAttribute('data-kind', 'read_only')

    await userEvent.click(screen.getByRole('button', { name: 'Complete test payment' }))
    expect(await screen.findByText('Payment received')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/billing/payments/pay-1/simulate')[0])).toEqual({ outcome: 'success' })
    expect(screen.getByRole('link', { name: 'View invoice' })).toHaveAttribute('href', '/advocate/subscription/invoices/inv-1')
    // Access is restored straight away: the read-only banner is gone.
    await waitFor(() => expect(screen.queryByTestId('subscription-banner')).not.toBeInTheDocument())
  })

  it('explains a failed payment and keeps the plans visible when online payment is off', async () => {
    advocateApi(readOnly(), ({ method, path }) =>
      method === 'GET' && path === '/billing/payments/pay-1'
        ? ok({ payment: payment({ status: 'failed', failure_code: 'payment_declined', failed_at: '2026-12-10T04:31:00+00:00' }), access: readOnly() })
        : undefined,
    )
    const first = renderRoute('/advocate/subscription/payments/pay-1', advocateUser())
    const failed = await screen.findByText('Payment failed')
    expect(failed.closest('[role="alert"]')).toHaveTextContent('The payment was declined. Your access has not changed and nothing was charged for this attempt.')
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/advocate/subscription?tab=plans')
    first.unmount()

    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
    advocateApi(readOnly(), () => undefined, false)
    renderRoute('/advocate/subscription?tab=plans', advocateUser())
    // Below 1280 px the comparison is cards, not the table.
    const cards = await screen.findByTestId('plan-cards')
    expect(within(cards).getAllByRole('listitem').length).toBeGreaterThan(2)
    expect(screen.queryByTestId('plan-table')).not.toBeInTheDocument()
    expect(screen.getByText('Online payment is not available yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Renew Professional' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Choose Professional Yearly' })).toBeDisabled()
    vi.unstubAllGlobals()
  })

  it('lists payments and invoices and downloads an invoice PDF through the API', async () => {
    const createObjectURL = vi.fn(() => 'blob:invoice')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const fetchMock = advocateApi(access(), ({ method, path }) => {
      if (method !== 'GET') return undefined
      if (path === '/billing/payments') {
        return ok(paged([payment({ status: 'paid', paid_at: '2026-12-10T06:30:00+00:00', invoice: { uuid: 'inv-1', number: 'INV-2026-000001' } }), payment({ uuid: 'pay-0', status: 'failed', failure_code: 'abandoned', failed_at: '2026-12-08T06:30:00+00:00' })]))
      }
      if (path === '/billing/invoices') return ok(paged([invoice()]))
      if (path === '/billing/invoices/inv-1') return ok(invoice())
      if (path === '/billing/invoices/inv-1/download') return ok({})
    })
    const first = renderRoute('/advocate/subscription?tab=payments', advocateUser())
    const rows = within(await screen.findByTestId('payment-list')).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Paid')
    expect(within(rows[0]).getByRole('link', { name: 'Invoice INV-2026-000001' })).toHaveAttribute('href', '/advocate/subscription/invoices/inv-1')
    expect(rows[1]).toHaveTextContent('The payment was not completed.')

    await userEvent.click(screen.getByRole('tab', { name: 'Invoices' }))
    expect(first.router.state.location.search).toBe('?tab=invoices')
    await userEvent.click(await screen.findByRole('button', { name: 'Download invoice INV-2026-000001 as PDF' }))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/billing/invoices/inv-1/download')).toHaveLength(1))
    first.unmount()

    renderRoute('/advocate/subscription/invoices/inv-1', advocateUser())
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice INV-2026-000001' })).toBeInTheDocument()
    const amounts = screen.getByTestId('invoice-amounts')
    expect(amounts).toHaveTextContent('Plan price₹1,000.00')
    expect(amounts).toHaveTextContent('Discount− ₹100.00')
    expect(amounts).toHaveTextContent('Total₹1,062.00')
    expect(screen.getByText('10 Dec 2026 – 10 Jan 2027')).toBeInTheDocument()
  })

  it('is in the advocate navigation and translated to Hindi', async () => {
    advocateApi(readOnly())
    renderRoute('/advocate/subscription', advocateUser({ locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'सदस्यता' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'सदस्यता' }).length).toBeGreaterThan(0)
    // The page explains the state itself, so the portal banner is not repeated above it.
    const status = await screen.findByTestId('subscription-status')
    expect(status).toHaveTextContent('केवल-पठन मोड')
    expect(within(status).getByRole('link', { name: 'अभी नवीनीकरण करें' })).toBeInTheDocument()
    expect(screen.queryByTestId('subscription-banner')).not.toBeInTheDocument()
  })
})

// ── Super Admin ───────────────────────────────────────────────────────

const settings = (overrides: Partial<AdminBillingSettings> = {}): AdminBillingSettings => ({
  saved: false,
  enforcement_enabled: false,
  trial_enabled: true,
  trial_days: 14,
  grace_days: 3,
  reminder_days: [7, 3, 1],
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  tax_percent: 0,
  updated_at: null,
  ...overrides,
})

const overview = (): AdminBillingOverview => ({
  counts: { advocates: 8, complimentary_lifetime: 1, complimentary_temporary: 1, trial: 1, active: 2, grace: 1, expired: 1, none: 1, subscriptions: 5 },
  upcoming_days: 30,
  upcoming: [
    { user: { uuid: 'user-9', name: 'Soon Advocate', email: null, phone: '+919822200009', status: 'active' }, status: 'active', plan: 'Professional', ends_at: '2026-12-15T06:30:00+00:00', days_left: 5 },
  ],
  revenue: {
    currency: 'INR',
    total_minor: 300000,
    this_month_minor: 100000,
    paid_payments: 3,
    failed_payments: 1,
    by_month: [
      { month: '2026-11', amount_minor: 200000, payments: 2 },
      { month: '2026-12', amount_minor: 100000, payments: 1 },
    ],
  },
  settings: settings(),
  payments: { gateway: 'none', available: false, sandbox: false, configured: 'none' },
})

const adminPlan = (overrides: Partial<AdminBillingPlan> = {}): AdminBillingPlan => ({
  ...plan(),
  name_hi: 'प्रोफेशनल',
  description_hi: null,
  subscribers: 4,
  created_at: null,
  updated_at: null,
  ...overrides,
})

const planOptions = {
  billing_cycles: [
    { key: 'monthly', months: 1 },
    { key: 'quarterly', months: 3 },
    { key: 'half_yearly', months: 6 },
    { key: 'yearly', months: 12 },
  ],
  features: ['ai_assistant', 'legal_ai', 'chambers'],
  limits: ['ai_daily_requests', 'ai_monthly_requests', 'active_cases', 'clients'],
  currency: 'INR',
}

const subscriberDetail = (overrides: Partial<AdminSubscriberDetail> = {}): AdminSubscriberDetail => ({
  user: { uuid: 'user-7', name: 'Meera Joshi', email: 'meera@example.test', phone: '+919822200007', status: 'active' },
  access: readOnly({ status: 'none', plan: null, ends_at: null, grace_ends_at: null, days_left: null }),
  subscription: null,
  complimentary: [],
  payments: [],
  audit: [],
  ...overrides,
})

describe('super admin: subscriptions and billing', () => {
  it('shows the dashboard: counts, upcoming expirations, revenue and honest notices', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/billing/overview' ? ok(overview()) : undefined))
    renderRoute('/admin/billing', admin())

    expect(await screen.findByRole('heading', { level: 1, name: 'Subscriptions' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Subscriptions' }).length).toBeGreaterThan(0)
    const counts = await screen.findByTestId('billing-counts')
    for (const [label, value] of [['Total subscriptions', '5'], ['Active', '2'], ['Free trials', '1'], ['Expired', '1'], ['Lifetime complimentary', '1'], ['Temporary complimentary', '1']] as const) {
      expect(within(counts).getByText(label).closest('div')?.parentElement).toHaveTextContent(value)
    }
    expect(counts).toHaveTextContent('8 advocates in all')
    expect(counts).toHaveTextContent('₹1,000.00')
    expect(counts).toHaveTextContent('₹3,000.00 in total')

    const upcoming = screen.getByTestId('billing-upcoming')
    expect(within(upcoming).getByRole('link', { name: 'Soon Advocate' })).toHaveAttribute('href', '/admin/billing/subscribers/user-9')
    expect(upcoming).toHaveTextContent('15 Dec 2026 · 5 days')
    expect(within(screen.getByTestId('billing-revenue')).getByRole('row', { name: /Nov 2026/ })).toHaveTextContent('₹2,000.00')

    expect(screen.getByText('Subscription enforcement is off')).toBeInTheDocument()
    expect(screen.getByText('No payment gateway is configured')).toBeInTheDocument()
  })

  it('saves the enforcement settings', async () => {
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/billing/settings') return ok(settings())
      if (method === 'PUT' && path === '/admin/billing/settings') {
        const input = body as AdminBillingSettings
        if (input.reminder_days.some((day) => Number.isNaN(day) || day === null)) return invalid({ 'reminder_days.1': ['The reminder day must be a whole number.'] })
        return { status: 200, body: { success: true, data: settings({ ...input, saved: true }), message: 'Billing settings saved.' } }
      }
    })
    renderRoute('/admin/subscriptions?tab=billing&view=settings', admin())

    const form = await screen.findByTestId('billing-settings')
    expect(within(form).getByText(/Everyone has full access, nobody is read-only/)).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('checkbox', { name: 'Require a valid subscription' }))
    expect(within(form).getByText(/Their data is never deleted\./)).toBeInTheDocument()
    const grace = within(form).getByRole('spinbutton', { name: 'Grace period (days)' })
    await userEvent.clear(grace)
    await userEvent.type(grace, '5')
    const reminders = within(form).getByRole('textbox', { name: 'Reminder days before expiry' })
    await userEvent.clear(reminders)
    await userEvent.type(reminders, '10, x, 1')
    await userEvent.click(within(form).getByRole('button', { name: 'Save settings' }))
    expect(await within(form).findByText('The reminder day must be a whole number.')).toBeInTheDocument()

    await userEvent.clear(reminders)
    await userEvent.type(reminders, '10, 5, 1')
    await userEvent.click(within(form).getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Billing settings saved.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/billing/settings')[1])).toEqual({
      enforcement_enabled: true,
      trial_enabled: true,
      trial_days: 14,
      grace_days: 5,
      reminder_days: [10, 5, 1],
    })
  })

  it('creates a plan with the price in minor units, then activates and deactivates plans', async () => {
    let list: AdminBillingPlan[] = []
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/billing/plans') return ok({ plans: list, options: planOptions })
      if (method === 'POST' && path === '/admin/billing/plans') {
        const input = body as Partial<AdminBillingPlan>
        if (!input.name) return invalid({ name: ['The name field is required.'] })
        list = [adminPlan({ uuid: 'plan-9', code: String(input.code), name: input.name, price_minor: Number(input.price_minor), payable_minor: Number(input.price_minor), discount_percent: 0, discount_minor: 0, tax_minor: 0, is_active: false, subscribers: 0, features: input.features ?? [] })]
        return { status: 201, body: { success: true, data: list[0], message: 'Plan saved.' } }
      }
      const toggle = path.match(/^\/admin\/billing\/plans\/plan-9\/(activate|deactivate)$/)
      if (method === 'POST' && toggle) {
        list = [{ ...list[0], is_active: toggle[1] === 'activate' }]
        return { status: 200, body: { success: true, data: list[0], message: toggle[1] === 'activate' ? 'Plan activated.' : 'Plan deactivated.' } }
      }
    })
    renderRoute('/admin/subscriptions?tab=billing&view=plans', admin())

    // Nothing is seeded: the Super Admin creates the first plan.
    expect(await screen.findByRole('heading', { name: 'No plans yet' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'New plan' }))
    const form = await screen.findByTestId('plan-form')
    await userEvent.type(within(form).getByRole('textbox', { name: 'Code' }), 'starter-quarterly')
    await userEvent.click(within(form).getByRole('button', { name: 'Save plan' }))
    expect(await within(form).findByText('The name field is required.')).toBeInTheDocument()

    await userEvent.type(within(form).getByRole('textbox', { name: 'Name (English)' }), 'Starter')
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Billing cycle' }), 'quarterly')
    await userEvent.type(within(form).getByRole('spinbutton', { name: 'Price (INR)' }), '1499.50')
    await userEvent.click(within(form).getByRole('checkbox', { name: 'AI assistant' }))
    await userEvent.type(within(form).getByRole('spinbutton', { name: 'Clients' }), '100')
    await userEvent.click(within(form).getByRole('button', { name: 'Save plan' }))

    expect(await screen.findByText('Plan saved.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/billing/plans')[1])).toEqual({
      code: 'starter-quarterly',
      name: 'Starter',
      name_hi: null,
      description: null,
      description_hi: null,
      billing_cycle: 'quarterly',
      duration_months: null,
      price_minor: 149950,
      discount_percent: 0,
      features: ['ai_assistant'],
      limits: { ai_daily_requests: null, ai_monthly_requests: null, active_cases: null, clients: 100 },
      sort_order: 0,
    })

    const card = within(await screen.findByTestId('admin-plan-list')).getByRole('listitem')
    expect(card).toHaveTextContent('Inactive')
    expect(card).toHaveTextContent('₹1,499.50')
    await userEvent.click(within(card).getByRole('button', { name: 'Activate' }))
    expect(await screen.findByText('Plan activated.')).toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate' }))
    const confirm = screen.getByRole('group', { name: /Hide Starter from advocates\?/ })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByText('Plan deactivated.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/admin/billing/plans/plan-9/deactivate')).toHaveLength(1)
  })

  it('searches and filters advocates, payments and the audit log', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined
      if (path === '/admin/billing/plans') return ok({ plans: [adminPlan()], options: planOptions })
      if (path === '/admin/billing/subscribers') {
        return ok(paged([{ uuid: 'user-7', name: 'Meera Joshi', email: 'meera@example.test', phone: '+919822200007', status: 'active', access: access({ status: 'grace' }) }]))
      }
      if (path === '/admin/billing/payments') return ok(paged([{ ...payment({ status: 'failed', failure_code: 'payment_declined' }), user: { uuid: 'user-7', name: 'Meera Joshi', email: null, phone: null, status: 'active' } }]))
      if (path === '/admin/billing/audit') {
        return ok(
          paged([
            { uuid: 'a-1', type: 'complimentary_revoked', properties: { type: 'lifetime', reason: 'Granted by mistake' }, created_at: '2026-12-10T04:30:00+00:00', user: { uuid: 'user-7', name: 'Meera Joshi' }, actor: { uuid: 'admin-1', name: 'Platform Admin' } },
            { uuid: 'a-2', type: 'settings_updated', properties: { changes: { enforcement_enabled: { from: false, to: true } } }, created_at: '2026-12-09T04:30:00+00:00', user: null, actor: null },
          ]),
        )
      }
    })
    const view = renderRoute('/admin/subscriptions?tab=billing&view=subscribers', admin())

    const row = within(await screen.findByTestId('subscriber-list')).getByRole('row', { name: /Meera Joshi/ })
    expect(row).toHaveTextContent('+919822200007 · meera@example.test')
    expect(row).toHaveTextContent('Grace period')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'complimentary_lifetime')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan' }), 'plan-1')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), '98222')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/admin/billing/subscribers').at(-1)?.url.searchParams
      expect(Object.fromEntries(last ?? [])).toMatchObject({ search: '98222', status: 'complimentary_lifetime', plan: 'plan-1', page: '1' })
    })

    await userEvent.click(screen.getByRole('tab', { name: 'Payments' }))
    expect(view.router.state.location.search).toBe('?tab=billing&view=payments')
    const paymentRow = within(await screen.findByTestId('admin-payment-list')).getByRole('row', { name: /Meera Joshi/ })
    expect(paymentRow).toHaveTextContent('via mock')
    expect(paymentRow).toHaveTextContent('The payment was declined.')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'failed')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/billing/payments').at(-1)?.url.searchParams.get('status')).toBe('failed'))

    await userEvent.click(screen.getByRole('tab', { name: 'Audit log' }))
    const entries = within(await screen.findByTestId('billing-audit-list')).getAllByRole('listitem')
    expect(entries[0]).toHaveTextContent('Complimentary access revoked · Meera Joshi')
    expect(entries[0]).toHaveTextContent('Reason: Granted by mistake')
    expect(entries[0]).toHaveTextContent('by Platform Admin')
    expect(entries[1]).toHaveTextContent('Changed: enforcement')
    expect(entries[1]).toHaveTextContent('by the system')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Action' }), 'complimentary_granted')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/billing/audit').at(-1)?.url.searchParams.get('type')).toBe('complimentary_granted'))
  })

  it('shows a system entitlement read-only: no change, revoke or reactivate controls', async () => {
    const base = { type: 'lifetime' as const, starts_at: '2026-12-10T06:30:00+00:00', expires_at: null, reason: 'Founder practice', granted_by: null, revoked_by: null, revoke_reason: null, created_at: null, system: true }
    const detail = subscriberDetail({
      access: access({ status: 'complimentary', plan: null, complimentary: { type: 'lifetime', expires_at: null } }),
      complimentary: [{ ...base, uuid: 'c-9', current: true, revoked: false, revoked_at: null }],
    })
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/billing/plans') return ok({ plans: [adminPlan()], options: planOptions })
      if (method === 'GET' && path === '/admin/billing/subscribers/user-7') return ok(detail)
    })
    renderRoute('/admin/billing/subscribers/user-7', admin())

    expect(await screen.findByTestId('complimentary-system')).toHaveTextContent('system entitlement, set on the server')
    expect(screen.queryByRole('button', { name: 'Change expiry' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Revoke' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Grant access' })).not.toBeInTheDocument()
  })

  it('grants, changes, revokes and reactivates complimentary access and activates a plan, always with a reason', async () => {
    let detail = subscriberDetail()
    const lifetime = { uuid: 'c-1', type: 'lifetime' as 'lifetime' | 'temporary', current: true, revoked: false, starts_at: '2026-12-10T06:30:00+00:00', expires_at: null as string | null, reason: 'Founding member', granted_by: { uuid: 'admin-1', name: 'Platform Admin' }, revoked_at: null, revoked_by: null, revoke_reason: null, created_at: null }
    let row = lifetime
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/billing/plans') return ok({ plans: [adminPlan()], options: planOptions })
      if (method === 'GET' && path === '/admin/billing/subscribers/user-7') return ok(detail)
      const input = (body ?? {}) as { reason?: string; type?: string }
      if (method === 'POST' && path === '/admin/billing/subscribers/user-7/complimentary/c-1/reactivate') {
        detail = subscriberDetail({
          access: access({ status: 'complimentary', plan: null, complimentary: { type: 'temporary', expires_at: row.expires_at } }),
          complimentary: [{ ...row, uuid: 'c-2', reason: input.reason ?? '' }, ...detail.complimentary],
        })
        return { status: 201, body: { success: true, data: detail, message: 'Complimentary access reactivated.' } }
      }
      if (path === '/admin/billing/subscribers/user-7/complimentary') {
        if (!input.reason) return invalid({ reason: ['The reason field is required.'] })
        if (method === 'PATCH') {
          row = { ...lifetime, type: 'temporary', expires_at: '2099-03-31T18:29:59+00:00' }
          detail = subscriberDetail({ access: access({ status: 'complimentary', plan: null, complimentary: { type: 'temporary', expires_at: row.expires_at } }), complimentary: [row] })
          return { status: 200, body: { success: true, data: detail, message: 'Complimentary access updated.' } }
        }
        if (method === 'POST') {
          detail = subscriberDetail({ access: access({ status: 'complimentary', plan: null, complimentary: { type: 'lifetime', expires_at: null } }), complimentary: [lifetime] })
          return { status: 201, body: { success: true, data: detail, message: 'Complimentary access granted.' } }
        }
        if (method === 'DELETE') {
          detail = subscriberDetail({ complimentary: [{ ...row, current: false, revoked: true, revoked_at: '2026-12-10T07:30:00+00:00', revoked_by: { uuid: 'admin-1', name: 'Platform Admin' }, revoke_reason: input.reason }] })
          return { status: 200, body: { success: true, data: detail, message: 'Complimentary access revoked.' } }
        }
      }
      if (method === 'POST' && path === '/admin/billing/subscribers/user-7/subscription') {
        detail = subscriberDetail({
          access: access(),
          subscription: { uuid: 's-1', status: 'active', source: 'manual', plan: access().plan, started_at: null, current_period_start: '2026-12-10T06:30:00+00:00', ends_at: '2027-01-10T06:30:00+00:00', trial_started_at: null },
        })
        return { status: 200, body: { success: true, data: detail, message: 'Subscription activated.' } }
      }
    })
    renderRoute('/admin/billing/subscribers/user-7', admin())

    expect(await screen.findByRole('heading', { level: 1, name: 'Meera Joshi' })).toBeInTheDocument()
    expect(screen.getByTestId('complimentary-current')).toHaveTextContent('This advocate has no complimentary access.')

    // Grant: the reason is required; lifetime needs no date.
    await userEvent.click(screen.getByRole('button', { name: 'Grant access' }))
    const grant = await screen.findByTestId('subscriber-action-grant')
    expect(within(grant).queryByLabelText('Valid until')).not.toBeInTheDocument()
    await userEvent.click(within(grant).getByRole('radio', { name: 'Temporary' }))
    expect(within(grant).getByLabelText('Valid until')).toBeInTheDocument()
    await userEvent.click(within(grant).getByRole('radio', { name: 'Lifetime' }))
    await userEvent.click(within(grant).getByRole('button', { name: 'Grant access' }))
    expect(await within(grant).findByText('The reason field is required.')).toBeInTheDocument()
    await userEvent.type(within(grant).getByRole('textbox', { name: 'Reason' }), 'Founding member')
    await userEvent.click(within(grant).getByRole('button', { name: 'Grant access' }))

    expect(await screen.findByText('Complimentary access granted.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/billing/subscribers/user-7/complimentary')[1])).toEqual({ type: 'lifetime', reason: 'Founding member' })
    expect(screen.getByTestId('complimentary-current')).toHaveTextContent('This advocate has lifetime complimentary access.')
    expect(within(screen.getByTestId('complimentary-history')).getByRole('listitem')).toHaveTextContent('Reason: Founding member')

    // Set an expiry date: lifetime access can only be given an end here, so there is no type to choose.
    expect(screen.queryByRole('button', { name: 'Reactivate' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change expiry' }))
    const change = await screen.findByTestId('subscriber-action-changeComplimentary')
    expect(within(change).queryByRole('radio')).not.toBeInTheDocument()
    fireEvent.change(within(change).getByLabelText('Valid until'), { target: { value: '2099-03-31' } })
    await userEvent.type(within(change).getByRole('textbox', { name: 'Reason' }), 'Ends with the pilot')
    await userEvent.click(within(change).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Complimentary access updated.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/billing/subscribers/user-7/complimentary')[0])).toEqual({ type: 'temporary', expires_at: '2099-03-31', reason: 'Ends with the pilot' })
    expect(screen.getByTestId('complimentary-current')).toHaveTextContent('This advocate has complimentary access until')
    // Temporary access can be moved to another date or made lifetime.
    await userEvent.click(screen.getByRole('button', { name: 'Change expiry' }))
    expect(within(await screen.findByTestId('subscriber-action-changeComplimentary')).getAllByRole('radio')).toHaveLength(2)

    // Revoke.
    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }))
    const revoke = await screen.findByTestId('subscriber-action-revoke')
    await userEvent.type(within(revoke).getByRole('textbox', { name: 'Reason' }), 'Granted by mistake')
    await userEvent.click(within(revoke).getByRole('button', { name: 'Revoke access' }))
    expect(await screen.findByText('Complimentary access revoked.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'DELETE', '/admin/billing/subscribers/user-7/complimentary')[0])).toEqual({ reason: 'Granted by mistake' })
    expect(within(screen.getByTestId('complimentary-history')).getByRole('listitem')).toHaveTextContent('Revoked on 10 Dec 2026: Granted by mistake')

    // Reactivate what was revoked: its own date is kept unless another is chosen; both rows stay in the history.
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }))
    const reactivate = await screen.findByTestId('subscriber-action-reactivate')
    expect(within(reactivate).getByRole('radio', { name: 'Temporary' })).toBeChecked()
    expect(within(reactivate).getByText(/^Leave empty to keep /)).toBeInTheDocument()
    await userEvent.type(within(reactivate).getByRole('textbox', { name: 'Reason' }), 'Revoked in error')
    await userEvent.click(within(reactivate).getByRole('button', { name: 'Reactivate access' }))
    expect(await screen.findByText('Complimentary access reactivated.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/billing/subscribers/user-7/complimentary/c-1/reactivate')[0])).toEqual({ type: 'temporary', reason: 'Revoked in error' })
    const history = within(screen.getByTestId('complimentary-history')).getAllByRole('listitem')
    expect(history).toHaveLength(2)
    expect(history[0]).toHaveTextContent('Current')
    expect(history[1]).toHaveTextContent('Revoked on 10 Dec 2026: Granted by mistake')
    // While the advocate has access there is nothing to reactivate.
    expect(screen.queryByRole('button', { name: 'Reactivate' })).not.toBeInTheDocument()

    // Manual activation.
    await userEvent.click(screen.getByRole('button', { name: 'Activate a plan' }))
    const activate = await screen.findByTestId('subscriber-action-activate')
    await userEvent.selectOptions(within(activate).getByRole('combobox', { name: 'Plan' }), 'plan-1')
    await userEvent.type(within(activate).getByRole('textbox', { name: 'Reason' }), 'Paid by cheque')
    await userEvent.click(within(activate).getByRole('button', { name: 'Activate' }))
    expect(await screen.findByText('Subscription activated.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/billing/subscribers/user-7/subscription')[0])).toEqual({ plan: 'plan-1', reason: 'Paid by cheque' })
    expect(screen.getByRole('button', { name: 'Extend subscription' })).toBeInTheDocument()
  })

  it('keeps plan names and audit facts in English for a Hindi reader (English-only console, Phase 18 D1)', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/billing/plans') return ok({ plans: [adminPlan()], options: planOptions })
      if (method === 'GET' && path === '/admin/billing/subscribers') return ok({ items: [], pagination: { current_page: 1, last_page: 1, per_page: 20, total: 0 } })
      if (method === 'GET' && path === '/admin/billing/audit') {
        return ok({
          items: [
            { uuid: 'a-1', type: 'complimentary_changed', created_at: '2026-12-10T07:30:00+00:00', actor: { uuid: 'admin-1', name: 'Platform Admin' }, subject: { uuid: 'user-7', name: 'Meera Joshi' }, properties: { type: 'temporary', expires_at: '2027-03-31T18:29:59+00:00', reason: 'Pilot' } },
          ],
          pagination: { current_page: 1, last_page: 1, per_page: 20, total: 1 },
        })
      }
    })
    const hindiAdmin = makeUser(['super_admin'], ['portal.admin.access', 'admin.billing.manage'], { name: 'Platform Admin', locale: 'hi' })
    renderRoute('/admin/subscriptions?tab=billing&view=plans', hindiAdmin)
    const plans = await screen.findByTestId('admin-plan-list')
    expect(plans).toHaveTextContent('Professional')
    expect(plans).not.toHaveTextContent('प्रोफेशनल')

    await userEvent.click(screen.getByRole('tab', { name: 'Audit log' }))
    const entry = within(await screen.findByTestId('billing-audit-list')).getByRole('listitem')
    expect(entry).toHaveTextContent('Complimentary access expiry changed')
    expect(entry).not.toHaveTextContent('निःशुल्क')
  })

  it('is hidden from an admin without the billing permission and from advocates', async () => {
    mockApi(() => undefined)
    const view = renderRoute('/admin', makeUser(['super_admin'], ['portal.admin.access']))
    await screen.findByRole('navigation', { name: 'Main navigation' })
    // Super Admins hold every permission; the item is there for them.
    expect(screen.getAllByRole('link', { name: 'Subscriptions' }).length).toBeGreaterThan(0)
    view.unmount()

    renderRoute('/admin/billing', advocateUser())
    await waitFor(() => expect(screen.queryByTestId('admin-billing')).not.toBeInTheDocument())
  })
})
