import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { emptyPlanForm, limitDrafts, parseNoticeDays, planPayload, validatePlanForm } from '@/features/admin/subscriptions/planForm'
import type { AdminSubscriptionDetail, AdminSubscriptionPlan, PlanDetail, SubscriptionSettings } from '@/features/admin/subscriptions/types'
import type { ComplimentaryRow, ComplimentaryStats } from '@/features/admin/platform/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const admin = (permissions: string[], locale: 'en' | 'hi' = 'en') =>
  makeUser(['super_admin'], [], {
    admin: { level: 'admin' as const, role: 'custom', role_name: 'Custom', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
    locale,
  })

const NO_LIMITS = {
  active_cases: null,
  clients: null,
  storage_mb: null,
  upload_mb: null,
  ai_daily_requests: null,
  ai_monthly_requests: null,
  ai_monthly_tokens: null,
  chamber_members: null,
  junior_advocates: null,
  groups: null,
  case_referrals_monthly: null,
}

const plan = (overrides: Partial<AdminSubscriptionPlan> = {}): AdminSubscriptionPlan => ({
  uuid: 'plan-1',
  code: 'pro-monthly',
  name: 'Professional',
  name_hi: 'प्रोफ़ेशनल',
  description: 'For busy practices',
  description_hi: null,
  billing_cycle: 'monthly',
  duration_months: 1,
  duration_unit: 'months',
  duration_days: null,
  price_minor: 99900,
  discount_percent: 10,
  discount_minor: 9990,
  fixed_discount_minor: 0,
  tax_minor: 0,
  payable_minor: 89910,
  currency: 'INR',
  features: ['ai_assistant', 'court_tracker'],
  limits: { ...NO_LIMITS, active_cases: 200 },
  is_active: true,
  sort_order: 1,
  status: 'active',
  visibility: 'public',
  is_recommended: true,
  is_free: false,
  promo_label: null,
  available_from: null,
  available_until: null,
  trial_eligible: true,
  trial_days: null,
  grace_days: 7,
  renewal_mode: 'manual',
  subscribers: 3,
  archived_at: null,
  created_at: '2026-12-01T00:00:00+00:00',
  updated_at: '2026-12-01T00:00:00+00:00',
  ...overrides,
})

const options = {
  billing_cycles: [],
  duration_units: ['months', 'days'],
  statuses: ['draft', 'active', 'inactive', 'archived'],
  visibilities: ['public', 'invitation', 'hidden'],
  features: [],
  limits: [],
  renewal_modes: ['manual'],
  currency: 'INR',
}

const detailOf = (item: AdminSubscriptionPlan): PlanDetail => ({
  plan: item,
  current_version: {
    uuid: 'v-2',
    version: 2,
    billing_cycle: item.billing_cycle,
    duration_unit: item.duration_unit,
    duration_months: item.duration_months,
    duration_days: item.duration_days,
    price_minor: item.price_minor,
    discount_percent: item.discount_percent,
    fixed_discount_minor: 0,
    net_minor: item.price_minor - item.discount_minor,
    currency: 'INR',
    features: item.features,
    limits: item.limits,
    grace_days: 7,
    created_at: '2026-12-05T00:00:00+00:00',
  },
  quote: null,
  versions: [
    { uuid: 'v-2', version: 2, billing_cycle: 'monthly', duration_unit: 'months', duration_months: 1, duration_days: null, price_minor: 99900, discount_percent: 10, fixed_discount_minor: 0, net_minor: 89910, currency: 'INR', features: ['ai_assistant', 'court_tracker'], limits: {}, grace_days: 7, created_at: '2026-12-05T00:00:00+00:00', subscribers: 1 },
    { uuid: 'v-1', version: 1, billing_cycle: 'monthly', duration_unit: 'months', duration_months: 1, duration_days: null, price_minor: 79900, discount_percent: 0, fixed_discount_minor: 0, net_minor: 79900, currency: 'INR', features: ['ai_assistant'], limits: {}, grace_days: 7, created_at: '2026-12-01T00:00:00+00:00', subscribers: 2 },
  ],
  invitations: 0,
})

const settings = (overrides: Partial<SubscriptionSettings> = {}): SubscriptionSettings => ({
  free_launch_enabled: true,
  free_launch_active: true,
  free_launch_entitlements: { features: [], limits: [] },
  plans_visible: false,
  purchases_enabled: false,
  paid_mode_starts_at: null,
  paid_mode_notice_days: [30, 7, 1],
  free_launch_ended_at: null,
  proration_policy: 'none',
  enforcement_enabled: false,
  trial_enabled: true,
  trial_days: 14,
  grace_days: 7,
  timezone: 'Asia/Kolkata',
  updated_at: '2026-12-10T00:00:00+00:00',
  options: { features: [], limits: [], proration_policies: ['none', 'credit_unused'] },
  ...overrides,
})

describe('Plan builder rules (Phase 17 D2)', () => {
  it('turns rupees into minor units and unlimited limits into null', () => {
    const form = {
      ...emptyPlanForm(),
      code: 'pro-annual',
      name: ' Pro annual ',
      price: '1,499.50',
      discount_percent: '10',
      discount_fixed: '100',
      duration: 'yearly' as const,
      months: 12,
      trial_days: '30',
      features: ['legal_ai'],
      limits: { ...limitDrafts({}), active_cases: { unlimited: false, value: '50' } },
    }
    expect(validatePlanForm(form, true)).toEqual({})
    const payload = planPayload(form, true)
    expect(payload).toMatchObject({
      code: 'pro-annual',
      name: 'Pro annual',
      name_hi: null,
      price_minor: 149950,
      discount_percent: 10,
      discount_minor: 10000,
      duration_unit: 'months',
      billing_cycle: 'yearly',
      duration_months: 12,
      trial_days: 30,
      grace_days: null,
      renewal_mode: 'manual',
      features: ['legal_ai'],
    })
    expect(payload.limits).toEqual({ ...NO_LIMITS, active_cases: 50 })
    // A custom period is a number of days; the edit body has no code.
    const custom = planPayload({ ...form, duration: 'days', days: '45' }, false)
    expect(custom).toMatchObject({ duration_unit: 'days', duration_days: 45 })
    expect(custom).not.toHaveProperty('code')
    expect(custom).not.toHaveProperty('billing_cycle')
  })

  it('refuses a bad code, price, fixed discount, custom days and limit before anything is sent', () => {
    const errors = validatePlanForm(
      {
        ...emptyPlanForm(),
        code: 'Pro Plan',
        name: '',
        price: '12.345',
        discount_fixed: '5',
        duration: 'days',
        days: '0',
        limits: { ...limitDrafts({}), clients: { unlimited: false, value: 'many' } },
      },
      true,
    )
    expect(errors).toMatchObject({ code: 'codeFormat', name: 'nameRequired', price: 'price', days: 'days', 'limit.clients': 'limit' })
    expect(validatePlanForm({ ...emptyPlanForm(), code: 'a', name: 'A', price: '10', discount_fixed: '11' }, true)).toEqual({ discount_fixed: 'fixedAbovePrice' })
    expect(parseNoticeDays('7, 30 1')).toEqual([30, 7, 1])
    expect(parseNoticeDays('7, 7')).toBeNull()
    expect(parseNoticeDays('0')).toBeNull()
  })
})

describe('Super Admin: subscription plans (Phase 17)', () => {
  it('creates a plan: client checks first, then the body in minor units with unlimited limits as null', async () => {
    const created = plan({ uuid: 'plan-9', code: 'starter', name: 'Starter', name_hi: null, status: 'draft', subscribers: 0 })
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscription-settings') return ok(settings())
      if (method === 'POST' && path === '/admin/plans') return { status: 201, body: { success: true, data: detailOf(created), message: 'Plan saved.' } }
      if (method === 'GET' && path === '/admin/plans/plan-9') return ok(detailOf(created))
      return undefined
    })
    renderRoute('/admin/plans/new', admin(['plans.view', 'plans.edit', 'billing.view']))

    const builder = await screen.findByTestId('plan-builder')
    expect(within(builder).getByTestId('plan-version-notice')).toHaveTextContent('Advocates do not see it until you activate it.')
    expect(within(builder).getByTestId('plan-renewal-mode')).toHaveTextContent('Nothing is ever charged automatically.')
    await userEvent.type(within(builder).getByLabelText('Code'), 'starter')
    await userEvent.type(within(builder).getByLabelText('Name (English)'), 'Starter')
    await userEvent.type(within(builder).getByLabelText('Price (INR)'), '499.5')
    await userEvent.type(within(builder).getByLabelText('Fixed discount (INR)'), '600')
    await userEvent.click(within(builder).getByRole('button', { name: 'Create plan' }))
    expect(await within(builder).findByText('The fixed discount cannot be more than the price.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/admin/plans')).toHaveLength(0)

    await userEvent.clear(within(builder).getByLabelText('Fixed discount (INR)'))
    await userEvent.type(within(builder).getByLabelText('Fixed discount (INR)'), '49.50')
    expect(within(builder).getByTestId('plan-net-price')).toHaveTextContent('450.00')
    await userEvent.selectOptions(within(builder).getByLabelText('Billing duration'), 'days')
    await userEvent.type(within(builder).getByLabelText('Days'), '45')
    await userEvent.click(within(builder).getByLabelText('Court tracker'))
    await userEvent.click(within(builder).getByRole('checkbox', { name: 'Unlimited: Active cases' }))
    await userEvent.type(within(builder).getByRole('textbox', { name: 'Active cases' }), '25')
    await userEvent.click(within(builder).getByRole('button', { name: 'Create plan' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/plans')).toHaveLength(1))
    const body = bodyOf(calls(fetchMock, 'POST', '/admin/plans')[0])
    expect(body).toMatchObject({ code: 'starter', name: 'Starter', price_minor: 49950, discount_minor: 4950, discount_percent: 0, duration_unit: 'days', duration_days: 45, features: ['court_tracker'] })
    expect(body.limits).toEqual({ ...NO_LIMITS, active_cases: 25 })
    expect(await screen.findByTestId('plan-detail')).toBeInTheDocument()
    expect(screen.getByText('Plan saved.')).toBeInTheDocument()
  })

  it('edits a plan with the version notice; the code is fixed and not sent', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscription-settings') return ok(settings())
      if (method === 'GET' && path === '/admin/plans/plan-1') return ok(detailOf(plan()))
      if (method === 'PATCH' && path === '/admin/plans/plan-1')
        return { status: 200, body: { success: true, data: detailOf(plan({ price_minor: 119900 })), message: 'Plan saved. Existing subscribers keep their current terms; new purchases use version 3.' } }
      return undefined
    })
    renderRoute('/admin/plans/plan-1/edit', admin(['plans.view', 'plans.edit']))

    const builder = await screen.findByTestId('plan-builder')
    expect(within(builder).getByTestId('plan-version-notice')).toHaveTextContent('Current subscribers keep the version they bought until they renew or change plan')
    expect(within(builder).getByLabelText('Code')).toBeDisabled()
    expect(within(builder).getByLabelText('Price (INR)')).toHaveValue('999')
    expect(within(builder).getByRole('textbox', { name: 'Active cases' })).toHaveValue('200')
    await userEvent.clear(within(builder).getByLabelText('Price (INR)'))
    await userEvent.type(within(builder).getByLabelText('Price (INR)'), '1199')
    await userEvent.click(within(builder).getByRole('button', { name: 'Save plan' }))

    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/plans/plan-1')).toHaveLength(1))
    const body = bodyOf(calls(fetchMock, 'PATCH', '/admin/plans/plan-1')[0])
    expect(body).not.toHaveProperty('code')
    expect(body).toMatchObject({ price_minor: 119900, discount_percent: 10, billing_cycle: 'monthly', duration_months: 1, grace_days: 7, trial_days: null, features: ['ai_assistant', 'court_tracker'] })
    expect(body.limits).toEqual({ ...NO_LIMITS, active_cases: 200 })
    expect(await screen.findByText(/new purchases use version 3/)).toBeInTheDocument()
  })

  it('archives a plan only with a reason; versions are listed', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscription-settings') return ok(settings())
      if (method === 'GET' && path === '/admin/plans/plan-1') return ok(detailOf(plan()))
      if (method === 'POST' && path === '/admin/plans/plan-1/archive') return ok({ ...detailOf(plan({ status: 'archived' })) })
      return undefined
    })
    renderRoute('/admin/plans/plan-1', admin(['plans.view', 'plans.edit', 'billing.view']))

    const versions = await screen.findByTestId('plan-versions')
    expect(within(versions).getByText('Version 1')).toBeInTheDocument()
    expect(within(versions).getByText('Version 2')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('plan-terms')).toHaveTextContent('Platform setting (14 days)'))

    await userEvent.click(within(screen.getByTestId('plan-actions')).getByRole('button', { name: 'Archive' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/3 subscribers keep their current terms/)).toBeInTheDocument()
    const confirm = within(dialog).getByRole('button', { name: 'Archive' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'no')
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Reason'), ' longer sold')
    expect(confirm).toBeEnabled()
    await userEvent.click(confirm)
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/plans/plan-1/archive')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/plans/plan-1/archive')[0])).toEqual({ reason: 'no longer sold' })
  })

  it('hides the builder and plan actions without plans.edit, in English for a Hindi reader', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/plans') return ok({ plans: [plan()], options })
      if (method === 'GET' && path === '/admin/plans/plan-1') return ok(detailOf(plan()))
      return undefined
    })
    await i18n.changeLanguage('hi')
    renderRoute('/admin/plans', admin(['plans.view'], 'hi'))

    // Phase 18 (D1): the console is English-only (plan names in English too).
    expect(await screen.findByRole('heading', { level: 1, name: 'Subscription plans' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Professional' })).toBeInTheDocument()
    expect(screen.getByText('Recommended')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'New plan' })).toBeNull()

    await userEvent.click(screen.getByRole('link', { name: 'Professional' }))
    expect(await screen.findByTestId('plan-detail')).toBeInTheDocument()
    expect(screen.queryByTestId('plan-actions')).toBeNull()
    expect(screen.getByTestId('plan-terms')).toHaveTextContent(/grace/i)
  })
})

