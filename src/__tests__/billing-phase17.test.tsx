import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bannerKind } from '@/features/billing/format'
import type {
  BillingInvoice,
  BillingPayment,
  BillingPlan,
  PlanChangePreview,
  PlansResponse,
  PriceQuote,
  SubscriptionAccess,
  SubscriptionResponse,
  UsageResponse,
} from '@/features/billing/types'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser, makeTask } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 10, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Viewport width for `useMediaQuery` (min-width / max-width queries). */
function viewport(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    const max = /max-width:\s*(\d+)px/.exec(query)
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]))
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }
  })
}

function access(overrides: Partial<SubscriptionAccess> = {}): SubscriptionAccess {
  return {
    enforced: true,
    mode: 'full',
    status: 'active',
    plan: { uuid: 'plan-pro', code: 'pro', name: 'Professional', billing_cycle: 'monthly' },
    features: ['ai_assistant', 'legal_ai'],
    limits: { ai_daily_requests: 50, active_cases: null, clients: 200 },
    ends_at: '2027-01-10T06:30:00+00:00',
    grace_ends_at: null,
    days_left: 31,
    renewal_due: false,
    complimentary: null,
    cancel_at_period_end: false,
    scheduled_change: null,
    free_launch: null,
    ...overrides,
  }
}

const subscription = (state: SubscriptionAccess | null, sandbox = true): SubscriptionResponse => ({
  access: state,
  subscription: null,
  payments: { gateway: sandbox ? 'mock' : 'razorpay', available: true, sandbox },
  grace_days: 3,
  reminder_days: [7, 3, 1],
})

function plan(overrides: Partial<BillingPlan> = {}): BillingPlan {
  return {
    uuid: 'plan-pro',
    code: 'pro',
    name: 'Professional',
    description: null,
    billing_cycle: 'monthly',
    duration_months: 1,
    price_minor: 100000,
    discount_percent: 0,
    discount_minor: 0,
    tax_minor: 18000,
    payable_minor: 118000,
    currency: 'INR',
    features: ['ai_assistant', 'legal_ai'],
    limits: { ai_daily_requests: 50, clients: 200, storage_mb: 2048 },
    is_active: true,
    sort_order: 0,
    is_free: false,
    is_recommended: false,
    visibility: 'public',
    promo_label: null,
    trial_eligible: false,
    trial_days: null,
    ...overrides,
  }
}

const premium = () =>
  plan({ uuid: 'plan-prem', code: 'prem', name: 'Premium', price_minor: 200000, tax_minor: 36000, payable_minor: 236000, is_recommended: true, promo_label: 'Launch offer', features: ['ai_assistant', 'legal_ai', 'chambers'], limits: { ai_daily_requests: null, clients: null, storage_mb: 10240 } })
const basic = () => plan({ uuid: 'plan-basic', code: 'basic', name: 'Basic', price_minor: 0, tax_minor: 0, payable_minor: 0, is_free: true, features: ['ai_assistant'], limits: { ai_daily_requests: 5, clients: 20, storage_mb: 200 } })
const yearly = () => plan({ uuid: 'plan-year', code: 'pro-year', name: 'Professional Yearly', billing_cycle: 'yearly', duration_months: 12, price_minor: 1000000, tax_minor: 180000, payable_minor: 1180000 })

const plansResponse = (overrides: Partial<PlansResponse> = {}): PlansResponse => ({
  plans: [basic(), plan(), premium()],
  payments: { gateway: 'mock', available: true, sandbox: true },
  trial_days: 0,
  grace_days: 3,
  plans_visible: true,
  purchases_enabled: true,
  free_launch: false,
  ...overrides,
})

const quote = (overrides: Partial<PriceQuote> = {}): PriceQuote => ({
  base_minor: 200000,
  discount_minor: 0,
  extra_discount_minor: 0,
  credit_minor: 50000,
  net_minor: 150000,
  tax_minor: 27000,
  payable_minor: 177000,
  currency: 'INR',
  ...overrides,
})

const preview = (overrides: Partial<PlanChangePreview> = {}): PlanChangePreview => ({
  kind: 'upgrade',
  effective: 'immediate',
  effective_at: null,
  is_free: false,
  credit_minor: 50000,
  quote: quote(),
  refusal: null,
  plan: premium(),
  version: { uuid: 'ver-1', version: 1 },
  ...overrides,
})

