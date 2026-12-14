import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AdvocateDashboardData, DashboardModule, QuickAction, Widget } from '@/features/dashboard/types'
import { fallbackWidgets, layoutPayload, move, moveTo, quickActionDraft, selectedKeys } from '@/features/dashboard/layout'
import type { Preferences, WidgetPreference } from '@/features/preferences/types'
import { bodyOf, calls, mockApi, ok } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const unavailable = <T = Record<string, unknown>,>(module: DashboardModule): Widget<T> => ({ status: 'unavailable', module, data: null })
const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data })

function dashboard(quickActions: QuickAction[] = []): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: 'p-1', name: 'Verma Chambers', type: 'individual_practice', role: 'owner' },
    verification_status: 'unverified',
    widgets: {
      cases: ready({ total: 3, active: 2, pending: 1, closed: 0, recent: [] }),
      hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
      tasks: unavailable('tasks'),
      clients: unavailable('clients'),
      documents: unavailable('documents'),
      fees: unavailable('billing'),
      court_tracker: unavailable('court_tracker'),
      legal_ai: unavailable('legal_ai'),
      notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
      account_setup: unavailable('account_setup' as DashboardModule),
      messages: ready({ unread_total: 3, conversations: [{ uuid: 'conv-1', title: 'Ravi Kumar', type: 'direct', unread: 3 }] }),
    },
    quick_actions: quickActions,
    generated_at: '2026-12-08T10:00:00+00:00',
  } as unknown as AdvocateDashboardData
}

const widget = (key: WidgetPreference['key'], extra: Partial<WidgetPreference> = {}): WidgetPreference => ({ key, visible: true, available: true, module: null, reason: null, ...extra })

function preferences(overrides: Partial<Preferences> = {}): Preferences {
  return {
    theme: 'system',
    font_size: 'default',
    dashboard: {
      widgets: [
        widget('quick_actions'),
        widget('upcoming_hearings'),
        widget('active_cases'),
        widget('unread_messages'),
        widget('notifications'),
        widget('pending_fees', { available: false, module: 'billing', reason: 'subscription' }),
      ],
      is_default: true,
    },
    quick_actions: {
      selected: ['new_case', 'add_case_note'],
      catalogue: [
        { key: 'new_case', available: true, module: null, reason: null },
        { key: 'add_case_note', available: true, module: null, reason: null },
        { key: 'record_income', available: false, module: 'billing', reason: 'permission' },
      ],
      is_default: true,
    },
    onboarding: {
      role: 'advocate',
      steps: [
        { key: 'welcome', kind: 'seen', done: false },
        { key: 'first_client', kind: 'action', done: false },
        { key: 'profile', kind: 'action', done: true },
      ],
      progress: { done: 1, total: 3 },
      dismissed_at: null,
      completed_at: null,
      seen_tips: ['dashboard_tour'],
    },
    ...overrides,
  } as Preferences
}

const advocate = () => makeUser(['advocate'], ['portal.advocate.access', 'ai.assistant.use'], { name: 'Asha Verma' })

function mockDashboard(prefs: Preferences, quickActions: QuickAction[] = []) {
  return mockApi(({ method, path, body }) => {
    if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard(quickActions))
    if (method === 'GET' && path === '/account/preferences') return ok(prefs)
    if (method === 'PATCH' && path === '/account/preferences') return ok(prefs)
    if (method === 'POST' && path === '/account/preferences/reset') return ok(preferences())
    if (method === 'PATCH' && path === '/account/onboarding') {
      const input = body as { action: string }
      return ok({ ...prefs, onboarding: { ...prefs.onboarding, dismissed_at: input.action === 'dismiss' ? '2026-12-11T00:00:00Z' : null } })
    }
    return undefined
  })
}

const order = () => within(screen.getByTestId('customize-widgets')).getAllByTestId('customize-widgets-item').map((item) => item.dataset.key)

