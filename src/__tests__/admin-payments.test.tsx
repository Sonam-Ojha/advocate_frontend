import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { couponPayload, couponValue, emptyCouponForm, validateCouponForm } from '@/features/admin/coupons/couponForm'
import type { AdminCoupon } from '@/features/admin/coupons/types'
import { refundPayload, validateRefund } from '@/features/admin/payments/refund'
import { invoiceSettingsPayload, validateInvoiceSettings } from '@/features/admin/payments/settings'
import type { AdminPayment, InvoiceSettings, PaymentDetail, ProvidersPayload, ReminderSettings } from '@/features/admin/payments/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const admin = (permissions: string[], locale: 'en' | 'hi' = 'en') =>
  makeUser(['super_admin'], [], {
    admin: { level: 'admin' as const, role: 'custom', role_name: 'Finance', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
    locale,
  })

const payment = (overrides: Partial<AdminPayment> = {}): AdminPayment => ({
  uuid: '0b7c1d2e-1111-4222-8333-444455556666',
  status: 'paid',
  purpose: 'new',
  gateway: 'mock',
  platform: 'web',
  sandbox: true,
  transaction_reference: 'pay_mock_123',
  customer: { uuid: 'adv-1', name: 'Asha Verma', email: 'as***@example.com', phone: '******3210' },
  plan: { code: 'pro-monthly', name: 'Pro monthly', billing_cycle: 'monthly', version: 2 },
  base_minor: 100_000,
  discount_minor: 10_000,
  coupon: { code: 'LAUNCH10', discount_minor: 10_000 },
  credit_minor: 0,
  tax_minor: 0,
  amount_minor: 90_000,
  refunded_minor: 0,
  currency: 'INR',
  refund_status: 'none',
  reconciliation: { status: 'matched', code: 'matched', checked_at: '2026-12-10T04:20:00+00:00' },
  failure_code: null,
  created_at: '2026-12-09T10:00:00+00:00',
  paid_at: '2026-12-09T10:01:00+00:00',
  failed_at: null,
  cancelled_at: null,
  invoice: { uuid: 'inv-1', number: 'INV-2026-0001' },
  ...overrides,
})

const detail = (overrides: Partial<PaymentDetail> = {}): PaymentDetail => ({
  payment: payment(),
  refundable_minor: 90_000,
  refunds: [],
  disputes: [],
  coupon_redemption: { status: 'confirmed', discount_minor: 10_000 },
  events: [{ type: 'payment.succeeded', outcome: 'processed', received_at: '2026-12-09T10:01:00+00:00' }],
  ...overrides,
})

const coupon = (overrides: Partial<AdminCoupon> = {}): AdminCoupon => ({
  uuid: 'cpn-1',
  code: 'LAUNCH10',
  name: 'Launch offer',
  type: 'percent',
  value: 10,
  currency: null,
  plans: [],
  user: null,
  purchase_type: 'any',
  min_amount_minor: null,
  max_discount_minor: 50_000,
  starts_at: null,
  ends_at: null,
  max_redemptions: 100,
  max_per_user: 1,
  is_active: true,
  usage: { confirmed: 3, reserved: 1, discount_total_minor: 30_000 },
  created_at: '2026-12-01T00:00:00+00:00',
  updated_at: '2026-12-01T00:00:00+00:00',
  ...overrides,
})

const invoiceSettings = (overrides: Partial<InvoiceSettings> = {}): InvoiceSettings => ({
  seller: { name: 'RisoDev', address: null, state: null, gstin: null },
  tax_label: 'Tax',
  tax_percent: 0,
  invoice_prefix: 'INV',
  tax_invoice_ready: false,
  currency: 'INR',
  updated_at: '2026-12-10T00:00:00+00:00',
  ...overrides,
})

const reminderSettings: ReminderSettings = {
  reminder_days: [30, 15, 7, 3, 1, 0],
  after_expiry_days: [1, 7],
  reminder_channels: ['in_app', 'push', 'email'],
  enforcement_enabled: false,
  updated_at: '2026-12-10T00:00:00+00:00',
}

const plan = { uuid: 'plan-uuid-1', code: 'pro-monthly', name: 'Pro monthly', name_hi: null, status: 'active' }

/** The group B endpoints with the fixtures above; `extra` answers first. */
function api(extra?: ApiHandler) {
  return mockApi((request) => {
    const answer = extra?.(request)
    if (answer) return answer
    const { method, path } = request
    if (method === 'GET' && (path === '/admin/payments' || path === '/admin/payments/failed')) return ok({ ...paged([payment()], 1, 1, 20), totals: { count: 1, paid_minor: 90_000, refunded_minor: 0 } })
    if (method === 'GET' && path === '/admin/payments/reconciliation') return ok({ counts: { unchecked: 0, matched: 1, mismatch: 0 }, mismatches: paged([]), last_checked_at: null })
    if (method === 'GET' && path === `/admin/payments/${payment().uuid}`) return ok(detail())
    if (method === 'GET' && path === '/admin/plans') return ok({ plans: [plan], options: {} })
    if (method === 'GET' && path === '/admin/coupons/cpn-1') return ok(coupon())
    if (method === 'GET' && path === '/admin/coupons/cpn-1/redemptions') return ok(paged([]))
    if (method === 'GET' && path === '/admin/billing-settings/invoices') return ok(invoiceSettings())
    if (method === 'GET' && path === '/admin/billing-settings/reminders') return ok(reminderSettings)
    return undefined
  })
}

function stubDownloads() {
  const createObjectURL = vi.fn(() => 'blob:file')
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
  return createObjectURL
}

describe('Refund and coupon rules (Phase 17 group B)', () => {
  it('needs a valid amount no larger than the refundable amount, a reason and the confirmation', () => {
    const base = { kind: 'partial' as const, amount: '900.01', reason: 'Charged twice', confirmed: true }
    expect(validateRefund(base, 90_000)).toEqual({ amount: 'amountTooHigh' })
    expect(validateRefund({ ...base, amount: '12.345' }, 90_000)).toEqual({ amount: 'amount' })
    expect(validateRefund({ ...base, amount: '250.50', reason: 'no', confirmed: false }, 90_000)).toEqual({ reason: 'reason', confirm: 'confirm' })
    expect(refundPayload({ ...base, amount: '250.50' }, 90_000)).toEqual({ amount_minor: 25_050, reason: 'Charged twice', confirm: true })
    // A full refund sends no amount: the server refunds everything still refundable.
    expect(refundPayload({ ...base, kind: 'full' }, 90_000)).toEqual({ reason: 'Charged twice', confirm: true })
  })

  it('turns coupon rupees into minor units and checks the percent range and limits', () => {
    expect(couponValue({ type: 'fixed', value: '1,499.50' })).toBe(149_950)
    expect(couponValue({ type: 'percent', value: '100' })).toBe(100)
    expect(couponValue({ type: 'percent', value: '101' })).toBeNull()
    const form = { ...emptyCouponForm(), code: 'diwali-25', name: 'Diwali', type: 'fixed' as const, value: '250', min_amount: '999', max_per_user: '0', starts_on: '2027-01-10', ends_on: '2027-01-01' }
    expect(validateCouponForm(form, true)).toEqual({ max_per_user: 'count', ends_on: 'dates' })
    expect(validateCouponForm({ ...form, code: 'x', max_per_user: '', ends_on: '' }, true)).toEqual({ code: 'code' })
    expect(couponPayload({ ...form, max_per_user: '2', ends_on: '2027-01-31', plans: ['plan-uuid-1'] }, null, { plans: true })).toEqual({
      code: 'DIWALI-25',
      name: 'Diwali',
      type: 'fixed',
      value: 25_000,
      user: null,
      plans: ['plan-uuid-1'],
      purchase_type: 'any',
      min_amount_minor: 99_900,
      max_discount_minor: null,
      max_redemptions: null,
      max_per_user: 2,
      starts_at: '2027-01-10',
      ends_at: '2027-01-31 23:59:59',
      is_active: true,
    })
  })

  it('validates the tax settings and never sends empty text', () => {
    const form = { seller_name: 'RisoDev', seller_address: '', seller_state: '', seller_gstin: '27abcde1234f1z5', tax_label: 'GST', tax_percent: '18', invoice_prefix: 'INV', tax_invoice_ready: true }
    expect(validateInvoiceSettings(form)).toEqual({ tax_invoice_ready: 'taxDetails' })
    expect(validateInvoiceSettings({ ...form, seller_state: 'Maharashtra', seller_gstin: '27ABCDE', tax_percent: '101' })).toEqual({ seller_gstin: 'gstin', tax_percent: 'taxPercent' })
    expect(invoiceSettingsPayload({ ...form, seller_state: 'Maharashtra' })).toMatchObject({ seller_address: null, seller_gstin: '27ABCDE1234F1Z5', tax_percent: 18 })
  })
})

describe('Super Admin payments (Phase 17 group B)', () => {
  it('lists transactions with masked contacts and exports the filtered CSV through apiBlob', async () => {
    const createObjectURL = stubDownloads()
    const fetchMock = api(({ path }) => (path === '/admin/payments/export' ? ok({ csv: true }) : undefined))
    renderRoute('/admin/payments', admin(['payments.view', 'payments.export']))

    expect(await screen.findByRole('heading', { level: 1, name: 'Transactions' })).toBeInTheDocument()
    expect(await screen.findByText('Asha Verma')).toBeInTheDocument()
    expect(screen.getByText('as***@example.com · ******3210')).toBeInTheDocument()
    expect(screen.getByTestId('payments-totals')).toHaveTextContent('1 payments')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'Payments and billing' })).toHaveAttribute('href', '/admin/payments')
    expect(within(screen.getByRole('tablist', { name: 'Payments and billing' })).getByRole('tab', { name: 'Failed payments' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Coupons' })).toBeNull()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'paid')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/payments').at(-1)!.url.searchParams.get('status')).toBe('paid'))
    await userEvent.click(screen.getByTestId('export-payments'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/payments/export')).toHaveLength(1))
    expect(calls(fetchMock, 'GET', '/admin/payments/export')[0].url.searchParams.get('status')).toBe('paid')
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
  })

  it('translates failure codes on the failed payments page', async () => {
    api(({ path }) =>
      path === '/admin/payments/failed'
        ? ok({ ...paged([payment({ status: 'failed', failure_code: 'payment_declined', paid_at: null, failed_at: '2026-12-09T10:02:00+00:00' })], 1, 1, 20), totals: { count: 1, paid_minor: 0, refunded_minor: 0 } })
        : undefined,
    )
    renderRoute('/admin/payments/failed', admin(['payments.view']))
    expect(await screen.findByText('Declined by the provider')).toBeInTheDocument()
    expect(screen.getByText(/never retried automatically/)).toBeInTheDocument()
  })

  it('refunds only with a valid amount, a reason and the explicit confirmation', async () => {
    const id = payment().uuid
    const fetchMock = api(({ method, path }) =>
      method === 'POST' && path === `/admin/payments/${id}/refunds`
        ? { status: 201, body: { success: true, data: { refund: {} }, message: 'Refund sent to the payment provider.' } }
        : undefined,
    )
    renderRoute(`/admin/payments/${id}`, admin(['payments.view', 'payments.edit', 'payments.refund', 'invoices.view']))

    expect(await screen.findByText('Sandbox payment')).toBeInTheDocument()
    expect(within(screen.getByTestId('payment-timeline')).getByText('Provider: payment succeeded')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('open-refund'))
    const form = await screen.findByTestId('refund-form')
    expect(within(form).getByText(/becomes successful only when the provider confirms it|simulates the provider/)).toBeInTheDocument()

    await userEvent.click(within(form).getByRole('radio', { name: 'Partial refund' }))
    await userEvent.type(within(form).getByLabelText(/Amount/), '900.01')
    await userEvent.type(within(form).getByLabelText(/Reason for the refund/), 'Charged twice')
    await userEvent.click(within(form).getByRole('button', { name: 'Send refund' }))
    expect(within(form).getByText('The amount cannot be more than ₹900.00.')).toBeInTheDocument()
    expect(within(form).getByText('Tick the confirmation to send the refund.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', `/admin/payments/${id}/refunds`)).toHaveLength(0)

    await userEvent.clear(within(form).getByLabelText(/Amount/))
    await userEvent.type(within(form).getByLabelText(/Amount/), '250.50')
    await userEvent.click(within(form).getByRole('checkbox', { name: /I confirm a refund of ₹250.50 to Asha Verma/ }))
    await userEvent.click(within(form).getByRole('button', { name: 'Send refund' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', `/admin/payments/${id}/refunds`)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', `/admin/payments/${id}/refunds`)[0])).toEqual({ amount_minor: 25_050, reason: 'Charged twice', confirm: true })
  })

  it('hides refund, reconcile, dispute and export controls without their permissions', async () => {
    api()
    renderRoute(`/admin/payments/${payment().uuid}`, admin(['payments.view']))
    expect(await screen.findByTestId('payment-amounts')).toBeInTheDocument()
    expect(screen.queryByTestId('open-refund')).toBeNull()
    expect(screen.queryByTestId('reconcile-payment')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Record dispute' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Invoice INV-2026-0001/ })).toBeNull()
  })

  it('shows provider status without any key and explains that app store billing is not integrated', async () => {
    const providers: ProvidersPayload & { providers: Record<string, unknown>[] } = {
      providers: [
        { key: 'mock', configured: true, available: true, sandbox: true, selected: true, api_key: 'rzp_live_SECRET_KEY' },
        { key: 'razorpay', configured: false, available: false, sandbox: false, selected: false },
        { key: 'cashfree', configured: false, available: false, sandbox: false, selected: false },
      ] as never,
      platforms: { web: 'mock', android: 'none', ios: 'none' },
      store_billing: { android: 'not_integrated', ios: 'not_integrated' },
      webhook_replay_window_minutes: 10,
    }
    api(({ path }) => (path === '/admin/payments/providers' ? ok(providers) : undefined))
    renderRoute('/admin/payments/providers', admin(['payments.view']))

    expect(await screen.findByText('Razorpay')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('rzp_live_SECRET_KEY')
    expect(screen.getByText('App store billing is not integrated yet')).toBeInTheDocument()
    expect(screen.getAllByText('Store billing not integrated')).toHaveLength(2)
    expect(screen.getByText(/development sandbox is selected/)).toBeInTheDocument()
  })

  it('keeps tax invoices off with a warning and saves reminders with the chosen days and channels', async () => {
    const fetchMock = api(({ method, path, body }) =>
      method === 'PUT' && path === '/admin/billing-settings/reminders' ? ok({ ...reminderSettings, ...(body as object), reminder_channels: ['in_app', 'push', 'email'] }) : undefined,
    )
    renderRoute('/admin/billing-settings', admin(['billing.view', 'billing.edit']))

    expect(await screen.findByTestId('tax-ready-warning')).toHaveTextContent('verified with a tax professional')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Issue tax invoices' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save business and tax settings' }))
    expect(screen.getByText('Enter the seller name, state and GSTIN before issuing tax invoices.')).toBeInTheDocument()
    expect(calls(fetchMock, 'PUT', '/admin/billing-settings/invoices')).toHaveLength(0)

    const reminders = await screen.findByTestId('reminder-settings-form')
    expect(within(reminders).getByText(/Stays in test mode \(nothing is sent\) until an SMS provider/)).toBeInTheDocument()
    await userEvent.click(within(reminders).getByRole('button', { name: '30 days before' }))
    const days = within(reminders).getByTestId('reminder-days')
    await userEvent.type(within(days).getByLabelText('Another day'), '60')
    await userEvent.click(within(days).getByRole('button', { name: 'Add' }))
    await userEvent.click(within(reminders).getByRole('checkbox', { name: 'Email' }))
    await userEvent.click(within(reminders).getByRole('checkbox', { name: 'SMS' }))
    await userEvent.click(within(reminders).getByRole('button', { name: 'Save reminder settings' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/billing-settings/reminders')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/billing-settings/reminders')[0])).toEqual({ reminder_days: [60, 15, 7, 3, 1, 0], after_expiry_days: [1, 7], reminder_channels: ['push', 'sms'] })
  })

  it('keeps the transactions page in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    api()
    await i18n.changeLanguage('hi')
    renderRoute('/admin/payments', admin(['payments.view'], 'hi'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Transactions' })).toBeInTheDocument()
    expect((await screen.findAllByText('Paid')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Matched').length).toBeGreaterThan(0)
  })
})

describe('Super Admin coupons (Phase 17 D10)', () => {
  it('creates a fixed coupon in minor units for chosen plans and refuses an invalid percent', async () => {
    const fetchMock = api(({ method, path }) =>
      method === 'POST' && path === '/admin/coupons' ? ok(coupon({ type: 'fixed', value: 49_950, currency: 'INR', code: 'SAVE500' }), 201) : undefined,
    )
    renderRoute('/admin/coupons/new', admin(['coupons.view', 'coupons.edit', 'plans.view']))

    const form = await screen.findByTestId('coupon-form')
    await userEvent.type(within(form).getByLabelText(/^Code/), 'save500')
    await userEvent.type(within(form).getByLabelText(/^Name/), 'Five hundred off')
    await userEvent.type(within(form).getByLabelText(/Discount \(%\)/), '150')
    await userEvent.click(within(form).getByRole('button', { name: 'Create coupon' }))
    expect(within(form).getByText('Enter a whole number from 1 to 100.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/admin/coupons')).toHaveLength(0)

    await userEvent.click(within(form).getByRole('radio', { name: 'Fixed amount' }))
    const amount = within(form).getByLabelText(/Discount \(₹\)/)
    await userEvent.clear(amount)
    await userEvent.type(amount, '499.50')
    await userEvent.click(within(form).getByRole('checkbox', { name: 'Pro monthly' }))
    fireEvent.change(within(form).getByLabelText(/Ends on/), { target: { value: '2027-03-31' } })
    await userEvent.type(within(form).getByLabelText('Uses per advocate'), '1')
    await userEvent.click(within(form).getByRole('button', { name: 'Create coupon' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/coupons')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/coupons')[0])).toMatchObject({
      code: 'SAVE500',
      name: 'Five hundred off',
      type: 'fixed',
      value: 49_950,
      plans: ['plan-uuid-1'],
      max_per_user: 1,
      max_redemptions: null,
      starts_at: null,
      ends_at: '2027-03-31 23:59:59',
    })
  })

  it('shows usage and deactivates only after confirming; hides edits without coupons.edit', async () => {
    const fetchMock = api(({ method, path }) => (method === 'POST' && path === '/admin/coupons/cpn-1/status' ? ok(coupon({ is_active: false })) : undefined))
    const view = renderRoute('/admin/coupons/cpn-1', admin(['coupons.view', 'coupons.edit']))
    const usage = await screen.findByTestId('coupon-usage')
    expect(within(usage).getByText('96')).toBeInTheDocument()
    expect(within(screen.getByTestId('coupon-facts')).getByText('10% off, up to ₹500.00')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/coupons/cpn-1/status')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/coupons/cpn-1/status')[0])).toEqual({ active: false })
    view.unmount()

    api()
    renderRoute('/admin/coupons/cpn-1', admin(['coupons.view']))
    expect(await screen.findByTestId('coupon-usage')).toBeInTheDocument()
    expect(screen.queryByTestId('coupon-actions')).toBeNull()
  })
})