function payment(overrides: Partial<BillingPayment> = {}): BillingPayment {
  return {
    uuid: 'pay-1',
    status: 'created',
    purpose: 'upgrade',
    gateway: 'mock',
    plan: { code: 'prem', name: 'Premium', billing_cycle: 'monthly' },
    base_minor: 200000,
    discount_minor: 70000,
    tax_minor: 23400,
    amount_minor: 153400,
    currency: 'INR',
    failure_code: null,
    paid_at: null,
    failed_at: null,
    created_at: '2026-12-10T04:30:00+00:00',
    invoice: null,
    coupon: { code: 'WELCOME20', discount_minor: 20000 },
    credit_minor: 50000,
    refunded_minor: 0,
    refund_status: 'none',
    cancelled_at: null,
    can_cancel: true,
    ...overrides,
  }
}

const receipt = (overrides: Partial<BillingInvoice> = {}): BillingInvoice => ({
  uuid: 'inv-1',
  number: 'RCP-2026-000001',
  billed_name: 'Asha Verma',
  plan_name: 'Professional',
  billing_cycle: 'monthly',
  base_minor: 100000,
  discount_minor: 0,
  tax_minor: 0,
  amount_minor: 100000,
  currency: 'INR',
  period_start: '2026-12-10T06:30:00+00:00',
  period_end: '2027-01-10T06:30:00+00:00',
  issued_at: '2026-12-10T06:30:00+00:00',
  seller: { name: 'RisoDev', address: null, tax_id: null },
  title: 'invoice_receipt',
  is_tax_invoice: false,
  coupon_code: null,
  tax_label: null,
  tax_percent: null,
  payment_status: 'paid',
  transaction_reference: 'pay_TEST123',
  credit_notes: [],
  ...overrides,
})

const usage = (): UsageResponse => ({
  usage: {
    ai_daily_requests: { used: 45, limit: 50, remaining: 5 },
    ai_monthly_requests: { used: 300, limit: null, remaining: null },
    ai_monthly_tokens: { used: 120000, limit: null, remaining: null },
    active_cases: { used: 12, limit: null, remaining: null },
    clients: { used: 40, limit: 200, remaining: 160 },
    storage_mb: { used: 512, limit: 2048, remaining: 1536 },
    upload_mb: { used: null, limit: 25, remaining: null },
  },
  features: ['ai_assistant', 'legal_ai'],
  status: 'active',
  enforced: true,
})

/** Billing endpoints every advocate page asks for; `extra` wins. */
function api(state: SubscriptionAccess | null, extra: ApiHandler = () => undefined, plans: PlansResponse = plansResponse(), sandbox = true) {
  return mockApi((request) => {
    const own = extra(request)
    if (own) return own
    const { method, path } = request
    if (method === 'GET' && path === '/billing/subscription') return ok(subscription(state, sandbox))
    if (method === 'GET' && path === '/billing/plans') return ok(plans)
    if (method === 'GET' && path === '/billing/plan-invitations') return ok({ items: [] })
    if (method === 'GET' && path === '/billing/usage') return ok(usage())
    if (method === 'GET' && path === '/billing/refunds') return ok(paged([]))
    if (method === 'GET' && path === '/tasks') return ok(paged([makeTask()]))
  })
}