const subscription = (overrides: Partial<AdminSubscriptionDetail['subscription']> = {}): AdminSubscriptionDetail['subscription'] => ({
  uuid: 'sub-1',
  status: 'trial',
  source: 'trial',
  plan: { uuid: 'plan-1', code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
  started_at: '2026-12-01T00:00:00+00:00',
  current_period_start: '2026-12-01T00:00:00+00:00',
  ends_at: '2026-12-15T18:29:59+00:00',
  trial_started_at: '2026-12-01T00:00:00+00:00',
  plan_version: { uuid: 'v-2', version: 2 },
  cancel_at_period_end: false,
  cancel_requested_at: null,
  cancelled_at: null,
  scheduled_change_at: null,
  suspended_at: null,
  status_changed_at: '2026-12-01T00:00:00+00:00',
  ...overrides,
})

const person = { uuid: 'user-7', name: 'Meera Joshi', email: 'meera@example.test', phone: null, status: 'active' }

describe('Super Admin: subscriptions (Phase 17 D6, D7)', () => {
  it('lists trials with filters and opens one: history, trial extension and suspension with reasons', async () => {
    const detail: AdminSubscriptionDetail = {
      user: person,
      access: null,
      subscription: subscription(),
      scheduled_change: null,
      events: [{ uuid: 'e-1', from_status: null, to_status: 'trial', reason: 'trial_started', actor_type: 'user', actor: null, plan_version: { uuid: 'v-2', version: 2 }, created_at: '2026-12-01T00:00:00+00:00' }],
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscriptions/trials') return ok(paged([{ ...subscription(), user: person, days_left: 3 }]))
      if (method === 'GET' && path === '/admin/subscriptions/sub-1') return ok(detail)
      if (method === 'POST' && path === '/admin/subscriptions/sub-1/trial/extend') return { status: 200, body: { success: true, data: detail, message: 'Free trial extended.' } }
      return undefined
    })
    renderRoute('/admin/subscriptions/trials', admin(['subscriptions.view', 'subscriptions.edit']))

    expect(await screen.findByText('3 days left')).toBeInTheDocument()
    // No plan filter without plans.view.
    expect(screen.queryByLabelText('Plan')).toBeNull()
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'expired')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/subscriptions/trials').at(-1)?.url.searchParams.get('status')).toBe('expired'))

    await userEvent.click(screen.getByRole('link', { name: 'Meera Joshi' }))
    const events = await screen.findByTestId('subscription-events')
    expect(events).toHaveTextContent('Free trial started')
    expect(events).toHaveTextContent('Advocate')

    await userEvent.click(within(screen.getByTestId('subscription-actions')).getByRole('button', { name: 'Extend trial' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('New end date'), { target: { value: '2099-01-31' } })
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Bar council event')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Extend trial' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/subscriptions/sub-1/trial/extend')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/subscriptions/sub-1/trial/extend')[0])).toEqual({ ends_at: '2099-01-31', reason: 'Bar council event' })

    // Suspension needs a reason too.
    await userEvent.click(within(screen.getByTestId('subscription-actions')).getByRole('button', { name: 'Suspend' }))
    const suspend = await screen.findByRole('dialog')
    expect(within(suspend).getByRole('button', { name: 'Suspend' })).toBeDisabled()
  })

  it('shows a cancellation at the period end and a scheduled change, with no actions for view-only admins', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscriptions/sub-2')
        return ok({
          user: person,
          access: null,
          subscription: subscription({ uuid: 'sub-2', status: 'active', source: 'payment', cancel_at_period_end: true, cancel_requested_at: '2026-12-05T00:00:00+00:00', ends_at: '2027-01-01T18:29:59+00:00' }),
          scheduled_change: { plan: { uuid: 'plan-2', code: 'basic', name: 'Basic' }, version: 1, at: '2027-01-01T18:29:59+00:00' },
          events: [],
        })
      return undefined
    })
    renderRoute('/admin/subscriptions/sub-2', admin(['subscriptions.view']))

    expect(await screen.findByTestId('subscription-cancel-notice')).toHaveTextContent('then the subscription ends without a grace period')
    expect(screen.getByTestId('subscription-scheduled-change')).toHaveTextContent('Changes to Basic (version 1)')
    expect(within(screen.getByTestId('subscription-actions')).queryAllByRole('button')).toHaveLength(0)
  })
})

