import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AdminFeature, AdminFeatureOverride, AiHealthReport, AdminAiUserUsageDetail, ComplimentaryRow, ComplimentaryStats } from '@/features/admin/platform/types'
import type { AdminAiUserUsage } from '@/features/ai/adminTypes'
import { aiRequestError } from '@/features/ai/format'
import { notificationHref } from '@/features/notifications/links'
import { ApiError } from '@/lib/api/client'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const summary = (permissions: string[]) => ({
  level: 'admin' as const,
  role: 'custom',
  role_name: 'Custom',
  permissions: ['dashboard.view', ...permissions],
  session_active: true,
  reauth_fresh: true,
})
const admin = (permissions: string[]) => makeUser(['super_admin'], [], { admin: summary(permissions) })

const noOverrides = { user: { total: 0, active: 0 }, role: { total: 0, active: 0 }, plan: { total: 0, active: 0 } }

const feature = (overrides: Partial<AdminFeature> = {}): AdminFeature => ({
  key: 'ai_assistant',
  name: 'Legal AI assistant',
  controllable: true,
  env_default: true,
  setting: null,
  enabled: true,
  source: 'default',
  requires_verification: false,
  beta: false,
  coming_soon_en: null,
  coming_soon_hi: null,
  overrides: { ...noOverrides, role: { total: 1, active: 1 } },
  updated_at: null,
  updated_by: null,
  ...overrides,
})

const features = () => [feature(), feature({ key: 'documents', name: 'Documents', controllable: false, overrides: noOverrides })]

const roleOverride: AdminFeatureOverride = {
  uuid: '11111111-1111-4111-8111-111111111111',
  feature: 'ai_assistant',
  scope: 'role',
  target: { type: 'role', role: 'client' },
  enabled: false,
  active: true,
  reason: 'Clients do not use it yet',
  expires_at: null,
  created_by: { uuid: 'a-1', name: 'Asha Rao' },
  created_at: '2026-12-10T10:00:00+00:00',
  updated_at: '2026-12-10T10:00:00+00:00',
}

