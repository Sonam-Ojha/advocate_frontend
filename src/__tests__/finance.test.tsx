import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { feeTotals, lineAmount, moneyInput, parseMoney, parseQuantity, taxBasisPoints } from '@/features/finance/calc'
import { FeesWidget } from '@/features/finance/DashboardWidgets'
import { formatMoney } from '@/features/finance/format'
import type { ClientPayment, FeeDetail, FinanceDashboard, FinanceSettings } from '@/features/finance/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

const inr = (minor: number) => formatMoney(minor, 'INR', 'en')

// Only Date is faked: "today" is Thursday 10 December 2026.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 10, 11, 0, 0))
})
afterEach(async () => {
  vi.useRealTimers()
  await i18n.changeLanguage('en')
})

const ALL = ['practice.view_all', 'cases.manage', 'documents.share', 'finances.view', 'finances.manage']
const ownPractice = { uuid: 'p-own', name: 'Asha Verma', type: 'individual_practice', role: 'owner', permissions: ALL, is_default: true, members: 1 }
const practices = (practice: Record<string, unknown> = ownPractice) => ({ items: [practice], default: practice.uuid })

const settings: FinanceSettings = {
  invoice_prefix: 'INV',
  invoice_next_number: 43,
  receipt_prefix: 'RCT',
  receipt_next_number: 12,
  number_padding: 5,
  number_with_year: true,
  next_invoice_preview: 'INV/2026-27/00043',
  next_receipt_preview: 'RCT/2026-27/00012',
  default_due_days: 15,
  reminders_enabled: true,
  reminder_days: [3, 0],
  overdue_reminder_every: 7,
  business_name: null,
  business_name_default: 'Asha Verma',
  business_address: null,
  tax_id: null,
  tax_label: null,
  invoice_terms: null,
  currency: 'INR',
  can_manage: true,
}

function makeFee(overrides: Partial<FeeDetail> = {}): FeeDetail {
  return {
    uuid: 'fee-1',
    number: 'INV/2026-27/00042',
    title: 'Professional fee: bail application',
    fee_type: 'fixed',
    status: 'issued',
    payment_status: 'partially_paid',
    currency: 'INR',
    subtotal_minor: 2_500_000,
    discount_minor: 0,
    tax_minor: 0,
    total_minor: 2_500_000,
    paid_minor: 1_000_000,
    balance_minor: 1_500_000,
    issue_date: '2026-12-01',
    due_date: '2026-12-16',
    client: { uuid: 'client-1', name: 'Ravi Kumar' },
    case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
    last_reminded_at: null,
    created_at: '2026-12-01T10:00:00+00:00',
    tax_percent: 0,
    notes: null,
    private_notes: null,
    cancel_reason: null,
    items: [{ description: 'Bail application', quantity: 1, rate_minor: 2_500_000, amount_minor: 2_500_000 }],
    payments: [{ uuid: 'pay-1', receipt_number: 'RCT/2026-27/00011', paid_on: '2026-12-02', method: 'upi', amount_minor: 1_000_000 }],
    client_advance_minor: 0,
    client_reachable: true,
    can: { edit: true, issue: false, delete: false, cancel: false, record_payment: true, apply_advance: false, remind: true },
    ...overrides,
  }
}

function makePayment(overrides: Partial<ClientPayment> = {}): ClientPayment {
  return {
    uuid: 'pay-2',
    receipt_number: 'RCT/2026-27/00012',
    amount_minor: 500_000,
    allocated_minor: 500_000,
    unallocated_minor: 0,
    currency: 'INR',
    method: 'cash',
    reference: null,
    paid_on: '2026-12-10',
    is_advance: false,
    notes: null,
    voided: null,
    client: { uuid: 'client-1', name: 'Ravi Kumar' },
    case: null,
    allocations: [{ fee: 'fee-1', number: 'INV/2026-27/00042', title: 'Professional fee: bail application', amount_minor: 500_000 }],
    recorded_by: 'Asha Verma',
    created_at: '2026-12-10T11:00:00+00:00',
    ...overrides,
  }
}

const dashboard: FinanceDashboard = {
  period: { period: 'year', from: '2026-04-01', to: '2027-03-31' },
  summary: {
    from: '2026-04-01',
    to: '2027-03-31',
    currency: 'INR',
    fee_income_minor: 9_000_000,
    advance_received_minor: 500_000,
    other_income_minor: 1_000_000,
    income_minor: 10_000_000,
    expense_minor: 3_250_000,
    net_minor: 6_750_000,
    payments_count: 7,
    expense_by_category: [{ category: 'court_fees', custom_category: null, amount_minor: 3_250_000 }],
    income_by_category: [],
  },
  outstanding: { outstanding_minor: 1_500_000, unpaid_count: 1, overdue_minor: 0, overdue_count: 0, advance_minor: 0 },
  monthly: [
    { month: '2026-11', income_minor: 4_000_000, expense_minor: 1_000_000, net_minor: 3_000_000 },
    { month: '2026-12', income_minor: 6_000_000, expense_minor: 2_250_000, net_minor: 3_750_000 },
  ],
  cases: [
    {
      case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'CRL 12/2026' },
      billed_minor: 2_500_000,
      received_minor: 1_000_000,
      other_income_minor: 0,
      expense_minor: 250_000,
      net_minor: 750_000,
      pending_minor: 1_500_000,
    },
  ],
  recent: [
    { kind: 'payment', uuid: 'pay-1', direction: 'income', date: '2026-12-02', amount_minor: 1_000_000, label: 'RCT/2026-27/00011', category: 'client_fee', custom_category: null, party: 'Ravi Kumar', case: null },
    { kind: 'entry', uuid: 'entry-1', direction: 'expense', date: '2026-12-03', amount_minor: 250_000, label: 'Court fee stamps', category: 'court_fees', custom_category: null, party: null, case: 'Sharma v. State of UP' },
  ],
  can_manage: true,
}