describe('layout helpers', () => {
  it('moves, drags and builds the PATCH payload', () => {
    expect(move(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(move(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveTo(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(layoutPayload([widget('notifications', { visible: false, available: false, reason: 'permission' })])).toEqual([{ key: 'notifications', visible: false }])
    const draft = quickActionDraft(['add_case_note'], preferences().quick_actions.catalogue)
    expect(draft.map((item) => [item.key, item.selected])).toEqual([
      ['add_case_note', true],
      ['new_case', false],
      ['record_income', false],
    ])
    expect(selectedKeys(draft)).toEqual(['add_case_note'])
    expect(fallbackWidgets('client').every((item) => item.visible && item.available)).toBe(true)
  })
})

describe('customizable dashboard (D3/D4)', () => {
  it('renders widgets in the saved order with locked widgets showing the reason', async () => {
    mockDashboard(preferences())
    renderRoute('/advocate', advocate())
    await screen.findByRole('heading', { level: 1, name: 'Welcome, Asha Verma' })
    const grid = screen.getByTestId('dashboard-grid')
    await waitFor(() => expect(within(grid).getByRole('region', { name: 'Pending fees' })).toBeInTheDocument())
    const names = within(grid)
      .getAllByRole('region')
      .map((region) => region.getAttribute('aria-labelledby') && document.getElementById(region.getAttribute('aria-labelledby')!)?.textContent)
    expect(names).toEqual(['Quick actions', 'Hearings', 'Cases', 'Unread messages', 'Notifications', 'Pending fees'])
    const locked = within(grid).getByRole('region', { name: 'Pending fees' })
    expect(locked).toHaveTextContent('Not included in your current subscription access.')
    expect(locked.textContent).not.toMatch(/\d/)
    const messages = within(grid).getByRole('region', { name: 'Unread messages' })
    expect(within(messages).getByRole('link', { name: /Ravi Kumar/ })).toHaveAttribute('href', '/advocate/chat/conv-1')
  })

  it('reorders with the buttons, hides a widget, picks quick actions and saves them', async () => {
    const fetchMock = mockDashboard(preferences())
    renderRoute('/advocate', advocate())
    await screen.findByRole('heading', { level: 1, name: 'Welcome, Asha Verma' })
    const customize = screen.getByRole('button', { name: 'Customize' })
    await waitFor(() => expect(customize).toBeEnabled())
    await userEvent.click(customize)

    expect(order()).toEqual(['quick_actions', 'upcoming_hearings', 'active_cases', 'unread_messages', 'notifications', 'pending_fees'])
    await userEvent.click(screen.getByRole('button', { name: 'Move Active cases up' }))
    expect(order()).toEqual(['quick_actions', 'active_cases', 'upcoming_hearings', 'unread_messages', 'notifications', 'pending_fees'])
    expect(screen.getByText('Active cases moved to position 2 of 6.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Move Quick actions up' })).toBeDisabled()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Show Notifications' }))
    expect(within(screen.getByTestId('dashboard-grid')).queryByRole('region', { name: 'Notifications' })).toBeNull()

    const actions = screen.getByTestId('customize-actions')
    expect(within(actions).getAllByTestId('customize-actions-item').map((item) => item.dataset.key)).toEqual(['new_case', 'add_case_note', 'record_income'])
    expect(actions).toHaveTextContent('Your role in this practice does not include this.')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Include New case' }))

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/account/preferences')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/account/preferences')[0])).toEqual({
      dashboard: {
        widgets: [
          { key: 'quick_actions', visible: true },
          { key: 'active_cases', visible: true },
          { key: 'upcoming_hearings', visible: true },
          { key: 'unread_messages', visible: true },
          { key: 'notifications', visible: false },
          { key: 'pending_fees', visible: true },
        ],
      },
      quick_actions: { selected: ['add_case_note'] },
    })
    expect(await screen.findByText('Dashboard saved.')).toBeInTheDocument()
    expect(screen.queryByTestId('customize-panel')).toBeNull()
  })

  it('resets the widgets to the default', async () => {
    const changed = preferences()
    changed.dashboard.widgets = [widget('notifications'), widget('active_cases', { visible: false })]
    const fetchMock = mockDashboard(changed)
    renderRoute('/advocate', advocate())
    const customize = await screen.findByRole('button', { name: 'Customize' })
    await waitFor(() => expect(customize).toBeEnabled())
    await userEvent.click(customize)
    expect(order()).toEqual(['notifications', 'active_cases'])
    await userEvent.click(screen.getByRole('button', { name: 'Reset widgets' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/preferences/reset')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/account/preferences/reset')[0])).toEqual({ section: 'dashboard' })
    await waitFor(() => expect(order()[0]).toBe('quick_actions'))
  })

  it('falls back to the default layout and disables Customize when preferences cannot be loaded', async () => {
    mockApi(({ path }) => (path === '/dashboard/advocate' ? ok(dashboard()) : undefined))
    renderRoute('/advocate', advocate())
    await screen.findByRole('heading', { level: 1, name: 'Welcome, Asha Verma' })
    expect(await screen.findByRole('region', { name: 'Cases' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Customize' })).toBeDisabled())
    expect(screen.queryByTestId('onboarding-card')).toBeNull()
  })
})

describe('quick actions (D4)', () => {
  it('shows each action with its availability and the reason when locked', async () => {
    mockDashboard(preferences(), [
      { key: 'new_case', available: true, module: null, reason: null },
      { key: 'record_payment', available: false, module: 'billing', reason: 'subscription' },
      { key: 'create_reminder', available: true, module: null, reason: null },
      { key: 'add_case_note', available: true, module: null, reason: null },
    ])
    renderRoute('/advocate', advocate())
    const region = await screen.findByRole('region', { name: 'Quick actions' })
    expect(within(region).getByRole('link', { name: /New case/ })).toHaveAttribute('href', '/advocate/cases/new')
    expect(within(region).getByRole('link', { name: /Create reminder/ })).toHaveAttribute('href', '/advocate/tasks/new?reminder=1')
    expect(within(region).queryByRole('link', { name: /Record payment/ })).toBeNull()
    expect(within(region).getByText('Record payment').closest('li')).toHaveTextContent('Not included in your current subscription access.')

    await userEvent.click(within(region).getByRole('button', { name: /Add case note/ }))
    expect(await screen.findByRole('dialog', { name: 'Add a case note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open notes' })).toBeDisabled()
  })
})

describe('onboarding (D6)', () => {
  it('shows the checklist with progress, marks seen steps when opened and can be skipped', async () => {
    const fetchMock = mockDashboard(preferences())
    renderRoute('/advocate', advocate())
    const card = await screen.findByTestId('onboarding-card')
    expect(card).toHaveTextContent('1 of 3 done')
    expect(within(card).getByRole('progressbar', { name: 'Setup progress' })).toHaveAttribute('aria-valuenow', '1')
    expect(within(screen.getByTestId('onboarding-step-first_client')).getByRole('link')).toHaveAttribute('href', '/advocate/clients/new')
    expect(within(screen.getByTestId('onboarding-step-profile')).queryByRole('link')).toBeNull()

    await userEvent.click(within(card).getAllByRole('button', { name: 'Skip for now' })[0])
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/account/onboarding')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/account/onboarding')[0])).toEqual({ action: 'dismiss' })
    await waitFor(() => expect(screen.queryByTestId('onboarding-card')).toBeNull())
  })

  it('sends "seen" only for seen-kind steps', async () => {
    const fetchMock = mockDashboard(preferences())
    renderRoute('/advocate', advocate())
    await userEvent.click(within(await screen.findByTestId('onboarding-step-welcome')).getByRole('link'))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/account/onboarding')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/account/onboarding')[0])).toEqual({ action: 'seen', tip: 'welcome' })
  })

  it('does not send "seen" for action steps', async () => {
    const fetchMock = mockDashboard(preferences())
    const { router } = renderRoute('/advocate', advocate())
    await userEvent.click(within(await screen.findByTestId('onboarding-step-first_client')).getByRole('link'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/clients/new'))
    expect(calls(fetchMock, 'PATCH', '/account/onboarding')).toHaveLength(0)
  })

  it('opens the coach marks when the tour has not been seen and marks it seen on finish', async () => {
    const fetchMock = mockDashboard(preferences({ onboarding: { ...preferences().onboarding, seen_tips: [] } }))
    renderRoute('/advocate', advocate())
    const mark = await screen.findByTestId('coach-mark')
    expect(mark).toHaveTextContent(/of/)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/account/onboarding')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/account/onboarding')[0])).toEqual({ action: 'seen', tip: 'dashboard_tour' })
  })
})
