import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminReward, ReferralAnalyticsReport, ReferralProgramSettings } from '@/features/admin/referrals/types'
import type { MyReferralSummary, ReferralRewardItem } from '@/features/referrals/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  vi.unstubAllGlobals()
  await i18n.changeLanguage('en')
})

const admin = (permissions: string[]) =>
  makeUser(['super_admin'], [], {
    admin: { level: 'admin', role: 'custom', role_name: 'Growth', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
  })
const advocate = makeUser(['advocate'], ['portal.advocate.access'])

const settings = (overrides: Partial<ReferralProgramSettings> = {}): ReferralProgramSettings => ({
  enabled: false,
  open: false,
  referrer_reward_type: null,
  referrer_reward_value: 0,
  referee_reward_type: null,
  referee_reward_value: 0,
  reward_feature_key: null,
  coupon_discount_type: 'percent',
  qualification_rule: 'verified_phone_and_cases',
  qualification_min_cases: 1,
  eligible_referee_roles: ['advocate'],
  reward_expiry_days: 90,
  max_rewards_per_referrer: null,
  starts_at: null,
  ends_at: null,
  updated_at: '2026-12-10T10:00:00+00:00',
  options: {
    reward_types: ['discount_coupon', 'extra_days', 'extra_ai', 'feature_access'],
    qualification_rules: ['verified_phone_and_cases', 'first_payment'],
    roles: ['advocate', 'client'],
    coupon_discount_types: ['percent', 'fixed'],
  },
  ...overrides,
})

const reward = (overrides: Partial<AdminReward> = {}): AdminReward => ({
  uuid: '11111111-1111-4111-8111-111111111111',
  referral: '22222222-2222-4222-8222-222222222222',
  beneficiary: 'referrer',
  type: 'extra_days',
  value: 30,
  feature_key: null,
  discount_type: null,
  status: 'granted',
  pending_reason: null,
  expires_at: '2027-03-10T00:00:00+00:00',
  granted_at: '2026-12-10T10:00:00+00:00',
  revoked_at: null,
  user: { uuid: 'u-1', name: 'Asha K.', role: 'advocate' },
  ...overrides,
})

const report = (): ReferralAnalyticsReport => ({
  from: '2026-11-13',
  to: '2026-12-12',
  timezone: 'Asia/Kolkata',
  totals: { registrations: 12, qualified: 5, rewarded: 4, rejected: 2, conversion_percent: 41.7, rewards_granted: 6 },
  cohort_status: { registered: 5, qualified: 1, rewarded: 4, rejected: 2 },
  rejection_reasons: { self_referral: 1, same_phone: 1 },
  rewards: [{ type: 'extra_days', status: 'granted', count: 6, value: 180 }],
  top_referrers: [
    { user: { uuid: 'u-1', name: 'Asha K.' }, registrations: 7, qualified: 3 },
    { user: { uuid: 'u-2', name: 'Ravi S.' }, registrations: 5, qualified: 2 },
  ],
  by_campaign: [{ campaign: { uuid: 'c-1', name: 'Diwali drive' }, registrations: 12, qualified: 5, rewarded: 4 }],
  by_day: [
    { date: '2026-12-10', registrations: 4, qualified: 1 },
    { date: '2026-12-11', registrations: 8, qualified: 4 },
  ],
})

const summary = (overrides: Partial<MyReferralSummary> = {}): MyReferralSummary => ({
  enabled: true,
  code: 'ABCD2345',
  link: 'https://app.example.test/register?ref=ABCD2345',
  rewards: { referrer: { type: 'extra_days', value: 30 }, referee: { type: 'extra_ai', value: 100 } },
  qualification: { rule: 'verified_phone_and_cases', min_cases: 2 },
  ends_at: null,
  counts: { invited: 1, qualified: 1, rewards_granted: 1 },
  ...overrides,
})

const myCoupon: ReferralRewardItem = {
  uuid: '33333333-3333-4333-8333-333333333333',
  beneficiary: 'referee',
  type: 'discount_coupon',
  value: 20,
  feature_key: null,
  discount_type: 'percent',
  status: 'granted',
  pending_reason: null,
  expires_at: '2027-03-10T00:00:00+00:00',
  granted_at: '2026-12-10T10:00:00+00:00',
  revoked_at: null,
  coupon_code: 'REF-7KQ2',
}

describe('referral program (Super Admin)', () => {
  it('saves the settings with typed values (fixed coupon in paise) and keeps the no-cash note', async () => {
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/referrals/settings') return ok(settings())
      if (method === 'GET' && path === '/admin/referrals/campaigns') return ok({ items: [] })
      if (method === 'PUT' && path === '/admin/referrals/settings') return { body: { success: true, data: settings({ ...(body as object), open: true, updated_at: 'later' }), message: 'Referral program settings saved.' } }
      return undefined
    })
    renderRoute('/admin/referrals', admin(['referrals.view', 'referrals.edit']))

    const form = await screen.findByTestId('referral-settings-form')
    expect(within(form).getByTestId('no-cash-rewards')).toHaveTextContent('No cash rewards and no wallet')
    await userEvent.click(within(form).getByLabelText('Referral program is on'))
    await userEvent.selectOptions(within(form).getByLabelText('Reward for the inviter'), 'extra_days')
    await userEvent.type(within(form).getByTestId('referrer-value'), '30')
    await userEvent.selectOptions(within(form).getByLabelText('Reward for the invited person'), 'discount_coupon')
    await userEvent.selectOptions(within(form).getByLabelText('Coupon discount'), 'fixed')
    await userEvent.type(within(form).getByTestId('referee-value'), '200')
    await userEvent.click(within(form).getByLabelText('Client'))
    await userEvent.clear(within(form).getByLabelText('Minimum cases (advocates)'))
    await userEvent.type(within(form).getByLabelText('Minimum cases (advocates)'), '3')
    await userEvent.type(within(form).getByLabelText('Maximum rewarded invites per person (optional)'), '10')
    await userEvent.click(within(form).getByRole('button', { name: 'Save settings' }))

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/referrals/settings')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/referrals/settings')[0])).toEqual({
      enabled: true,
      referrer_reward_type: 'extra_days',
      referrer_reward_value: 30,
      referee_reward_type: 'discount_coupon',
      referee_reward_value: 20000,
      reward_feature_key: null,
      coupon_discount_type: 'fixed',
      qualification_rule: 'verified_phone_and_cases',
      qualification_min_cases: 3,
      eligible_referee_roles: ['advocate', 'client'],
      reward_expiry_days: 90,
      max_rewards_per_referrer: 10,
      starts_at: null,
      ends_at: null,
    })
    expect(await screen.findByText('Referral program settings saved.')).toBeInTheDocument()
  })

  it('does not send a percent coupon above 100 and asks for the feature of a feature reward', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/referrals/settings') return ok(settings())
      if (method === 'GET' && path === '/admin/referrals/campaigns') return ok({ items: [] })
      return undefined
    })
    renderRoute('/admin/referrals', admin(['referrals.view', 'referrals.edit']))
    const form = await screen.findByTestId('referral-settings-form')
    await userEvent.selectOptions(within(form).getByLabelText('Reward for the inviter'), 'discount_coupon')
    await userEvent.type(within(form).getByTestId('referrer-value'), '150')
    await userEvent.selectOptions(within(form).getByLabelText('Reward for the invited person'), 'feature_access')
    await userEvent.type(within(form).getByTestId('referee-value'), '14')
    await userEvent.click(within(form).getByRole('button', { name: 'Save settings' }))
    expect(await within(form).findByText('Enter a percent from 1 to 100.')).toBeInTheDocument()
    expect(within(form).getByText('Choose the feature for the feature access reward.')).toBeInTheDocument()
    expect(calls(fetchMock, 'PUT', '/admin/referrals/settings')).toHaveLength(0)
  })

  it('hides editing without referrals.edit and hides the growth items without referrals.view', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/referrals/settings') return ok(settings({ enabled: true, open: true, referrer_reward_type: 'extra_ai', referrer_reward_value: 50 }))
      if (method === 'GET' && path === '/admin/referrals/campaigns') return ok({ items: [] })
      return undefined
    })
    const view = renderRoute('/admin/referrals', admin(['referrals.view']))
    expect(await screen.findByTestId('program-state')).toHaveTextContent('Open')
    expect(screen.getByTestId('referral-status')).toHaveTextContent('50 extra AI requests')
    expect(screen.getByText(/You can view these settings/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull()
    expect(screen.queryByTestId('new-campaign')).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Referral analytics' }).length).toBeGreaterThan(0)
    view.unmount()

    mockApi(() => undefined)
    renderRoute('/admin/analytics/growth', admin(['analytics.view']))
    await screen.findByTestId('admin-user-growth')
    expect(screen.queryByRole('link', { name: 'Referral program' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Rewards' })).toBeNull()
  })

  it('creates a campaign', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/referrals/settings') return ok(settings())
      if (method === 'GET' && path === '/admin/referrals/campaigns') return ok({ items: [] })
      if (method === 'POST' && path === '/admin/referrals/campaigns') return { status: 201, body: { success: true, data: {}, message: 'Campaign saved.' } }
      return undefined
    })
    renderRoute('/admin/referrals', admin(['referrals.view', 'referrals.edit']))
    await userEvent.click(await screen.findByTestId('new-campaign'))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Diwali drive')
    const start = within(dialog).getByLabelText(/^Starts on/)
    await userEvent.clear(start)
    await userEvent.type(start, '2026-12-20')
    await userEvent.type(within(dialog).getByLabelText('Maximum rewarded invites (optional)'), '50')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save campaign' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/referrals/campaigns')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/referrals/campaigns')[0])).toEqual({
      name: 'Diwali drive',
      starts_at: '2026-12-20',
      ends_at: null,
      max_rewarded_referrals: 50,
      is_active: true,
    })
  })
})