function financeApi(extra: ApiHandler = () => undefined, practice: Record<string, unknown> = ownPractice) {
  return mockApi((request) => {
    const answer = extra(request)
    if (answer) return answer
    const { method, path } = request
    if (method !== 'GET') return undefined
    if (path === '/practices') return ok(practices(practice))
    if (path === '/finance/settings') return ok(settings)
    if (path === '/finance/dashboard') return ok(dashboard)
    if (path === '/finance/fees/fee-1') return ok(makeFee())
    return undefined
  })
}

describe('fee arithmetic (mirrors the server)', () => {
  it('parses amounts and quantities as integers', () => {
    expect(parseMoney('1250.5')).toBe(125050)
    expect(parseMoney('1,00,000')).toBe(10_000_000)
    expect(parseMoney('12.345')).toBeNull()
    expect(parseMoney('-5')).toBeNull()
    expect(moneyInput(125050)).toBe('1250.50')
    expect(moneyInput(500000)).toBe('5000')
    expect(parseQuantity('2.5')).toBe(250)
    expect(parseQuantity('')).toBe(100)
    expect(parseQuantity('0')).toBeNull()
    expect(taxBasisPoints('18')).toBe(1800)
    expect(taxBasisPoints('abc')).toBe(0)
  })

  it('rounds half up and applies the discount before tax', () => {
    // 2.5 × ₹333.33 = ₹833.325 → ₹833.33
    expect(lineAmount(250, 33333)).toBe(83333)
    const totals = feeTotals(
      [
        { quantity: '1', rate: '25000' },
        { quantity: '3', rate: '1500.50' },
        { quantity: 'x', rate: '100' },
      ],
      '1000',
      '18',
    )
    expect(totals.lines).toEqual([2_500_000, 450_150, 0])
    expect(totals.subtotal_minor).toBe(2_950_150)
    expect(totals.discount_minor).toBe(100_000)
    // 18% of 28,501.50 = 5,130.27
    expect(totals.tax_minor).toBe(513_027)
    expect(totals.total_minor).toBe(3_363_177)
  })

  it('never lets the discount exceed the subtotal', () => {
    const totals = feeTotals([{ quantity: '1', rate: '500' }], '900', '')
    expect(totals.discount_minor).toBe(50_000)
    expect(totals.total_minor).toBe(0)
  })
})