describe('Super Admin: free launch (Phase 17 D4)', () => {
  it('schedules paid mode only after the notices are explained and confirmed', async () => {
    let current = settings()
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscription-settings') return ok(current)
      if (method === 'POST' && path === '/admin/subscription-settings/paid-mode') {
        current = settings({ paid_mode_starts_at: '2099-03-31T18:30:00+00:00', updated_at: '2026-12-12T00:00:00+00:00' })
        return { status: 200, body: { success: true, data: current, message: 'Paid mode scheduled. Advocates will be notified before the date; nobody is charged automatically.' } }
      }
      return undefined
    })
    renderRoute('/admin/free-launch', admin(['billing.view', 'billing.edit']))

    expect(await screen.findByTestId('free-launch-facts')).toHaveTextContent('Not scheduled')
    await userEvent.click(screen.getByRole('button', { name: 'Schedule paid mode' }))
    const form = await screen.findByTestId('paid-mode-form')
    const explanation = within(form).getByTestId('paid-mode-explanation')
    expect(explanation).toHaveTextContent('notified 30, 7, 1 days before the date')
    expect(explanation).toHaveTextContent('Nobody is charged automatically.')
    const submit = within(form).getByRole('button', { name: 'Schedule paid mode' })
    fireEvent.change(within(form).getByLabelText('Paid mode starts on'), { target: { value: '2099-04-01' } })
    await userEvent.type(within(form).getByLabelText('Reason'), 'Launch period over')
    expect(submit).toBeDisabled()
    await userEvent.click(within(form).getByLabelText(/I understand/))
    await userEvent.click(submit)

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/subscription-settings/paid-mode')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/subscription-settings/paid-mode')[0])).toEqual({ starts_at: '2099-04-01', reason: 'Launch period over' })
    expect(await screen.findByRole('button', { name: 'Cancel scheduled paid mode' })).toBeInTheDocument()
  })

  it('saves the free launch entitlements: every feature as an empty list, unlimited limits as null', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/subscription-settings') return ok(settings({ free_launch_entitlements: { features: [], limits: { ai_daily_requests: 20 } } }))
      if (method === 'PUT' && path === '/admin/subscription-settings') return { status: 200, body: { success: true, data: settings(), message: 'Subscription settings saved.' } }
      return undefined
    })
    renderRoute('/admin/free-launch', admin(['billing.view', 'billing.edit']))

    const form = await screen.findByTestId('free-launch-settings')
    expect(within(form).getByLabelText('Advocates can buy plans')).toBeDisabled()
    expect(within(form).getByRole('textbox', { name: 'AI questions per day' })).toHaveValue('20')
    await userEvent.click(within(form).getByLabelText('Advocates can see paid plans'))
    await userEvent.click(within(form).getByLabelText('Advocates can buy plans'))
    await userEvent.clear(within(form).getByLabelText('Advance notices (days before)'))
    await userEvent.type(within(form).getByLabelText('Advance notices (days before)'), '14, 3')
    await userEvent.click(within(form).getByRole('button', { name: 'Save settings' }))

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/subscription-settings')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/subscription-settings')[0])).toEqual({
      plans_visible: true,
      purchases_enabled: true,
      proration_policy: 'none',
      paid_mode_notice_days: [14, 3],
      free_launch_entitlements: { features: [], limits: { ...NO_LIMITS, ai_daily_requests: 20 } },
    })
  })

  it('is read-only without billing.edit', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/subscription-settings' ? ok(settings()) : undefined))
    renderRoute('/admin/free-launch', admin(['billing.view']))
    expect(await screen.findByTestId('free-launch-facts')).toBeInTheDocument()
    expect(screen.queryByTestId('free-launch-actions')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull()
    expect(screen.getByLabelText('Advocates can see paid plans')).toBeDisabled()
  })
})