describe('Super Admin: feature control (Phase 16)', () => {
  it('switches a feature off after the password is confirmed again; non-controllable features are read-only', async () => {
    let reauthed = false
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/features') return ok({ features: features(), precedence: ['global', 'user', 'role', 'plan', 'verification'] })
      if (method === 'POST' && path === '/admin/session/reauth') {
        reauthed = true
        return ok({ reauth_fresh: true })
      }
      if (method === 'PATCH' && path === '/admin/features/ai_assistant') {
        return reauthed
          ? { status: 200, body: { success: true, data: feature({ setting: false, enabled: false, source: 'global' }), message: 'Feature setting saved.' } }
          : { status: 403, body: { success: false, code: 'reauth_required', message: 'Enter your password again to continue.' } }
      }
      return undefined
    })
    renderRoute('/admin/features', admin(['features.view', 'features.edit']))

    const documents = await screen.findByTestId('feature-documents')
    expect(within(documents).getByTestId('not-controllable')).toHaveTextContent('cannot be switched from the console')
    expect(within(documents).queryByRole('button', { name: 'Change Documents' })).toBeNull()

    const ai = screen.getByTestId('feature-ai_assistant')
    expect(within(ai).getByText('Configured default (On)')).toBeInTheDocument()
    expect(within(ai).getByTestId('override-counts')).toHaveTextContent('Role 1 / 1')
    await userEvent.click(within(ai).getByRole('button', { name: 'Change Legal AI assistant' }))
    const form = within(ai).getByTestId('feature-setting-form')
    await userEvent.selectOptions(within(form).getByLabelText('Global state'), 'off')
    expect(within(form).getByText(/No data is deleted/)).toBeInTheDocument()
    await userEvent.type(within(form).getByLabelText('Reason'), 'Provider outage')
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

    const dialog = await screen.findByTestId('admin-reauth')
    await userEvent.type(within(dialog).getByLabelText('Password'), 'not-a-real-secret')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/features/ai_assistant')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/features/ai_assistant')[1])).toEqual({ enabled: false, requires_verification: false, beta: false, coming_soon_en: null, coming_soon_hi: null, reason: 'Provider outage' })
    expect(await screen.findByText('Feature setting saved.')).toBeInTheDocument()
  })

  it('adds an override for one account found through the search and removes another with a reason', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/admin/features') return ok({ features: features(), precedence: [] })
      if (method === 'GET' && path === '/admin/features/ai_assistant/overrides') return ok(paged([roleOverride]))
      if (method === 'GET' && path === '/admin/search' && search.get('q') === 'Meera')
        return ok({
          items: [
            { type: 'advocate', uuid: '22222222-2222-4222-8222-222222222222', title: 'Meera Iyer', subtitle: 'm***@example.test' },
            { type: 'ticket', uuid: 't-1', title: 'Meera ticket', subtitle: 'T-1' },
          ],
        })
      if (method === 'POST' && path === '/admin/features/ai_assistant/overrides') return { status: 201, body: { success: true, data: roleOverride, message: 'Override saved.' } }
      if (method === 'DELETE' && path === `/admin/features/overrides/${roleOverride.uuid}`) return { status: 200, body: { success: true, data: null, message: 'Override removed.' } }
      return undefined
    })
    renderRoute('/admin/features', admin(['features.view', 'features.edit', 'advocates.view']))

    await userEvent.click(await screen.findByRole('button', { name: 'Overrides of Legal AI assistant' }))
    const card = await screen.findByTestId('feature-overrides')
    expect(await within(card).findByText('Clients')).toBeInTheDocument()

    await userEvent.click(within(card).getByRole('button', { name: 'Add override' }))
    const form = within(card).getByTestId('override-form')
    await userEvent.type(within(form).getByLabelText('Account'), 'Meera')
    // Only advocates and clients are offered (a ticket from the same search is not).
    await userEvent.click(await within(form).findByRole('button', { name: /Meera Iyer/ }))
    expect(within(form).queryByText('Meera ticket')).toBeNull()
    await userEvent.selectOptions(within(form).getByLabelText('Feature for this target'), 'on')
    await userEvent.type(within(form).getByLabelText('Reason'), 'Pilot user')
    await userEvent.click(within(form).getByRole('button', { name: 'Save override' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/features/ai_assistant/overrides')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/features/ai_assistant/overrides')[0])).toEqual({
      scope: 'user',
      target: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      reason: 'Pilot user',
    })

    await userEvent.click(within(card).getByRole('button', { name: 'Remove the override for Clients' }))
    const remove = within(card).getByTestId('override-remove-form')
    await userEvent.type(within(remove).getByLabelText('Reason'), 'Clients may use it now')
    await userEvent.click(within(remove).getByRole('button', { name: 'Remove override' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', `/admin/features/overrides/${roleOverride.uuid}`)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'DELETE', `/admin/features/overrides/${roleOverride.uuid}`)[0])).toEqual({ reason: 'Clients may use it now' })
  })

  it('shows the effective features of one account in the preview', async () => {
    const uuid = '33333333-3333-4333-8333-333333333333'
    mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/admin/features') return ok({ features: features(), precedence: [] })
      if (method === 'GET' && path === '/admin/features/preview' && search.get('user') === uuid)
        return ok({
          user: { uuid, name: 'Kiran Das', roles: ['advocate'] },
          features: [
            { key: 'ai_assistant', name: 'Legal AI assistant', enabled: false, reason: 'verification_required', source: 'verification' },
            { key: 'messaging', name: 'Chat', enabled: true, reason: null, source: 'default' },
          ],
        })
      return undefined
    })
    renderRoute('/admin/settings?tab=features&view=preview', admin(['features.view']))

    // An account ID can be pasted when the admin cannot search people.
    await userEvent.type(await screen.findByLabelText('Account'), uuid)
    await userEvent.click(screen.getByRole('button', { name: 'Use this account ID' }))
    const result = await screen.findByTestId('preview-ai_assistant')
    expect(within(result).getByText('Needs verification')).toBeInTheDocument()
    expect(within(result).getByText('Decided by: verification requirement')).toBeInTheDocument()
    expect(within(screen.getByTestId('preview-messaging')).getByText('On')).toBeInTheDocument()
  })

  it('hides every change control without features.edit', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/features') return ok({ features: features(), precedence: [] })
      if (method === 'GET' && path === '/admin/features/ai_assistant/overrides') return ok(paged([roleOverride]))
      return undefined
    })
    renderRoute('/admin/features', admin(['features.view']))

    const ai = await screen.findByTestId('feature-ai_assistant')
    expect(within(ai).queryByRole('button', { name: 'Change Legal AI assistant' })).toBeNull()
    await userEvent.click(within(ai).getByRole('button', { name: 'Overrides of Legal AI assistant' }))
    const card = await screen.findByTestId('feature-overrides')
    expect(await within(card).findByText('Clients')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Add override' })).toBeNull()
    expect(within(card).queryByRole('button', { name: /Remove the override/ })).toBeNull()
  })

  it('stays in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    await i18n.changeLanguage('hi')
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/features' ? ok({ features: features(), precedence: [] }) : undefined))
    renderRoute('/admin/features', makeUser(['super_admin'], [], { admin: summary(['features.view']), locale: 'hi' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(within(await screen.findByTestId('feature-ai_assistant')).getByText('Legal AI assistant')).toBeInTheDocument()
  })
})