describe('Phase 17 banner rules', () => {
  it('adds suspension, cancellation and the free launch notice without false urgency', () => {
    expect(bannerKind(access({ status: 'suspended', mode: 'read_only' }))).toBe('suspended')
    expect(bannerKind(access({ cancel_at_period_end: true }))).toBeNull()
    expect(bannerKind(access({ cancel_at_period_end: true, renewal_due: true, days_left: 3 }))).toBe('cancelling')
    expect(bannerKind(access({ status: 'free_launch', enforced: false, free_launch: { paid_mode_starts_at: null }, renewal_due: false }))).toBeNull()
    expect(bannerKind(access({ status: 'free_launch', free_launch: { paid_mode_starts_at: '2027-02-01T00:00:00+05:30' }, renewal_due: false }))).toBeNull()
    expect(bannerKind(access({ status: 'free_launch', free_launch: { paid_mode_starts_at: '2027-01-01T00:00:00+05:30' }, renewal_due: true }))).toBe('free_launch_ending')
    expect(bannerKind(access({ status: 'cancelled', mode: 'read_only' }))).toBe('read_only')
  })

  it('tells about the paid-mode date in advance on other advocate pages', async () => {
    api(access({ status: 'free_launch', plan: null, enforced: false, ends_at: '2027-01-01T00:00:00+05:30', days_left: 22, renewal_due: true, free_launch: { paid_mode_starts_at: '2027-01-01T00:00:00+05:30' } }))
    renderRoute('/advocate/tasks', advocateUser())
    const banner = await screen.findByTestId('subscription-banner')
    expect(banner).toHaveAttribute('data-kind', 'free_launch_ending')
    expect(banner).toHaveTextContent('Free launch ends on 1 Jan 2027. After that, paid features need a plan. Nothing is charged automatically.')
    expect(within(banner).queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('advocate subscription: status', () => {
  it('explains free launch and hides every purchase button', async () => {
    const free = access({ status: 'free_launch', plan: null, ends_at: null, days_left: null, free_launch: { paid_mode_starts_at: null } })
    const fetchMock = api(free, () => undefined, plansResponse({ purchases_enabled: false, free_launch: true }))
    const first = renderRoute('/advocate/subscription', advocateUser())
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('Free launch is on: you have access without any payment. No payment is needed now.')
    expect(screen.queryByRole('button', { name: /Cancel subscription|free trial/ })).not.toBeInTheDocument()
    first.unmount()

    renderRoute('/advocate/subscription?tab=plans', advocateUser())
    expect(await screen.findByText('No payment is needed now')).toBeInTheDocument()
    expect(screen.getByTestId('plan-table')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Choose|Renew|Activate|Pay/ })).not.toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/billing/checkout')).toHaveLength(0)
  })

  it('shows complimentary access with its plan entitlement', async () => {
    api(
      access({
        status: 'complimentary',
        plan: { uuid: 'plan-prem', code: 'prem', name: 'Premium', billing_cycle: 'monthly' },
        ends_at: '2027-06-30T18:29:59+00:00',
        complimentary: { type: 'temporary', expires_at: '2027-06-30T18:29:59+00:00', plan: { uuid: 'plan-prem', code: 'prem', name: 'Premium' } },
      }),
    )
    renderRoute('/advocate/subscription', advocateUser())
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent(
      'You have complimentary access with the features of the Premium plan until 30 Jun 2027. No payment is needed during this time.',
    )
    const status = screen.getByTestId('subscription-status')
    expect(within(status).getByText('Temporary complimentary')).toBeInTheDocument()
    expect(within(status).getByText('Features of plan')).toBeInTheDocument()
    expect(within(status).queryByRole('button', { name: 'Cancel subscription' })).not.toBeInTheDocument()
  })

  it('cancels at the period end after an honest dialog, then undoes it', async () => {
    let cancelled = false
    const fetchMock = api(null, ({ method, path }) => {
      if (method === 'GET' && path === '/billing/subscription') return ok(subscription(access({ cancel_at_period_end: cancelled })))
      if (path === '/billing/cancel') {
        cancelled = method === 'POST'
        return ok({ access: access({ cancel_at_period_end: cancelled }), subscription: null })
      }
    })
    renderRoute('/advocate/subscription', advocateUser())
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('It does not renew or charge you automatically')

    await userEvent.click(screen.getByRole('button', { name: 'Cancel subscription' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel your subscription?' })
    const text = within(dialog).getByTestId('cancel-explanation')
    expect(text).toHaveTextContent('You keep full access until 10 Jan 2027, the end of the period you have paid for.')
    expect(text).toHaveTextContent('Nothing is refunded automatically.')
    expect(text).toHaveTextContent('None of your cases, clients, documents or other records are deleted.')
    // The safe choice keeps the subscription.
    expect(within(dialog).getByRole('button', { name: 'Keep subscription' })).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel subscription' }))
    expect(await screen.findByTestId('cancel-scheduled')).toHaveTextContent('Your subscription will not renew. You keep full access until 10 Jan 2027.')
    expect(calls(fetchMock, 'POST', '/billing/cancel')).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Undo cancellation' }))
    await waitFor(() => expect(screen.queryByTestId('cancel-scheduled')).not.toBeInTheDocument())
    expect(calls(fetchMock, 'DELETE', '/billing/cancel')).toHaveLength(1)
  })
})

describe('advocate subscription: usage', () => {
  it('shows used, limit and remaining, unlimited limits and the upgrade link near a limit', async () => {
    api(access())
    renderRoute('/advocate/subscription?tab=usage', advocateUser())
    const panel = await screen.findByTestId('usage-panel')
    expect(within(panel).getByTestId('usage-ai_monthly_requests')).toHaveTextContent('300 used · Unlimited')
    expect(within(panel).getByTestId('usage-active_cases')).toHaveTextContent('Unlimited')
    expect(within(panel).queryByRole('progressbar', { name: /Active cases/ })).not.toBeInTheDocument()

    const daily = within(panel).getByRole('progressbar', { name: 'AI questions per day: 45 of 50 used' })
    expect(daily).toHaveAttribute('aria-valuenow', '45')
    expect(daily).toHaveAttribute('aria-valuemax', '50')
    expect(within(panel).getByTestId('usage-ai_daily_requests')).toHaveTextContent('Near the limit')
    expect(within(panel).getByTestId('usage-storage_mb')).toHaveTextContent('512 MB of 2,048 MB used')
    expect(within(panel).getByTestId('usage-upload_mb')).toHaveTextContent('25 MB')
    expect(within(panel).getByRole('link', { name: 'Compare plans' })).toHaveAttribute('href', '/advocate/subscription?tab=plans')
  })
})

describe('advocate subscription: plans and checkout', () => {
  it('uses the table at 1280 px and cards at 768 and 375 px, with recommended and promo labels', async () => {
    for (const [width, table] of [
      [1280, true],
      [768, false],
      [375, false],
    ] as const) {
      viewport(width)
      api(access())
      const view = renderRoute('/advocate/subscription?tab=plans', advocateUser())
      expect(await screen.findByTestId(table ? 'plan-table' : 'plan-cards')).toBeInTheDocument()
      expect(screen.queryByTestId(table ? 'plan-cards' : 'plan-table')).not.toBeInTheDocument()
      expect(screen.getAllByText('Recommended').length).toBeGreaterThan(0)
      expect(screen.getAllByText('Launch offer').length).toBeGreaterThan(0)
      expect(screen.getByTestId('plan-price-basic')).toHaveTextContent('Free')
      view.unmount()
    }
  })

  it('groups plans by billing duration when there are several', async () => {
    viewport(1280)
    api(access(), () => undefined, plansResponse({ plans: [plan(), yearly()] }))
    renderRoute('/advocate/subscription?tab=plans', advocateUser())
    const table = await screen.findByTestId('plan-table')
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Billing duration' }), 'yearly')
    expect(within(screen.getByTestId('plan-table')).getAllByRole('columnheader')).toHaveLength(2)
    expect(within(screen.getByTestId('plan-table')).getByRole('columnheader', { name: /Professional Yearly/ })).toBeInTheDocument()
  })

  it('shows the full quote with coupon and credit, and reuses the request_id on retry', async () => {
    viewport(1280)
    let attempts = 0
    const fetchMock = api(access(), ({ method, path, body }) => {
      if (method === 'POST' && path === '/billing/plan-change/preview') return ok(preview())
      if (method === 'POST' && path === '/billing/quote') {
        if ((body as { coupon?: string }).coupon === 'BAD') {
          return { status: 422, body: { success: false, code: 'coupon_expired', message: 'This coupon has expired.' } }
        }
        return ok({ plan: { uuid: 'plan-prem', code: 'prem', name: 'Premium' }, kind: 'upgrade', is_free: false, coupon: { code: 'WELCOME20', type: 'fixed', value: 20000, discount_minor: 20000 }, quote: quote({ extra_discount_minor: 20000, net_minor: 130000, tax_minor: 23400, payable_minor: 153400 }) })
      }
      if (method === 'POST' && path === '/billing/checkout') {
        attempts += 1
        if (attempts === 1) return { status: 503, body: { success: false, code: 'gateway_unavailable', message: 'The payment provider is not available right now.' } }
        return ok({ payment: payment(), checkout: { mode: 'mock' }, reused: false }, 201)
      }
      if (method === 'GET' && path === '/billing/payments/pay-1') return ok({ payment: payment(), access: access() })
    })
    renderRoute('/advocate/subscription?tab=plans', advocateUser())
    await userEvent.click(await screen.findByRole('button', { name: 'Choose Premium' }))

    const dialog = await screen.findByRole('dialog', { name: 'Upgrade to Premium' })
    const breakdown = within(dialog).getByTestId('quote-breakdown')
    expect(breakdown).toHaveTextContent('Plan price₹2,000.00')
    expect(breakdown).toHaveTextContent('Credit for unused time− ₹500.00')
    expect(breakdown).toHaveTextContent('Tax₹270.00')
    expect(within(dialog).getByTestId('quote-payable')).toHaveTextContent('₹1,770.00')

    // A refused coupon is explained by the server; nothing changes.
    await userEvent.type(within(dialog).getByLabelText('Coupon code'), 'BAD')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))
    expect(await within(dialog).findByText('This coupon has expired.')).toBeInTheDocument()
    const firstId = within(dialog).getByTestId('checkout-dialog').getAttribute('data-request-id')

    await userEvent.clear(within(dialog).getByLabelText('Coupon code'))
    await userEvent.type(within(dialog).getByLabelText('Coupon code'), 'welcome20')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))
    expect(await within(dialog).findByRole('button', { name: 'Remove coupon' })).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/billing/quote')[1])).toEqual({ plan: 'plan-prem', coupon: 'welcome20' })
    const withCoupon = within(dialog).getByTestId('quote-breakdown')
    expect(withCoupon).toHaveTextContent('Coupon WELCOME20− ₹200.00')
    expect(within(dialog).getByTestId('quote-payable')).toHaveTextContent('₹1,534.00')
    // A different coupon is a different attempt: a new request_id.
    const couponId = within(dialog).getByTestId('checkout-dialog').getAttribute('data-request-id')
    expect(couponId).not.toEqual(firstId)

    await userEvent.click(within(dialog).getByRole('button', { name: 'Pay ₹1,534.00' }))
    expect(await within(dialog).findByText(/The payment provider is not available right now\./)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('subscription-payment')).toBeInTheDocument()

    const sent = calls(fetchMock, 'POST', '/billing/checkout').map(bodyOf)
    expect(sent).toHaveLength(2)
    expect(sent[0]).toEqual({ plan: 'plan-prem', request_id: couponId, coupon: 'WELCOME20' })
    expect(sent[1].request_id).toEqual(sent[0].request_id)
  })

  it('schedules a downgrade for the period end after confirmation and lets it be kept', async () => {
    viewport(1280)
    let scheduled = false
    const change = { plan: { uuid: 'plan-basic', code: 'basic', name: 'Basic' }, at: '2027-01-10T06:30:00+00:00' }
    const current = () => access({ plan: { uuid: 'plan-prem', code: 'prem', name: 'Premium', billing_cycle: 'monthly' }, scheduled_change: scheduled ? change : null })
    const fetchMock = api(null, ({ method, path }) => {
      if (method === 'GET' && path === '/billing/subscription') return ok(subscription(current()))
      if (method === 'POST' && path === '/billing/plan-change/preview') {
        return ok(preview({ kind: 'downgrade', effective: 'period_end', effective_at: '2027-01-10T06:30:00+00:00', is_free: true, credit_minor: 0, quote: quote({ base_minor: 0, credit_minor: 0, net_minor: 0, tax_minor: 0, payable_minor: 0 }), plan: basic() }))
      }
      if (path === '/billing/plan-change') {
        scheduled = method === 'POST'
        return ok({ access: current(), subscription: null })
      }
    })
    const first = renderRoute('/advocate/subscription?tab=plans', advocateUser())
    await userEvent.click(await screen.findByRole('button', { name: 'Activate Basic' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change to Basic' })
    expect(within(dialog).getByTestId('downgrade-confirm')).toHaveTextContent('You keep your current plan and its features until 10 Jan 2027.')
    expect(within(dialog).getByTestId('downgrade-confirm')).toHaveTextContent('Nothing is charged now.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change on 10 Jan 2027' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(bodyOf(calls(fetchMock, 'POST', '/billing/plan-change')[0])).toEqual({ plan: 'plan-basic' })
    expect(calls(fetchMock, 'POST', '/billing/free-plan')).toHaveLength(0)
    expect(calls(fetchMock, 'POST', '/billing/checkout')).toHaveLength(0)
    first.unmount()

    renderRoute('/advocate/subscription', advocateUser())
    expect(await screen.findByTestId('scheduled-change')).toHaveTextContent('Your plan changes to Basic on 10 Jan 2027.')
    await userEvent.click(screen.getByRole('button', { name: 'Keep my current plan' }))
    await waitFor(() => expect(screen.queryByTestId('scheduled-change')).not.toBeInTheDocument())
    expect(calls(fetchMock, 'DELETE', '/billing/plan-change')).toHaveLength(1)
  })
})

describe('advocate subscription: payments and invoices', () => {
  it('checks an open payment with the server, cancels it and hides sandbox buttons outside the sandbox', async () => {
    let state: BillingPayment = payment({ gateway: 'razorpay' })
    const fetchMock = api(
      access(),
      ({ method, path }) => {
        if (method === 'GET' && path === '/billing/payments/pay-1') return ok({ payment: state, access: access() })
        if (method === 'POST' && path === '/billing/payments/pay-1/verify') return ok({ payment: state, access: access() })
        if (method === 'POST' && path === '/billing/payments/pay-1/cancel') {
          state = payment({ gateway: 'razorpay', status: 'cancelled', can_cancel: false, cancelled_at: '2026-12-10T04:40:00+00:00' })
          return ok({ payment: state })
        }
      },
      plansResponse(),
      false,
    )
    renderRoute('/advocate/subscription/payments/pay-1', advocateUser())
    const breakdown = await screen.findByTestId('payment-breakdown')
    expect(breakdown).toHaveTextContent('Coupon WELCOME20− ₹200.00')
    expect(breakdown).toHaveTextContent('Credit for unused time− ₹500.00')
    expect(screen.getByText('pay-1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete test payment' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Check payment status' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/billing/payments/pay-1/verify')).toHaveLength(1))
    // The client never decides: still not completed.
    expect(screen.getAllByText('Not completed').length).toBeGreaterThan(0)

    await userEvent.click(screen.getByRole('button', { name: 'Cancel payment' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this payment?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel payment' }))
    expect(await screen.findByText(/This payment was cancelled before it was paid\. Nothing was charged\./)).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/billing/payments/pay-1/cancel')).toHaveLength(1)
  })

  it('marks a payment receipt as not a GST tax invoice and downloads credit notes', async () => {
    const createObjectURL = vi.fn(() => 'blob:file')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const note = { uuid: 'ref-1', number: 'CN-2026-000001', type: 'partial', amount_minor: 30000, currency: 'INR', status: 'succeeded', succeeded_at: '2026-12-11T06:30:00+00:00' }
    const fetchMock = api(access(), ({ method, path }) => {
      if (method !== 'GET') return undefined
      if (path === '/billing/invoices') return ok(paged([receipt()]))
      if (path === '/billing/invoices/inv-1') return ok(receipt({ credit_notes: [note] }))
      if (path === '/billing/refunds/ref-1/credit-note') return ok({})
    })
    const first = renderRoute('/advocate/subscription?tab=invoices', advocateUser())
    const list = await screen.findByTestId('invoice-list')
    expect(within(list).getByText('Payment receipt')).toBeInTheDocument()
    expect(screen.getByText('This is a payment receipt, not a GST tax invoice.')).toBeInTheDocument()
    first.unmount()

    renderRoute('/advocate/subscription/invoices/inv-1', advocateUser())
    expect(await screen.findByRole('heading', { level: 1, name: 'Receipt RCP-2026-000001' })).toBeInTheDocument()
    expect(screen.getByTestId('receipt-note')).toHaveTextContent('This is a payment receipt, not a GST tax invoice.')
    expect(screen.getByText('pay_TEST123')).toBeInTheDocument()
    await userEvent.click(within(screen.getByTestId('credit-notes')).getByRole('button', { name: 'Download credit note CN-2026-000001 as PDF' }))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/billing/refunds/ref-1/credit-note')).toHaveLength(1))
  })
})

describe('advocate subscription: Hindi', () => {
  it('renders the new states, usage and cancel dialog in Hindi', async () => {
    api(access({ status: 'grace', ends_at: '2026-12-08T06:30:00+00:00', grace_ends_at: '2026-12-11T06:30:00+00:00', renewal_due: true }))
    const first = renderRoute('/advocate/subscription', advocateUser({ locale: 'hi' }))
    const status = await screen.findByTestId('subscription-status')
    expect(within(status).getByText('रियायत अवधि')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'उपयोग' })).toBeInTheDocument()
    first.unmount()

    api(access())
    const second = renderRoute('/advocate/subscription', advocateUser({ locale: 'hi' }))
    await userEvent.click(await screen.findByRole('button', { name: 'सदस्यता रद्द करें' }))
    const dialog = await screen.findByRole('dialog', { name: 'अपनी सदस्यता रद्द करें?' })
    expect(within(dialog).getByTestId('cancel-explanation')).toHaveTextContent('कोई राशि अपने-आप वापस नहीं की जाती।')
    expect(within(dialog).getByTestId('cancel-explanation')).toHaveTextContent('पहुँच')
    second.unmount()

    api(access())
    renderRoute('/advocate/subscription?tab=usage', advocateUser({ locale: 'hi' }))
    const panel = await screen.findByTestId('usage-panel')
    expect(within(panel).getByTestId('usage-active_cases')).toHaveTextContent('असीमित')
  })
})