describe('referral rewards (Super Admin)', () => {
  it('revokes only with a reason and warns that extra days are kept', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/referrals/rewards')
        return ok(paged([reward(), reward({ uuid: '44444444-4444-4444-8444-444444444444', status: 'revoked', revoked_at: '2026-12-11T10:00:00+00:00', revoke_reason: 'Duplicate account', benefit_reversed: false, user: { uuid: 'u-2', name: 'Ravi S.', role: 'advocate' } })]))
      if (method === 'POST' && path === '/admin/referrals/rewards/11111111-1111-4111-8111-111111111111/revoke') return { body: { success: true, data: reward({ status: 'revoked' }), message: 'Reward revoked.' } }
      return undefined
    })
    renderRoute('/admin/referrals/rewards', admin(['referrals.view', 'referrals.edit']))

    expect(await screen.findByTestId('benefit-kept-44444444-4444-4444-8444-444444444444')).toHaveTextContent('Benefit not taken back')
    // Only the granted reward can be revoked.
    const revokeButtons = screen.getAllByRole('button', { name: /Revoke the reward of/ })
    expect(revokeButtons).toHaveLength(1)
    await userEvent.click(revokeButtons[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Extra days already added to the subscription are not taken back/)).toBeInTheDocument()
    const confirm = within(dialog).getByRole('button', { name: 'Revoke' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'ab')
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'use found')
    expect(confirm).toBeEnabled()
    await userEvent.click(confirm)
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/referrals/rewards/11111111-1111-4111-8111-111111111111/revoke')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/referrals/rewards/11111111-1111-4111-8111-111111111111/revoke')[0])).toEqual({ reason: 'abuse found' })
  })

  it('shows no revoke action without referrals.edit', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/referrals/rewards' ? ok(paged([reward()])) : undefined))
    renderRoute('/admin/referrals/rewards', admin(['referrals.view']))
    expect(await screen.findByText('30 extra subscription days')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Revoke the reward of/ })).toBeNull()
  })
})