const row = (overrides: Partial<ComplimentaryRow> = {}): ComplimentaryRow => ({
  uuid: 'c-1',
  type: 'temporary',
  status: 'active',
  starts_at: '2026-12-01T00:00:00+00:00',
  expires_at: '2027-01-31T18:29:59+00:00',
  days_left: 50,
  reason: 'Bar association pilot',
  granted_by: { uuid: 'a-1', name: 'Asha Rao' },
  revoked_at: null,
  revoked_by: null,
  revoke_reason: null,
  created_at: '2026-12-01T00:00:00+00:00',
  advocate: { uuid: 'adv-1', name: 'Meera Iyer', email: 'meera@example.test', phone: null, status: 'active' },
  ...overrides,
})

const stats: ComplimentaryStats = { active: 3, advocates: 3, lifetime: 1, temporary: 2, expiring_7_days: 1, expiring_30_days: 2, scheduled: 0, expired: 4, revoked: 1 }

describe('Super Admin: complimentary access list (Phase 16)', () => {
  it('lists grants with figures and filters, and revokes one through the Phase 11 form', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/complimentary') return ok(paged([row(), row({ uuid: 'c-2', status: 'revoked', days_left: null, revoked_at: '2026-12-05T10:00:00+00:00', advocate: { ...row().advocate!, uuid: 'adv-2', name: 'Kiran Das' } })]))
      if (method === 'GET' && path === '/admin/complimentary/stats') return ok(stats)
      if (method === 'DELETE' && path === '/admin/billing/subscribers/adv-1/complimentary') return { status: 200, body: { success: true, data: {}, message: 'Complimentary access revoked.' } }
      return undefined
    })
    renderRoute('/admin/complimentary', admin(['complimentary.view', 'complimentary.create', 'complimentary.edit']))

    expect(await screen.findByText('Meera Iyer')).toBeInTheDocument()
    const figures = await screen.findByTestId('complimentary-stats')
    expect(within(figures).getByText('Ending within 30 days')).toBeInTheDocument()
    expect(within(figures).getByText('1 within 7 days')).toBeInTheDocument()
    expect(screen.getByText('50 days left')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'revoked')
    await waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/admin/complimentary?') && String(input).includes('status=revoked'))).toBe(true))

    // The revoked grant can be reactivated, the current one changed or revoked; no subscriber link without billing access.
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Kiran Das' }))
    expect(screen.getByRole('menuitem', { name: 'Reactivate' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Open subscriber page' })).toBeNull()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Meera Iyer' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Revoke' }))
    const form = await screen.findByTestId('subscriber-action-revoke')
    await userEvent.type(within(form).getByLabelText('Reason'), 'Pilot ended')
    await userEvent.click(within(form).getByRole('button', { name: 'Revoke access' }))

    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/admin/billing/subscribers/adv-1/complimentary')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'DELETE', '/admin/billing/subscribers/adv-1/complimentary')[0])).toEqual({ reason: 'Pilot ended' })
    expect(await screen.findByText('Complimentary access revoked.')).toBeInTheDocument()
  })

  it('shows no grant button or row actions with view permission only', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/complimentary') return ok(paged([row()]))
      if (method === 'GET' && path === '/admin/complimentary/stats') return ok(stats)
      return undefined
    })
    renderRoute('/admin/complimentary', admin(['complimentary.view']))

    expect(await screen.findByText('Meera Iyer')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Grant access' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Actions for Meera Iyer' })).toBeNull()
  })
})

const health: AiHealthReport = {
  range: { from: '2026-12-06', to: '2026-12-12', timezone: 'Asia/Kolkata' },
  thresholds: { degraded: 0.1, failing: 0.5, min_calls: 3 },
  providers: [
    {
      provider: 'ollama',
      label: 'Ollama (local)',
      enabled: true,
      usable: true,
      external: false,
      in_chain: true,
      status: 'degraded',
      calls: 10,
      succeeded: 8,
      failed: 2,
      failure_rate: 0.2,
      avg_latency_ms: 850,
      max_latency_ms: 2100,
      last_success_at: '2026-12-12T05:00:00+00:00',
      last_error_at: '2026-12-12T04:00:00+00:00',
      last_error_code: 'timeout',
      errors: [{ error_code: 'timeout', total: 2 }],
      last_tested_at: null,
      last_test_status: null,
      last_test_error: null,
    },
  ],
}

