import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type {
  AdvocateDashboardData,
  DashboardModule,
  NotificationItem,
  Widget,
} from '@/features/dashboard/types'
import { makeUser, mockFetchRoutes, renderRoute } from '@/test/utils'

const ok = <T,>(data: T, meta?: Record<string, unknown>) => ({ body: { success: true, data, meta } })
const unavailable = <T = Record<string, unknown>,>(module: DashboardModule): Widget<T> => ({ status: 'unavailable', module, data: null })
const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data })

/** Same day as the API would report: a date relative to the test's today. */
function isoInDays(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const welcome: NotificationItem = {
  id: '9b1e4c1a-0000-4000-8000-000000000001',
  kind: 'account.welcome_advocate',
  title: 'Welcome to your workspace',
  body: 'Your advocate account is ready.',
  read: false,
  created_at: '2026-12-08T09:30:00+00:00',
}

function advocateDashboard(overrides: Partial<AdvocateDashboardData['widgets']> = {}): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: 'p-1', name: 'Verma Chambers', type: 'individual_practice', role: 'owner' },
    verification_status: 'unverified',
    widgets: {
      cases: ready({
        total: 3,
        active: 2,
        pending: 1,
        closed: 0,
        recent: [
          { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', status: 'active', next_hearing_date: isoInDays(2), clients: ['Ravi Kumar'] },
        ],
      }),
      hearings: ready({
        today: 0,
        this_week: 1,
        overdue: 1,
        items: [
          {
            uuid: 'case-1',
            hearing_uuid: 'hearing-1',
            title: 'Sharma v. State of UP',
            case_number: 'Crl.A. 12/2026',
            court_name: 'District Court, Lucknow',
            courtroom: 'Court 4',
            purpose: 'Arguments',
            date: isoInDays(2),
            time: '10:30',
          },
        ],
      }),
      tasks: ready({
        open: 3,
        due_today: 1,
        overdue: 1,
        urgent: 2,
        items: [
          {
            uuid: 'task-1',
            title: 'File vakalatnama',
            priority: 'urgent' as const,
            status: 'open' as const,
            due_date: isoInDays(-1),
            due_time: null,
            overdue: true,
            case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
          },
        ],
      }),
      clients: ready({
        total: 4,
        with_portal: 1,
        recent: [{ uuid: 'client-1', name: 'Ravi Kumar', phone: '+919000000002', portal_status: 'linked' as const }],
      }),
      documents: ready({
        total: 5,
        this_week: 2,
        shared: 1,
        recent: [
          { uuid: 'doc-1', title: 'Vakalatnama signed', category: 'vakalatnama', extension: 'pdf', case: { uuid: 'case-1', title: 'Sharma v. State of UP' }, created_at: '2026-12-08T09:00:00+00:00' },
        ],
      }),
      chambers: ready({ invitations: [], memberships: [], current: null }),
      legal_ai: unavailable('legal_ai'),
      notifications: { status: 'ready', module: null, data: { unread_count: 1, items: [welcome] } },
      account_setup: {
        status: 'ready',
        module: null,
        data: {
          completed: 2,
          total: 4,
          items: [
            { key: 'email', done: true },
            { key: 'password', done: true },
            { key: 'enrollment_number', done: false },
            { key: 'bar_council', done: false },
          ],
        },
      },
      ...overrides,
    },
    quick_actions: [
      { key: 'edit_profile', available: true, module: null },
      { key: 'new_case', available: true, module: null },
      { key: 'add_client', available: true, module: null },
      { key: 'schedule_hearing', available: true, module: null },
      { key: 'add_task', available: true, module: null },
      { key: 'upload_document', available: true, module: null },
      { key: 'ask_legal_ai', available: false, module: 'legal_ai' },
    ],
    generated_at: '2026-12-08T10:00:00+00:00',
  }
}

const advocate = () => makeUser(['advocate'], ['portal.advocate.access'], { name: 'Asha Verma' })