describe('advocate: financial dashboard', () => {
  it('shows income, expenses, net earnings, pending payments, the monthly chart and recent transactions', async () => {
    financeApi()
    renderRoute('/advocate/finance', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Fees and accounts' })).toBeInTheDocument()
    expect(await screen.findByTestId('stat-income')).toHaveTextContent(inr(10_000_000))
    expect(screen.getByTestId('stat-expenses')).toHaveTextContent(inr(3_250_000))
    expect(screen.getByTestId('stat-net')).toHaveTextContent(inr(6_750_000))
    expect(screen.getByTestId('stat-pending')).toHaveTextContent(inr(1_500_000))
    expect(screen.getByTestId('monthly-chart')).toBeInTheDocument()

    const cases = within(screen.getByTestId('finance-cases-list'))
    expect(cases.getByText('Sharma v. State of UP')).toBeInTheDocument()
    expect(cases.getByText(`Pending ${inr(1_500_000)}`)).toBeInTheDocument()

    const recent = within(screen.getByTestId('finance-recent-list'))
    expect(recent.getByText('RCT/2026-27/00011')).toBeInTheDocument()
    expect(recent.getByText('Court fee stamps')).toBeInTheDocument()
  })

  it('explains a missing permission instead of showing figures', async () => {
    const member = { ...ownPractice, uuid: 'ch-1', name: 'Verma Chambers', type: 'chamber', role: 'junior_advocate', permissions: ['cases.manage'] }
    financeApi(({ method, path }) => {
      if (method === 'GET' && path === '/finance/dashboard') {
        return { status: 403, body: { success: false, message: 'You do not have permission.', code: 'permission_denied', errors: null, meta: { permission: 'finances.view' } } }
      }
    }, member)
    renderRoute('/advocate/finance', advocateUser())

    const notice = await screen.findByTestId('finance-no-access')
    expect(within(notice).getByText('You do not have access to the accounts')).toBeInTheDocument()
    expect(screen.queryByTestId('stat-income')).toBeNull()
  })
})

describe('advocate: fee and payments', () => {
  it('offers only the actions the server allows on a fee', async () => {
    financeApi()
    renderRoute('/advocate/finance/fees/fee-1', advocateUser())

    const actions = within(await screen.findByTestId('fee-actions'))
    expect(screen.getByRole('link', { name: 'Record payment' })).toHaveAttribute('href', '/advocate/finance/payments/new?fee=fee-1')
    expect(actions.getByRole('link', { name: 'Edit' })).toBeInTheDocument()
    expect(actions.getByRole('button', { name: 'Send reminder' })).toBeInTheDocument()
    expect(actions.queryByRole('button', { name: 'Issue invoice' })).toBeNull()
    expect(actions.queryByRole('button', { name: 'Cancel invoice' })).toBeNull()
    expect(actions.queryByRole('button', { name: 'Delete draft' })).toBeNull()

    const amounts = within(screen.getByTestId('fee-amounts'))
    expect(amounts.getAllByText(inr(2_500_000)).length).toBeGreaterThan(0)
    expect(amounts.getByText(inr(1_500_000))).toBeInTheDocument()
    expect(screen.getByTestId('fee-status')).toHaveTextContent('Partially paid')
  })

  it('shows a read-only fee without any action buttons', async () => {
    financeApi(({ method, path }) => {
      if (method === 'GET' && path === '/finance/fees/fee-1') {
        return ok(makeFee({ can: { edit: false, issue: false, delete: false, cancel: false, record_payment: false, apply_advance: false, remind: false } }))
      }
    })
    renderRoute('/advocate/finance/fees/fee-1', advocateUser())

    const actions = within(await screen.findByTestId('fee-actions'))
    expect(actions.getByText(/You can view this fee/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Record payment' })).toBeNull()
  })

  it('records a payment once: a repeat is confirmed with the same request id', async () => {
    let attempts = 0
    const fetchMock = financeApi(({ method, path }) => {
      if (method === 'POST' && path === '/finance/payments') {
        attempts += 1
        if (attempts === 1) {
          return { status: 409, body: { success: false, message: 'A payment of this amount was recorded for this invoice today.', code: 'payment_duplicate', errors: null } }
        }
        return { status: 201, body: { success: true, data: makePayment(), message: 'Payment recorded.' } }
      }
      if (method === 'GET' && path === '/finance/payments/pay-2') return ok(makePayment())
    })
    const { router } = renderRoute('/advocate/finance/payments/new?fee=fee-1', advocateUser())

    const form = within(await screen.findByTestId('payment-form'))
    const amount = await form.findByLabelText(/Amount received/)
    expect(amount).toHaveValue('15000')
    await userEvent.clear(amount)
    await userEvent.type(amount, '5000')
    await userEvent.click(form.getByRole('button', { name: 'Record payment' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/finance/payments')).toHaveLength(1))
    const first = bodyOf(calls(fetchMock, 'POST', '/finance/payments')[0])
    expect(first).toMatchObject({ fee: 'fee-1', amount_minor: 500_000, method: 'cash', paid_on: '2026-12-10' })
    expect(first.request_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(first.confirm_duplicate).toBeUndefined()

    expect(await screen.findByText('This looks like a payment you already recorded')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Record anyway' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/finance/payments')).toHaveLength(2))
    const second = bodyOf(calls(fetchMock, 'POST', '/finance/payments')[1])
    expect(second.request_id).toBe(first.request_id)
    expect(second.confirm_duplicate).toBe(true)
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/finance/payments/pay-2'))
  })

  it('does not send a payment without an amount', async () => {
    const fetchMock = financeApi()
    renderRoute('/advocate/finance/payments/new?fee=fee-1', advocateUser())

    const form = within(await screen.findByTestId('payment-form'))
    await userEvent.clear(await form.findByLabelText(/Amount received/))
    await userEvent.click(form.getByRole('button', { name: 'Record payment' }))

    expect(await form.findByText('Enter an amount.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/finance/payments')).toHaveLength(0)
  })
})

describe('dashboard widgets', () => {
  it('shows the practice figures only to members who may see them', () => {
    const { rerender } = render(<FeesWidget data={{ can_view: false }} />)
    expect(screen.getByTestId('fees-widget-no-access')).toBeInTheDocument()

    rerender(
      <FeesWidget
        data={{ can_view: true, currency: 'INR', outstanding_minor: 1_500_000, unpaid_count: 2, overdue_minor: 500_000, overdue_count: 1, received_this_month_minor: 6_000_000, expense_this_month_minor: 2_250_000 }}
      />,
    )
    const widget = within(screen.getByTestId('fees-widget'))
    expect(widget.getByText(inr(1_500_000))).toBeInTheDocument()
    expect(widget.getByText(inr(500_000))).toBeInTheDocument()
    expect(widget.getByText('2 unpaid invoices · 1 overdue')).toBeInTheDocument()
  })

})