const complimentaryRow = (overrides: Partial<ComplimentaryRow> = {}): ComplimentaryRow => ({
  uuid: 'c-1',
  type: 'lifetime',
  status: 'active',
  starts_at: '2026-12-01T00:00:00+00:00',
  expires_at: null,
  days_left: null,
  reason: 'Founding member',
  granted_by: null,
  revoked_at: null,
  revoked_by: null,
  revoke_reason: null,
  created_at: '2026-12-01T00:00:00+00:00',
  advocate: { uuid: 'adv-1', name: 'Meera Iyer', email: null, phone: null, status: 'active' },
  plan: { uuid: 'plan-1', code: 'pro-monthly', name: 'Professional' },
  ...overrides,
})
const stats: ComplimentaryStats = { active: 1, advocates: 1, lifetime: 1, temporary: 0, expiring_7_days: 0, expiring_30_days: 0, scheduled: 0, expired: 0, revoked: 0 }

describe('Super Admin: complimentary access with plan entitlements (Phase 17 D5)', () => {
  it('changes the entitlements to every feature (plan null) or keeps them when nothing is chosen', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/complimentary') return ok(paged([complimentaryRow()]))
      if (method === 'GET' && path === '/admin/complimentary/stats') return ok(stats)
      if (method === 'GET' && path === '/admin/plans') return ok({ plans: [plan(), plan({ uuid: 'plan-old', name: 'Old', name_hi: null, status: 'archived' })], options })
      if (method === 'PATCH' && path === '/admin/billing/subscribers/adv-1/complimentary') return { status: 200, body: { success: true, data: {}, message: 'Complimentary access updated.' } }
      return undefined
    })
    renderRoute('/admin/complimentary', admin(['complimentary.view', 'complimentary.create', 'complimentary.edit', 'plans.view']))

    expect(await screen.findByText('Entitlements: Professional')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Meera Iyer' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Change expiry' }))
    const form = await screen.findByTestId('subscriber-action-changeComplimentary')
    const select = within(form).getByLabelText('Entitlements')
    await waitFor(() => expect(within(select).getByRole('option', { name: 'Features and limits of Professional' })).toBeInTheDocument())
    // Archived plans cannot be chosen.
    expect(within(select).queryByRole('option', { name: /Old/ })).toBeNull()
    expect(within(select).getByRole('option', { name: 'Keep the current entitlements' })).toBeInTheDocument()
    await userEvent.selectOptions(select, 'Every feature, no limits')
    fireEvent.change(within(form).getByLabelText('Valid until'), { target: { value: '2099-06-30' } })
    await userEvent.type(within(form).getByRole('textbox', { name: 'Reason' }), 'Family member')
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/billing/subscribers/adv-1/complimentary')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/billing/subscribers/adv-1/complimentary')[0])).toEqual({ type: 'temporary', expires_at: '2099-06-30', reason: 'Family member', plan: null })
  })
})

describe('Super Admin: subscription dashboard (Phase 17)', () => {
  it('shows only the cards the admin may see, from real records', async () => {
    mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/admin/subscriptions/trials') return ok(paged([], search.get('status') === 'trial' ? 4 : 2))
      if (method === 'GET' && path === '/admin/subscriptions/expiring') return ok(paged([{ ...subscription({ status: 'active', source: 'payment' }), user: person, days_left: 3 }], 1))
      if (method === 'GET' && path === '/admin/subscriptions') return ok(paged([]))
      return undefined
    })
    renderRoute('/admin/subscriptions', admin(['subscriptions.view']))

    expect(await screen.findByTestId('dashboard-trial-counts')).toHaveTextContent('Running trials4')
    expect(screen.getByTestId('dashboard-trial-counts')).toHaveTextContent('Ended trials2')
    expect(await screen.findByTestId('dashboard-expiring-list')).toHaveTextContent('Meera Joshi')
    // No billing or plan permission: no access counts, free launch or plan cards.
    expect(screen.queryByTestId('dashboard-access-counts')).toBeNull()
    expect(screen.queryByTestId('dashboard-free-launch-facts')).toBeNull()
    expect(screen.queryByTestId('dashboard-plan-counts')).toBeNull()
  })
})