describe('referral analytics (Super Admin)', () => {
  it('shows totals, masked names and exports the filtered referrals', async () => {
    const createObjectURL = vi.fn(() => 'blob:csv')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/referrals/analytics') return ok(report())
      if (method === 'GET' && path === '/admin/referrals/campaigns') return ok({ items: [] })
      if (method === 'GET' && path === '/admin/referrals')
        return ok(
          paged([
            {
              uuid: 'r-1',
              referrer: { uuid: 'u-1', name: 'Asha K.', role: 'advocate' },
              referee: { uuid: 'u-3', name: 'Meera P.', role: 'client' },
              code: 'ABCD2345',
              campaign: null,
              status: 'rejected',
              rejection_reason: 'same_phone',
              registered_at: '2026-12-10T10:00:00+00:00',
              qualified_at: null,
              rewarded_at: null,
              rejected_at: '2026-12-10T10:00:00+00:00',
              last_checked_at: null,
              rewards: [],
            },
          ]),
        )
      if (method === 'GET' && path === '/admin/referrals/export') return { body: 'csv' }
      return undefined
    })
    renderRoute('/admin/referrals/analytics', admin(['referrals.view', 'analytics.export']))

    const totals = await screen.findByTestId('referral-totals')
    expect(within(totals).getByText('41.7%')).toBeInTheDocument()
    const top = screen.getByTestId('top-referrers')
    expect(within(top).getByText('Asha K.')).toBeInTheDocument()
    expect(within(top).getByText('Ravi S.')).toBeInTheDocument()
    expect(screen.getByTestId('by-campaign')).toHaveTextContent('Diwali drive')
    expect(screen.getByTestId('rejection-reasons')).toHaveTextContent('Own code used')
    const list = screen.getByTestId('referral-list')
    expect(await within(list).findByText('Meera P.')).toBeInTheDocument()
    expect(within(list).getByText('Same mobile number as the inviter', { selector: 'span' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/@|\+91/)

    await userEvent.selectOptions(within(list).getByLabelText('Status'), 'rejected')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/referrals').some(({ url }) => url.searchParams.get('status') === 'rejected')).toBe(true))
    await userEvent.click(screen.getByTestId('export-referrals'))
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
    const exported = calls(fetchMock, 'GET', '/admin/referrals/export')[0].url.searchParams
    expect(exported.get('status')).toBe('rejected')
    expect(exported.get('from')).toBeTruthy()
  })

  it('hides the export without analytics.export', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/referrals/analytics') return ok(report())
      if (method === 'GET' && path === '/admin/referrals/campaigns') return ok({ items: [] })
      if (method === 'GET' && path === '/admin/referrals') return ok(paged([]))
      return undefined
    })
    renderRoute('/admin/referrals/analytics', admin(['referrals.view']))
    await screen.findByTestId('referral-totals')
    expect(screen.queryByTestId('export-referrals')).toBeNull()
  })
})