const usageRow: AdminAiUserUsage = {
  user: { uuid: 'adv-1', name: 'Meera Iyer', email: 'meera@example.test', phone: null },
  requests: 12,
  total_tokens: 3400,
  cost: 0.02,
  last_used_at: '2026-12-12T05:00:00+00:00',
  limits: { daily_request_limit: 20, monthly_request_limit: 200, daily_token_limit: null, monthly_token_limit: null },
  limit_overrides: { daily_request_limit: null, monthly_request_limit: null, daily_token_limit: null, monthly_token_limit: null },
  external_consent_at: null,
}

const window = (overrides = {}) => ({
  requests: 12,
  request_limit: 25,
  tokens: 3400,
  token_limit: null,
  remaining_requests: 13,
  remaining_tokens: null,
  extra_requests: 5,
  extra_tokens: 0,
  resets_at: '2026-12-12T18:30:00+00:00',
  ...overrides,
})

const userUsage: AdminAiUserUsageDetail = {
  user: { uuid: 'adv-1', name: 'Meera Iyer', email: 'meera@example.test' },
  range: { from: '2026-12-11', to: '2026-12-12', timezone: 'Asia/Kolkata' },
  current: { daily: window(), monthly: window({ request_limit: 200, remaining_requests: 188, extra_requests: 0 }) },
  pending: 0,
  by_day: [
    { date: '2026-12-11', requests: 4, attempts: 4, failed: 0, total_tokens: 1000 },
    { date: '2026-12-12', requests: 12, attempts: 13, failed: 1, total_tokens: 3400 },
  ],
  adjustments: [
    {
      uuid: '44444444-4444-4444-8444-444444444444',
      period: 'day',
      period_key: '2026-12-12',
      in_force: true,
      extra_requests: 5,
      extra_tokens: 0,
      reason: 'Hearing preparation',
      created_by: { uuid: 'a-1', name: 'Asha Rao' },
      created_at: '2026-12-12T04:00:00+00:00',
      cancelled_at: null,
      cancelled_by: null,
      cancel_reason: null,
    },
  ],
}