describe('advocate dashboard', () => {
  it('shows the real practice, verification status, notifications and account setup', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard()) })
    renderRoute('/advocate', advocate())

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Asha Verma' })).toBeInTheDocument()
    expect(screen.getByTestId('verification-badge')).toHaveTextContent('Not verified')

    const notifications = screen.getByRole('region', { name: 'Notifications' })
    expect(within(notifications).getByText('1 unread')).toBeInTheDocument()
    expect(within(notifications).getByText(/Welcome to your workspace/)).toBeInTheDocument()

    const setup = screen.getByRole('region', { name: 'Account setup' })
    expect(within(setup).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(within(setup).getByText('2 of 4 done')).toBeInTheDocument()
    expect(within(setup).getByRole('link', { name: 'Open settings' })).toHaveAttribute('href', '/advocate/settings')
  })

  it('shows an honest notice without numbers for every module that is not built yet', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard()) })
    renderRoute('/advocate', advocate())
    await screen.findByRole('heading', { level: 1, name: 'Welcome, Asha Verma' })

    for (const title of ['Legal AI']) {
      const region = screen.getByRole('region', { name: title })
      expect(within(region).getByText('Coming in a later phase')).toBeInTheDocument()
      expect(region.textContent, title).not.toMatch(/\d/)
    }
  })

  it('shows real case, hearing and client figures from the API', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard()) })
    renderRoute('/advocate', advocate())

    // 2026-12-23: figure cards with trend lines on top, charts inside the cards.
    expect(await screen.findByTestId('kpi-cases')).toHaveTextContent('Cases3')
    expect(screen.getByTestId('kpi-cases')).toHaveTextContent('2 active')
    expect(screen.getByTestId('kpi-cases')).toHaveAttribute('href', '/advocate/cases')
    expect(screen.getByTestId('kpi-clients')).toHaveTextContent('1 with portal access')

    const cases = screen.getByRole('region', { name: 'Cases' })
    const status = within(cases).getByRole('figure', { name: 'Cases by status' })
    expect(within(status).getByText('Active', { selector: 'span' }).nextElementSibling).toHaveTextContent('2')
    expect(within(cases).getByRole('link', { name: /Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/cases/case-1')
    expect(within(cases).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/advocate/cases')
    expect(within(cases).queryByText('Coming in a later phase')).toBeNull()

    const hearings = screen.getByRole('region', { name: 'Hearings' })
    expect(within(hearings).getByText('1 hearing date passed without an outcome')).toBeInTheDocument()
    expect(within(hearings).getByText('10:30 am · In 2 days')).toBeInTheDocument()
    const hearing = within(hearings).getByRole('link', { name: /Sharma v. State of UP/ })
    expect(hearing).toHaveAttribute('href', '/advocate/hearings/hearing-1')
    expect(hearing).toHaveTextContent('Crl.A. 12/2026 · District Court, Lucknow · Court 4 · Arguments')
    expect(within(hearings).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/advocate/hearings')

    const clients = screen.getByRole('region', { name: 'Recent clients' })
    expect(within(clients).getByRole('link', { name: /Ravi Kumar/ })).toHaveAttribute('href', '/advocate/clients/client-1')

    const documents = screen.getByRole('region', { name: 'Recent documents' })
    expect(documents).toHaveTextContent('Total: 5')
    expect(documents).toHaveTextContent('Last 7 days: 2')
    expect(within(documents).getByRole('link', { name: /Vakalatnama signed/ })).toHaveAttribute('href', '/advocate/documents/doc-1')
    expect(within(documents).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/advocate/documents')
    expect(within(documents).queryByText('Coming in a later phase')).toBeNull()
  })

  it('shows honest empty states when the practice has no cases or clients yet', async () => {
    mockFetchRoutes({
      '/dashboard/advocate': ok(
        advocateDashboard({
          cases: ready({ total: 0, active: 0, pending: 0, closed: 0, recent: [] }),
          hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
          clients: ready({ total: 0, with_portal: 0, recent: [] }),
        }),
      ),
    })
    renderRoute('/advocate', advocate())

    const cases = await screen.findByRole('region', { name: 'Cases' })
    expect(within(cases).getByText('No cases yet. Create your first case from Quick actions.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Hearings' })).getByText('No upcoming hearing dates.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Recent clients' })).getByText('No clients yet. Add a client from Quick actions.')).toBeInTheDocument()
  })

  it('reports case modules as unavailable when the account has no practice', async () => {
    mockFetchRoutes({
      '/dashboard/advocate': ok({
        ...advocateDashboard({ cases: unavailable('cases'), hearings: unavailable('hearings'), clients: unavailable('clients') }),
        practice: null,
      }),
    })
    renderRoute('/advocate', advocate())

    for (const title of ['Cases', 'Hearings', 'Recent clients']) {
      const region = await screen.findByRole('region', { name: title })
      expect(within(region).getByText('Coming in a later phase')).toBeInTheDocument()
      expect(region.textContent, title).not.toMatch(/\d/)
    }
  })

  it('links available quick actions and disables those whose module is not built', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard()) })
    renderRoute('/advocate', advocate())

    const actions = await screen.findByRole('region', { name: 'Quick actions' })
    expect(within(actions).getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/advocate/settings')
    expect(within(actions).getByRole('link', { name: /New case/ })).toHaveAttribute('href', '/advocate/cases/new')
    expect(within(actions).getByRole('link', { name: /Add client/ })).toHaveAttribute('href', '/advocate/clients/new')
    expect(within(actions).getByRole('link', { name: /Upload document/ })).toHaveAttribute('href', '/advocate/documents/new')
    expect(within(actions).getByRole('link', { name: /Schedule hearing/ })).toHaveAttribute('href', '/advocate/hearings/new')
    expect(within(actions).getByRole('link', { name: /Add task/ })).toHaveAttribute('href', '/advocate/tasks/new')
    for (const label of ['Ask Legal AI']) {
      expect(within(actions).queryByRole('link', { name: new RegExp(label) })).toBeNull()
      const tile = within(actions).getByText(label).closest('[aria-disabled="true"]')
      expect(tile, label).not.toBeNull()
      expect(tile).toHaveTextContent('Later phase')
    }
  })

  it('offers New message, which opens the chat with the contact picker', async () => {
    const data = advocateDashboard()
    data.quick_actions = [...data.quick_actions, { key: 'new_message', available: true, module: null }]
    mockFetchRoutes({ '/dashboard/advocate': ok(data), '/chat/conversations?filter=all&page=1': ok({ items: [], pagination: { page: 1, per_page: 30, total: 0, last_page: 1 }, unread: { conversations: 0, messages: 0 } }) })
    const { router } = renderRoute('/advocate', advocate())

    const actions = await screen.findByRole('region', { name: 'Quick actions' })
    const link = within(actions).getByRole('link', { name: /New message/ })
    expect(link).toHaveAttribute('href', '/advocate/chat?new=1')
    await userEvent.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/chat'))
    expect(await screen.findByRole('dialog', { name: 'New chat' })).toBeInTheDocument()
  })

  it('shows New message disabled when messaging is switched off', async () => {
    const data = advocateDashboard()
    data.quick_actions = [...data.quick_actions, { key: 'new_message', available: false, module: 'messaging' }]
    mockFetchRoutes({ '/dashboard/advocate': ok(data) })
    renderRoute('/advocate', advocate())
    const actions = await screen.findByRole('region', { name: 'Quick actions' })
    expect(within(actions).queryByRole('link', { name: /New message/ })).toBeNull()
    expect(within(actions).getByText('New message').closest('[aria-disabled="true"]')).not.toBeNull()
  })

  it('skips quick actions whose key this client does not know', async () => {
    const data = advocateDashboard()
    data.quick_actions = [
      ...data.quick_actions,
      { key: 'brand_new_action' as never, available: true, module: null },
      { key: 'another_unknown' as never, available: false, module: 'legal_ai' },
    ]
    mockFetchRoutes({ '/dashboard/advocate': ok(data) })
    renderRoute('/advocate', advocate())

    const actions = await screen.findByRole('region', { name: 'Quick actions' })
    // The 7 known actions render; the unknown ones leave no tile (and nothing crashes).
    expect(within(actions).getAllByRole('listitem')).toHaveLength(7)
    expect(actions.textContent).not.toMatch(/brand_new_action|another_unknown|dashboard\.quickActions/)
  })

  it('shows the Legal AI widget with today’s usage, recent conversations and Ask Legal AI', async () => {
    const data = advocateDashboard({
      legal_ai: ready({
        available: true,
        reason: null,
        conversations: 7,
        requests_today: 3,
        daily_request_limit: 50,
        recent: [{ uuid: 'conv-1', title: 'Limitation for money recovery', last_message_at: '2026-12-08T09:00:00+00:00' }],
      }),
    })
    data.quick_actions = data.quick_actions.map((action) => (action.key === 'ask_legal_ai' ? { ...action, available: true, module: null } : action))
    mockFetchRoutes({ '/dashboard/advocate': ok(data) })
    renderRoute('/advocate', advocate())

    const ai = await screen.findByRole('region', { name: 'Legal AI' })
    expect(within(ai).getByText('Conversations').nextElementSibling).toHaveTextContent('7')
    expect(within(ai).getByText('Questions today').nextElementSibling).toHaveTextContent('3 / 50')
    expect(within(ai).getByRole('link', { name: /Limitation for money recovery/ })).toHaveAttribute('href', '/advocate/ai/conv-1')
    expect(within(ai).getByRole('link', { name: 'Ask Legal AI' })).toHaveAttribute('href', '/advocate/ai/new')
    expect(within(ai).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/advocate/ai/history')
    expect(within(ai).queryByText('Coming in a later phase')).toBeNull()

    const actions = screen.getByRole('region', { name: 'Quick actions' })
    expect(within(actions).getByRole('link', { name: /Ask Legal AI/ })).toHaveAttribute('href', '/advocate/ai/new')
  })

  it('tells the advocate when Legal AI has no provider yet, without offering to ask', async () => {
    mockFetchRoutes({
      '/dashboard/advocate': ok(
        advocateDashboard({
          legal_ai: ready({ available: false, reason: 'not_configured', conversations: 0, requests_today: 0, daily_request_limit: null, recent: [] }),
        }),
      ),
    })
    renderRoute('/advocate', advocate())

    const ai = await screen.findByRole('region', { name: 'Legal AI' })
    expect(ai).toHaveTextContent('An administrator needs to set up an AI provider.')
    expect(within(ai).getByText('Questions today').nextElementSibling).toHaveTextContent('0 · no limit')
    expect(within(ai).queryByRole('link', { name: 'Ask Legal AI' })).toBeNull()
  })

  it('draws the next 14 days of hearings and the 30-day additions when the API sends them', async () => {
    const day = (start: number, i: number) => `2026-12-${String(start + i).padStart(2, '0')}`
    const ahead = Array.from({ length: 14 }, (_, i) => ({ date: day(8, i), value: i === 2 ? 3 : 0 }))
    const trend = Array.from({ length: 30 }, (_, i) => ({ date: i < 9 ? `2026-11-${String(22 + i).padStart(2, '0')}` : day(1, i - 9), value: i % 10 === 0 ? 1 : 0 }))
    mockFetchRoutes({
      '/dashboard/advocate': ok(
        advocateDashboard({
          hearings: ready({ today: 0, this_week: 3, overdue: 0, ahead, items: [] }),
          clients: ready({ total: 3, with_portal: 0, trend, recent: [] }),
        }),
      ),
    })
    renderRoute('/advocate', advocate())

    const hearings = await screen.findByRole('region', { name: 'Hearings' })
    const days = within(hearings).getByRole('figure', { name: 'Next 14 days' })
    expect(within(days).getByRole('row', { name: /Thu, 10 Dec/ })).toHaveTextContent('3 hearings')
    expect(within(hearings).getByText('3 hearings', { selector: 'span' })).toBeInTheDocument()

    const clients = screen.getByRole('region', { name: 'Recent clients' })
    expect(within(clients).getByText('3 added')).toBeInTheDocument()
    expect(within(clients).getByRole('figure', { name: 'Clients added so far' })).toBeInTheDocument()
    expect(within(screen.getByTestId('kpi-clients')).getByTestId('sparkline')).toBeInTheDocument()
  })

  it('shows the real tasks widget with counts and open tasks', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard()) })
    renderRoute('/advocate', advocate())

    const tasks = await screen.findByRole('region', { name: 'Tasks and deadlines' })
    expect(within(tasks).queryByText('Coming in a later phase')).toBeNull()
    expect(screen.getByTestId('kpi-tasks')).toHaveTextContent('Open tasks3')
    expect(screen.getByTestId('kpi-tasks')).toHaveTextContent('1 overdue')
    const deadlines = within(tasks).getByRole('figure', { name: 'Tasks by deadline' })
    expect(within(deadlines).getByText('Due today', { selector: 'span' }).nextElementSibling).toHaveTextContent('1')
    expect(within(deadlines).getByText('Date passed', { selector: 'span' }).nextElementSibling).toHaveTextContent('1')
    expect(within(tasks).getByText('2 high priority')).toBeInTheDocument()
    const task = within(tasks).getByRole('link', { name: /File vakalatnama/ })
    expect(task).toHaveAttribute('href', '/advocate/tasks/task-1/edit')
    expect(within(task).getByText('Urgent')).toBeInTheDocument()
    expect(within(task).getByText(/Sharma v. State of UP/)).toHaveClass('text-danger-strong')
    expect(within(tasks).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/advocate/tasks')
  })

  it('shows an empty tasks widget honestly', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard({ tasks: ready({ open: 0, due_today: 0, overdue: 0, urgent: 0, items: [] }) })) })
    renderRoute('/advocate', advocate())
    const tasks = await screen.findByRole('region', { name: 'Tasks and deadlines' })
    expect(within(tasks).getByText('No open tasks. Add one from Quick actions.')).toBeInTheDocument()
  })

  it('marks all notifications as read and refreshes the dashboard', async () => {
    let read = false
    const fetchMock = mockFetchRoutes({})
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
      if (url.endsWith('/account/notifications/read-all') && init?.method === 'POST') {
        read = true
        return Promise.resolve(Response.json({ success: true, data: null, meta: { unread_count: 0 } }))
      }
      const notifications = read
        ? { unread_count: 0, items: [{ ...welcome, read: true }] }
        : { unread_count: 1, items: [welcome] }
      return Promise.resolve(
        Response.json({ success: true, data: advocateDashboard({ notifications: { status: 'ready', module: null, data: notifications } }) }),
      )
    })
    renderRoute('/advocate', advocate())

    const region = await screen.findByRole('region', { name: 'Notifications' })
    await userEvent.click(within(region).getByRole('button', { name: 'Mark all as read' }))

    await waitFor(() => expect(within(region).queryByRole('button', { name: 'Mark all as read' })).toBeNull())
    expect(within(region).queryByText('1 unread')).toBeNull()
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/dashboard/advocate'))).toHaveLength(2)
  })

  it('shows an empty notification list honestly', async () => {
    mockFetchRoutes({
      '/dashboard/advocate': ok(advocateDashboard({ notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } } })),
    })
    renderRoute('/advocate', advocate())
    const region = await screen.findByRole('region', { name: 'Notifications' })
    expect(within(region).getByText("You're all caught up")).toBeInTheDocument()
  })

  it('offers a retry when the dashboard cannot be loaded', async () => {
    let calls = 0
    const fetchMock = mockFetchRoutes({})
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      if (!String(input).endsWith('/dashboard/advocate')) return Promise.reject(new Error('not mocked'))
      calls += 1
      return calls === 1
        ? Promise.resolve(Response.json({ success: false, message: 'Server error', code: 'server_error' }, { status: 500 }))
        : Promise.resolve(Response.json({ success: true, data: advocateDashboard() }))
    })
    renderRoute('/advocate', advocate())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Your dashboard could not be loaded.')
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Asha Verma' })).toBeInTheDocument()
  })

  it('renders in Hindi', async () => {
    mockFetchRoutes({ '/dashboard/advocate': ok(advocateDashboard()) })
    // The signed-in user's saved language is applied on load.
    renderRoute('/advocate', makeUser(['advocate'], ['portal.advocate.access'], { name: 'Asha Verma', locale: 'hi' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'स्वागत है, Asha Verma' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'त्वरित कार्य' })).toBeInTheDocument()
    expect(screen.getAllByText('आगामी चरण में उपलब्ध').length).toBeGreaterThan(0)
  })
})