describe('invite and earn (advocates; clients use the mobile app)', () => {
  it('copies the invite link and shows rewards with the coupon code', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/billing/referral') return ok(summary())
      if (method === 'GET' && path === '/billing/referral/referrals')
        return ok(paged([{ uuid: 'r-1', referee: 'Meera P.', status: 'qualified', registered_at: '2026-12-10T10:00:00+00:00', qualified_at: '2026-12-11T10:00:00+00:00', rewarded_at: null }]))
      if (method === 'GET' && path === '/billing/referral/rewards') return ok(paged([myCoupon]))
      return undefined
    })
    renderRoute('/advocate/invite', advocate)

    expect(await screen.findByTestId('referral-code')).toHaveTextContent('ABCD2345')
    expect(screen.getByTestId('invite-how')).toHaveTextContent('30 extra subscription days')
    expect(screen.getByTestId('invite-how')).toHaveTextContent('100 extra AI requests')
    expect(screen.getByTestId('qualification')).toHaveTextContent('2 cases')
    expect((screen.getByTestId('share-text') as HTMLTextAreaElement).value).toContain('https://app.example.test/register?ref=ABCD2345')
    await userEvent.click(screen.getByTestId('copy-link'))
    expect(writeText).toHaveBeenCalledWith('https://app.example.test/register?ref=ABCD2345')
    expect(await screen.findByTestId('copy-link')).toHaveTextContent('Link copied')

    expect(await screen.findByText('Meera P.')).toBeInTheDocument()
    const coupon = await screen.findByTestId('coupon-code')
    expect(coupon).toHaveTextContent('REF-7KQ2')
    expect(screen.getByText('20% off a subscription')).toBeInTheDocument()
    expect(within(coupon).getByRole('link', { name: 'Use at checkout' })).toHaveAttribute('href', '/advocate/subscription?tab=plans')
    expect(screen.getByTestId('no-cash-note')).toHaveTextContent('never cash')
  })

  it('falls back to a hidden text area when the clipboard API is missing', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    const exec = vi.fn(() => true)
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true })
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/billing/referral') return ok(summary({ counts: { invited: 0, qualified: 0, rewards_granted: 0 } }))
      if (method === 'GET' && path === '/billing/referral/referrals') return ok(paged([]))
      if (method === 'GET' && path === '/billing/referral/rewards') return ok(paged([]))
      return undefined
    })
    renderRoute('/advocate/invite', advocate)
    await userEvent.click(await screen.findByTestId('copy-code'))
    expect(exec).toHaveBeenCalledWith('copy')
    expect(await screen.findByTestId('copy-code')).toHaveTextContent('Code copied')
  })

  it('says honestly when the program is off: no code and no figures', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/billing/referral'
        ? ok({ enabled: false, code: null, link: null, rewards: null, qualification: null, ends_at: null, counts: { invited: 0, qualified: 0, rewards_granted: 0 } })
        : undefined,
    )
    renderRoute('/advocate/invite', advocate)
    expect(await screen.findByTestId('program-closed')).toHaveTextContent('The referral program is not available right now')
    expect(screen.queryByTestId('referral-code')).toBeNull()
    expect(screen.queryByTestId('invite-counts')).toBeNull()
    expect(screen.queryByTestId('invite-how')).toBeNull()
  })

  it('is linked from the settings page', async () => {
    mockApi(() => undefined)
    renderRoute('/advocate/settings', advocate)
    const card = await screen.findByTestId('invite-settings-card')
    expect(within(card).getByRole('link', { name: 'Open invite and earn' })).toHaveAttribute('href', '/advocate/invite')
  })

  it('renders in Hindi', async () => {
    await i18n.changeLanguage('hi')
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/billing/referral'
        ? ok({ enabled: false, code: null, link: null, rewards: null, qualification: null, ends_at: null, counts: { invited: 0, qualified: 0, rewards_granted: 0 } })
        : undefined,
    )
    renderRoute('/advocate/invite', makeUser(['advocate'], ['portal.advocate.access'], { locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'आमंत्रित करें और पुरस्कार पाएँ' })).toBeInTheDocument()
    expect(await screen.findByTestId('program-closed')).toHaveTextContent('रेफ़रल कार्यक्रम अभी उपलब्ध नहीं है')
  })
})