describe('Super Admin: AI management additions (Phase 16)', () => {
  it('shows provider health from the recorded requests and hides changes without ai.edit', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/providers') return ok({ providers: [] })
      if (method === 'GET' && path === '/admin/ai/health') return ok(health)
      return undefined
    })
    renderRoute('/admin/ai/providers', admin(['ai.view']))

    const card = await screen.findByTestId('ai-health')
    expect(await within(card).findByText('Degraded')).toBeInTheDocument()
    expect(within(card).getByText('2 (20 %)')).toBeInTheDocument()
    expect(within(card).getByTestId('ai-health-errors')).toHaveTextContent('Ollama (local)')
    expect(screen.getByTestId('ai-read-only')).toBeInTheDocument()
  })

  it('adds and withdraws extra allowance for one advocate', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/usage')
        return ok({ range: { from: '2026-11-13', to: '2026-12-12', timezone: 'Asia/Kolkata' }, totals: { requests: 0, attempts: 0, succeeded: 0, failed: 0, fallback_attempts: 0, input_tokens: 0, output_tokens: 0, total_tokens: 0, cost: 0, currency: 'USD', users: 0 }, by_provider: [], by_day: [], errors: [] })
      if (method === 'GET' && path === '/admin/ai/usage/users') return ok(paged([usageRow]))
      if (method === 'GET' && path === '/admin/ai/users/adv-1/usage') return ok(userUsage)
      if (method === 'POST' && path === '/admin/ai/users/adv-1/adjustments') return { status: 201, body: { success: true, data: userUsage.adjustments[0], message: 'Extra AI usage added.' } }
      if (method === 'POST' && path === `/admin/ai/adjustments/${userUsage.adjustments[0].uuid}/cancel`) return { status: 200, body: { success: true, data: userUsage.adjustments[0], message: 'Extra AI usage withdrawn.' } }
      return undefined
    })
    renderRoute('/admin/ai/usage', admin(['ai.view', 'ai.edit']))

    await userEvent.click(await screen.findByRole('button', { name: 'AI usage of Meera Iyer' }))
    const panel = await screen.findByTestId('ai-user-usage')
    expect(await within(panel).findByText('Left: 13 questions · No limit tokens')).toBeInTheDocument()
    expect(within(panel).getByText('Extra allowance: +5 questions · +0 tokens')).toBeInTheDocument()

    await userEvent.click(within(panel).getByRole('button', { name: 'Add extra allowance' }))
    const form = within(panel).getByTestId('ai-adjustment-form')
    await userEvent.click(within(form).getByRole('radio', { name: 'This month' }))
    await userEvent.type(within(form).getByLabelText('Extra questions'), '50')
    await userEvent.type(within(form).getByLabelText('Reason'), 'Large brief this month')
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/users/adv-1/adjustments')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/users/adv-1/adjustments')[0])).toEqual({ period: 'month', extra_requests: 50, reason: 'Large brief this month' })

    const adjustment = within(panel).getByTestId(`adjustment-${userUsage.adjustments[0].uuid}`)
    await userEvent.click(within(adjustment).getByRole('button', { name: 'Withdraw' }))
    await userEvent.type(within(adjustment).getByLabelText('Reason'), 'Added by mistake')
    await userEvent.click(within(adjustment).getByRole('button', { name: 'Withdraw allowance' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', `/admin/ai/adjustments/${userUsage.adjustments[0].uuid}/cancel`)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', `/admin/ai/adjustments/${userUsage.adjustments[0].uuid}/cancel`)[0])).toEqual({ reason: 'Added by mistake' })
  })

  it('edits the complimentary AI limits on the settings page', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/complimentary-limits')
        return ok({
          enabled: false,
          daily_request_limit: null,
          monthly_request_limit: null,
          daily_token_limit: null,
          monthly_token_limit: null,
          saved: false,
          platform_defaults: { daily_request_limit: 50, monthly_request_limit: 1000, daily_token_limit: null, monthly_token_limit: null },
          updated_at: null,
        })
      if (method === 'PUT' && path === '/admin/ai/complimentary-limits') return { status: 200, body: { success: true, data: {}, message: 'AI limits for complimentary access saved.' } }
      return undefined
    })
    renderRoute('/admin/ai/settings', admin(['ai.view', 'ai.edit']))

    const card = await screen.findByTestId('ai-complimentary-limits')
    const form = await within(card).findByTestId('ai-complimentary-limits-form')
    expect(within(form).getByText('Platform default: 50')).toBeInTheDocument()
    await userEvent.click(within(form).getByLabelText('Use separate limits for complimentary access'))
    await userEvent.type(within(form).getByLabelText('Questions per day'), '100')
    await userEvent.click(within(form).getByRole('button', { name: 'Save limits' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/ai/complimentary-limits')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/ai/complimentary-limits')[0])).toEqual({
      enabled: true,
      daily_request_limit: 100,
      monthly_request_limit: null,
      daily_token_limit: null,
      monthly_token_limit: null,
    })
  })
})

describe('AI assistant: usage left and ai_busy (Phase 16)', () => {
  it('translates the ai_busy refusal', () => {
    const t = i18n.getFixedT('en')
    expect(aiRequestError(new ApiError('busy', 429, 'ai_busy'), t, 'en')).toBe('Another question of yours is being answered. Wait a moment and try again.')
  })

  it('opens the assistant from an extra allowance notification', () => {
    expect(notificationHref({ type: 'ai_usage' }, 'advocate')).toBe('/advocate/ai/history')
    expect(notificationHref({ type: 'ai_usage' }, 'admin')).toBeNull()
  })

  it('shows what is left on the advocate AI page', async () => {
    const { AiUsagePanel } = await import('@/features/ai/StatusPanels')
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
    const status = {
      available: true,
      reason: null,
      uses_external_provider: false,
      external_consent_at: null,
      providers: [],
      languages: [],
      max_message_length: 4000,
      case_data_shared: false,
      usage: { daily: window(), monthly: window({ request_limit: null, remaining_requests: null, extra_requests: 0 }) },
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AiUsagePanel status={status as never} />
      </QueryClientProvider>,
    )
    const left = screen.getAllByTestId('ai-remaining')
    expect(left[0]).toHaveTextContent('13 questions left')
    expect(left[0]).toHaveTextContent('Includes 5 extra questions from the platform team')
    // No limit, nothing extra this month: no line.
    expect(left).toHaveLength(1)
  })
})