describe('registration with an invite link', () => {
  it('sends the referral code from ?ref= and shows a small note', async () => {
    const fetchMock = mockApi(({ method, path }) =>
      method === 'POST' && path === '/auth/register/email' ? { status: 201, body: { success: true, data: { user: makeUser(['advocate']) } } } : undefined,
    )
    renderRoute('/register?ref=abcd-2345')
    expect(await screen.findByTestId('referral-note')).toHaveTextContent('Invited with the referral code ABCD2345.')
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await userEvent.type(screen.getByLabelText('Email address'), 'asha@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough-1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'long-enough-1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/auth/register/email')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/auth/register/email')[0])).toMatchObject({ referral_code: 'ABCD2345', email: 'asha@example.test' })
  })

  it('sends no referral code without ?ref=', async () => {
    const fetchMock = mockApi(({ method, path }) =>
      method === 'POST' && path === '/auth/register/email' ? { status: 201, body: { success: true, data: { user: makeUser(['advocate']) } } } : undefined,
    )
    renderRoute('/register')
    await userEvent.type(await screen.findByLabelText('Full name'), 'Asha Rao')
    expect(screen.queryByTestId('referral-note')).toBeNull()
    await userEvent.type(screen.getByLabelText('Email address'), 'asha@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough-1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'long-enough-1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/auth/register/email')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/auth/register/email')[0])).not.toHaveProperty('referral_code')
  })
})
