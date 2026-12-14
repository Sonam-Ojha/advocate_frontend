import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAMBER_PERMISSIONS, type Chamber, type ChamberMember, type Practice } from '@/features/chambers/types'
import type { AdvocateDashboardData, ChambersWidgetData, DashboardModule, Widget } from '@/features/dashboard/types'
import { PRACTICE_STORAGE_KEY } from '@/lib/api/practice'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser, caseDetail, makeCase, makeHearing } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

const ALL = [...CHAMBER_PERMISSIONS]

const independent: Practice = {
  uuid: 'p-own',
  name: 'Asha Verma',
  type: 'individual_practice',
  role: 'owner',
  permissions: ALL,
  is_default: true,
  members: 1,
}
const vermaChambers: Practice = {
  uuid: 'ch-1',
  name: 'Verma Chambers',
  type: 'chamber',
  role: 'owner',
  permissions: ALL,
  is_default: false,
  members: 3,
}
const raoChambers: Practice = {
  uuid: 'ch-2',
  name: 'Rao Chambers',
  type: 'chamber',
  role: 'junior_advocate',
  permissions: ['hearings.manage', 'documents.upload'],
  is_default: false,
  members: 4,
}
const practiceList = (items: Practice[] = [independent, vermaChambers]) => ({ items, default: 'p-own' })

function makeChamber(overrides: Partial<Chamber> = {}): Chamber {
  return {
    uuid: 'ch-1',
    name: 'Verma Chambers',
    description: 'Criminal and civil practice',
    city: 'Lucknow',
    court: 'Allahabad High Court, Lucknow Bench',
    email: null,
    phone: null,
    owner: { uuid: 'user-1', name: 'Asha Verma' },
    role: 'owner',
    permissions: ALL,
    counts: { members: 3, pending_invitations: 1 },
    created_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

const member = (overrides: Partial<ChamberMember>): ChamberMember => ({
  uuid: 'user-1',
  name: 'Asha Verma',
  role: 'owner',
  permissions: ALL,
  custom_permissions: false,
  is_owner: true,
  me: true,
  joined_at: '2026-12-01T10:00:00+00:00',
  email: 'asha@example.com',
  phone: '+919000000001',
  ...overrides,
})

const members = [
  member({}),
  member({
    uuid: 'user-2',
    name: 'Vikram Rao',
    role: 'senior_advocate',
    permissions: ['practice.view_all', 'cases.manage'],
    is_owner: false,
    me: false,
    email: null,
    phone: '+919000000002',
  }),
  member({
    uuid: 'user-3',
    name: 'Neha Singh',
    role: 'junior_advocate',
    permissions: ['hearings.manage', 'documents.upload'],
    is_owner: false,
    me: false,
    email: 'neha@example.com',
    phone: null,
  }),
]

const practiceMembers = {
  items: [
    { uuid: 'user-1', name: 'Asha Verma', role: 'owner', me: true },
    { uuid: 'user-2', name: 'Vikram Rao', role: 'senior_advocate', me: false },
    { uuid: 'user-3', name: 'Neha Singh', role: 'junior_advocate', me: false },
  ],
}

const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data })
const unavailable = <T = Record<string, unknown>,>(module: DashboardModule): Widget<T> => ({ status: 'unavailable', module, data: null })

function dashboard(chambers: ChambersWidgetData = { invitations: [], memberships: [], current: null }, practice = independent): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: practice.uuid, name: practice.name, type: practice.type, role: practice.role },
    verification_status: 'verified',
    widgets: {
      cases: unavailable('cases'),
      hearings: unavailable('hearings'),
      tasks: unavailable('tasks'),
      clients: unavailable('clients'),
      documents: unavailable('documents'),
      chambers: ready(chambers),
      fees: unavailable('billing'),
      court_tracker: unavailable('court_tracker'),
      legal_ai: unavailable('legal_ai'),
      notifications: ready({ unread_count: 0, items: [] }),
      account_setup: ready({ completed: 4, total: 4, items: [] }),
    },
    quick_actions: [
      { key: 'new_case', available: true, module: null },
      { key: 'schedule_hearing', available: true, module: null },
      { key: 'add_task', available: true, module: null },
    ],
    generated_at: '2026-12-09T10:00:00+00:00',
  }
}

/** Mocks with the practice list; `extra` answers first. */
function chambersApi(extra: ApiHandler = () => undefined, practices: Practice[] = [independent, vermaChambers]) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    const { method, path } = request
    if (method === 'GET' && path === '/practices') return ok(practiceList(practices))
    if (method === 'GET' && path === '/chambers/ch-1') return ok({ chamber: makeChamber() })
    if (method === 'GET' && path === '/chambers/ch-1/members') return ok({ items: members })
    if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard())
  })
}

const header = (call: { init?: RequestInit }) => new Headers(call.init?.headers).get('X-Practice')

describe('practice selection', () => {
  it('sends X-Practice and switching clears the practice data and opens the dashboard', async () => {
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases') return ok(paged([makeCase()]))
    })
    const { router } = renderRoute('/advocate/cases', advocateUser())

    const switcher = await screen.findByTestId('practice-switcher')
    expect(switcher).toHaveValue('p-own')
    expect(within(switcher).getByRole('option', { name: 'Asha Verma (independent)' })).toBeInTheDocument()
    await screen.findByRole('link', { name: /Sharma v. State of UP/ })
    expect(header(calls(fetchMock, 'GET', '/cases')[0])).toBeNull()

    await userEvent.selectOptions(switcher, 'ch-1')
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
    expect(localStorage.getItem(PRACTICE_STORAGE_KEY)).toBe('ch-1')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/dashboard/advocate').length).toBeGreaterThan(0))
    expect(header(calls(fetchMock, 'GET', '/dashboard/advocate').at(-1)!)).toBe('ch-1')
    expect(screen.getByTestId('practice-switcher')).toHaveValue('ch-1')

    // The old practice's cases are not served from the cache.
    const before = calls(fetchMock, 'GET', '/cases').length
    await router.navigate('/advocate/cases')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/cases').length).toBeGreaterThan(before))
    expect(header(calls(fetchMock, 'GET', '/cases').at(-1)!)).toBe('ch-1')
  })

  it('has no switcher with a single practice', async () => {
    chambersApi(({ path }) => (path === '/cases' ? ok(paged([])) : undefined), [independent])
    renderRoute('/advocate/cases', advocateUser())
    expect((await screen.findAllByRole('link', { name: 'New case' }))[0]).toBeInTheDocument()
    expect(screen.queryByTestId('practice-switcher')).toBeNull()
  })

  it('recovers when the selected practice is no longer available', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-2')
    let removed = false
    const fetchMock = chambersApi(({ method, path, ...request }) => {
      if (method === 'GET' && path === '/practices') return ok(practiceList(removed ? [independent, vermaChambers] : [independent, vermaChambers, raoChambers]))
      if (method === 'GET' && path === '/cases') {
        const sent = new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers).get('X-Practice')
        if (sent === 'ch-2') {
          removed = true
          return { status: 403, body: { success: false, code: 'practice_unavailable', message: 'Not available.' } }
        }
        return ok(paged([]))
      }
      void request
    })
    const { router } = renderRoute('/advocate/cases', advocateUser())

    expect(await screen.findByTestId('practice-unavailable')).toHaveTextContent('You no longer have access to that practice')
    expect(localStorage.getItem(PRACTICE_STORAGE_KEY)).toBeNull()
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/practices').length).toBeGreaterThan(1))
    await waitFor(() => expect(screen.getByTestId('practice-switcher')).toHaveValue('p-own'))
    expect(within(screen.getByTestId('practice-switcher')).queryByRole('option', { name: 'Rao Chambers' })).toBeNull()
    // The dashboard loads after the switch: wait for its request, then check it went to the default practice.
    await waitFor(() => expect(calls(fetchMock, 'GET', '/dashboard/advocate').length).toBeGreaterThan(0))
    expect(header(calls(fetchMock, 'GET', '/dashboard/advocate').at(-1)!)).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByTestId('practice-unavailable')).toBeNull()
  })

  it('forgets the practice on sign-out', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-1')
    chambersApi(({ method, path }) => (method === 'POST' && path === '/auth/logout' ? ok(null) : undefined))
    const { router } = renderRoute('/advocate', advocateUser())
    await userEvent.click(await screen.findByRole('button', { name: 'Account menu' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(localStorage.getItem(PRACTICE_STORAGE_KEY)).toBeNull()
  })
})

describe('permission-aware practice pages', () => {
  it('hides case and client actions from a junior without cases.manage', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-2')
    chambersApi(
      ({ method, path }) => {
        if (method === 'GET' && path === '/cases') return ok(paged([makeCase()]))
        if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
        if (method === 'GET' && path === '/clients') return ok(paged([]))
      },
      [independent, raoChambers],
    )
    const { router } = renderRoute('/advocate/cases', advocateUser())

    expect(await screen.findByTestId('practice-switcher')).toHaveValue('ch-2')
    await screen.findByRole('link', { name: /Sharma v. State of UP/ })
    expect(screen.queryByRole('link', { name: 'New case' })).toBeNull()

    await router.navigate('/advocate/cases/case-1')
    expect(await screen.findByTestId('case-detail')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull()

    await router.navigate('/advocate/clients')
    expect(await screen.findByRole('heading', { level: 1, name: 'Clients' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add client' })).toBeNull()
  })

  it('shows the actions to the owner of the selected practice', async () => {
    chambersApi(({ method, path }) => (method === 'GET' && path === '/cases' ? ok(paged([makeCase()])) : undefined))
    renderRoute('/advocate/cases', advocateUser())
    expect(await screen.findByRole('link', { name: 'New case' })).toHaveAttribute('href', '/advocate/cases/new')
  })
})

describe('chambers page', () => {
  it('lists my chambers and accepts or declines invitations', async () => {
    const invitations = [
      {
        uuid: 'inv-1',
        chamber: { uuid: 'ch-3', name: 'Mehta Chambers' },
        contact: '+91•••••43210',
        role: 'junior_advocate',
        status: 'pending',
        message: 'Join us for the criminal side.',
        invited_by: { uuid: 'user-9', name: 'R. Mehta' },
        expires_at: '2026-12-15T10:00:00+00:00',
        responded_at: null,
        created_at: '2026-12-08T10:00:00+00:00',
      },
      {
        uuid: 'inv-2',
        chamber: { uuid: 'ch-4', name: 'Khan Associates' },
        contact: 'a•••@example.com',
        role: 'advocate',
        status: 'pending',
        message: null,
        invited_by: null,
        expires_at: null,
        responded_at: null,
        created_at: '2026-12-08T10:00:00+00:00',
      },
    ]
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chamber-invitations') return ok({ items: invitations })
      if (method === 'POST' && path === '/chamber-invitations/inv-1/accept') {
        return ok({ practice: { ...vermaChambers, uuid: 'ch-3', name: 'Mehta Chambers', role: 'junior_advocate' } })
      }
      if (method === 'POST' && path === '/chamber-invitations/inv-2/reject') return ok({ invitation: { ...invitations[1], status: 'rejected' } })
    })
    renderRoute('/advocate/chambers', advocateUser())

    expect(await screen.findByTestId('chambers-page')).toBeInTheDocument()
    const card = await screen.findByTestId('chamber-card')
    expect(card).toHaveAttribute('href', '/advocate/chambers/ch-1')
    expect(card).toHaveTextContent('Verma Chambers')
    expect(card).toHaveTextContent('Owner')
    expect(card).toHaveTextContent('3 members')

    const inbox = screen.getByTestId('chamber-invitations-inbox')
    const [first, second] = await within(inbox).findAllByTestId('inbox-invitation')
    expect(first).toHaveTextContent('Mehta Chambers · as Junior advocate')
    expect(first).toHaveTextContent('Invited by R. Mehta')
    expect(first).toHaveTextContent('Join us for the criminal side.')

    await userEvent.click(within(first).getByRole('button', { name: 'Accept' }))
    expect(await within(inbox).findByText(/You joined Mehta Chambers/)).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/chamber-invitations/inv-1/accept')).toHaveLength(1)
    // My practices are reloaded (the new chamber appears in the switcher).
    await waitFor(() => expect(calls(fetchMock, 'GET', '/practices').length).toBeGreaterThan(1))

    await userEvent.click(within(second).getByRole('button', { name: 'Decline' }))
    expect(calls(fetchMock, 'POST', '/chamber-invitations/inv-2/reject')).toHaveLength(0)
    await userEvent.click(within(screen.getByRole('group', { name: 'Decline this invitation?' })).getByRole('button', { name: 'Decline' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/chamber-invitations/inv-2/reject')).toHaveLength(1))
    expect(await within(inbox).findByText('Invitation declined.')).toBeInTheDocument()
  })

  it('shows honest empty states', async () => {
    chambersApi(({ path }) => (path === '/chamber-invitations' ? ok({ items: [] }) : undefined), [independent])
    renderRoute('/advocate/chambers', advocateUser())
    expect(await screen.findByText('No pending invitations.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'No chambers yet' })).toBeInTheDocument()
  })

  it('creates a chamber', async () => {
    const fetchMock = chambersApi(({ method, path, body }) => {
      if (method === 'POST' && path === '/chambers') return ok({ chamber: makeChamber({ uuid: 'ch-9', name: (body as { name: string }).name }) }, 201)
      if (method === 'GET' && path === '/chambers/ch-9') return ok({ chamber: makeChamber({ uuid: 'ch-9', name: 'Singh Chambers' }) })
      if (method === 'GET' && path === '/chambers/ch-9/dashboard') return ok({ totals: {}, members: [], generated_at: '2026-12-09T10:00:00+00:00' })
    })
    const { router } = renderRoute('/advocate/chambers/new', advocateUser())

    const form = await screen.findByTestId('chamber-form')
    await userEvent.type(within(form).getByLabelText(/Chamber name/), 'Si')
    await userEvent.click(within(form).getByRole('button', { name: 'Create chamber' }))
    expect(screen.getByText('Enter a name of at least 3 characters.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/chambers')).toHaveLength(0)

    await userEvent.type(within(form).getByLabelText(/Chamber name/), 'ngh Chambers')
    await userEvent.type(within(form).getByLabelText('City'), 'Lucknow')
    await userEvent.type(within(form).getByLabelText('Phone'), '+919876543210')
    await userEvent.click(within(form).getByRole('button', { name: 'Create chamber' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/chambers/ch-9'))
    expect(bodyOf(calls(fetchMock, 'POST', '/chambers')[0])).toEqual({
      name: 'Singh Chambers',
      description: null,
      city: 'Lucknow',
      court: null,
      email: null,
      phone: '+919876543210',
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Singh Chambers' })).toBeInTheDocument()
  })

  it('explains a permission_denied answer in the UI language', async () => {
    chambersApi(({ method, path }) => {
      if (method === 'PATCH' && path === '/chambers/ch-1') {
        return { status: 403, body: { success: false, code: 'permission_denied', message: 'Forbidden.', meta: { permission: 'members.manage' } } }
      }
    })
    renderRoute('/advocate/chambers/ch-1/edit', advocateUser())
    const form = await screen.findByTestId('chamber-form')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission to do this in the selected practice.')
  })
})

describe('chamber detail', () => {
  it('shows details, totals and member workload on the overview', async () => {
    chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1/dashboard') {
        return ok({
          totals: {
            members: 3,
            senior_advocates: 1,
            advocates: 0,
            junior_advocates: 1,
            staff: 0,
            pending_invitations: 1,
            clients: 12,
            cases: 20,
            active_cases: 15,
            hearings_this_week: 6,
            overdue_hearings: 2,
            open_tasks: 9,
            overdue_tasks: 0,
            documents: 40,
          },
          members: [
            {
              user: { uuid: 'user-3', name: 'Neha Singh' },
              role: 'junior_advocate',
              active_cases: 7,
              hearings_next_7_days: 3,
              overdue_hearings: 1,
              open_tasks: 4,
              overdue_tasks: 0,
              documents_30_days: 11,
              last_activity_at: '2026-12-08T10:00:00+00:00',
            },
          ],
          generated_at: '2026-12-09T10:00:00+00:00',
        })
      }
    })
    renderRoute('/advocate/chambers/ch-1', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Verma Chambers' })).toBeInTheDocument()
    const tabs = screen.getByRole('tablist', { name: 'Chamber sections' })
    expect(within(tabs).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'Members 3',
      'Invitations 1',
      'Roles and permissions',
      'Audit log',
    ])
    const totals = await screen.findByTestId('chamber-totals')
    expect(within(totals).getByText('Active cases').nextSibling).toHaveTextContent('15')
    const workload = screen.getByTestId('chamber-workload')
    const row = within(workload).getByTestId('workload-row')
    expect(within(row).getByRole('link', { name: 'Neha Singh' })).toHaveAttribute('href', '/advocate/chambers/ch-1/members/user-3')
    expect(row).toHaveTextContent('Junior advocate')
    expect(within(row).getByText('Overdue hearings').nextSibling).toHaveClass('text-danger-strong')
    // Not the current practice yet: the owner can switch to it from here.
    expect(screen.getByRole('button', { name: 'Work in this chamber' })).toBeInTheDocument()
  })

  it('shows only the tabs a junior is allowed to see', async () => {
    const junior = makeChamber({ uuid: 'ch-2', name: 'Rao Chambers', role: 'junior_advocate', permissions: ['hearings.manage', 'documents.upload'] })
    chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-2') return ok({ chamber: junior })
      if (method === 'GET' && path === '/chambers/ch-2/members') return ok({ items: members.map((m) => ({ ...m, me: m.uuid === 'user-3', email: undefined, phone: undefined })) })
    })
    renderRoute('/advocate/chambers/ch-2?tab=audit', advocateUser())

    const tabs = await screen.findByRole('tablist', { name: 'Chamber sections' })
    expect(within(tabs).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Overview', 'Members 3', 'Roles and permissions'])
    // ?tab=audit without audit.view falls back to the overview.
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/Chamber figures and member workload are shown/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()

    await userEvent.click(screen.getByRole('tab', { name: 'Members 3' }))
    const panel = await screen.findByTestId('chamber-members')
    expect(within(panel).queryByRole('button', { name: /Manage/ })).toBeNull()
    expect(within(panel).queryByTestId('chamber-invite-form')).toBeNull()
    expect(within(panel).getByRole('button', { name: 'Leave chamber' })).toBeInTheDocument()
  })

  it('invites, changes a role and permissions, and removes a member with reassignment', async () => {
    const fetchMock = chambersApi(({ method, path, body }) => {
      if (method === 'POST' && path === '/chambers/ch-1/invitations') {
        if ((body as { contact: string }).contact === 'vikram@example.com') {
          return { status: 422, body: { success: false, code: 'validation_failed', message: 'Invalid.', errors: { contact: ['Already a member.'] } } }
        }
        return ok({ invitation: { uuid: 'inv-9' } }, 201)
      }
      if (method === 'PATCH' && path === '/chambers/ch-1/members/user-3') return ok({ member: members[2] })
      if (method === 'DELETE' && path === '/chambers/ch-1/members/user-3') {
        return ok({ reassigned: { cases: 4, clients: 2, hearings: 3, tasks: 1 } })
      }
    })
    renderRoute('/advocate/chambers/ch-1?tab=members', advocateUser())

    const panel = await screen.findByTestId('chamber-members')
    const rows = await within(panel).findAllByTestId('member-row')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('Asha Verma')
    expect(rows[0]).toHaveTextContent('You')
    // Neither the owner nor yourself can be managed.
    expect(within(rows[0]).queryByRole('button', { name: /Manage/ })).toBeNull()
    expect(rows[2]).toHaveTextContent('neha@example.com')

    // Invite
    const invite = within(panel).getByTestId('chamber-invite-form')
    await userEvent.click(within(invite).getByRole('button', { name: 'Send invitation' }))
    expect(within(invite).getByText('Enter a mobile number or an email.')).toBeInTheDocument()
    await userEvent.type(within(invite).getByLabelText(/Mobile number or email/), 'vikram@example.com')
    await userEvent.click(within(invite).getByRole('button', { name: 'Send invitation' }))
    expect(await within(invite).findByText('Already a member.')).toBeInTheDocument()
    await userEvent.clear(within(invite).getByLabelText(/Mobile number or email/))
    await userEvent.type(within(invite).getByLabelText(/Mobile number or email/), '+919876543210')
    await userEvent.selectOptions(within(invite).getByLabelText('Role'), 'senior_advocate')
    await userEvent.type(within(invite).getByLabelText('Message (optional)'), 'Welcome aboard')
    await userEvent.click(within(invite).getByRole('button', { name: 'Send invitation' }))
    expect(await within(invite).findByText(/Invitation saved for \+919876543210/)).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/chambers/ch-1/invitations')[1])).toEqual({
      contact: '+919876543210',
      role: 'senior_advocate',
      message: 'Welcome aboard',
    })

    // Role
    await userEvent.click(within(rows[2]).getByRole('button', { name: 'Manage: Neha Singh' }))
    const manager = within(rows[2]).getByTestId('member-manager')
    await userEvent.selectOptions(within(manager).getByLabelText('Role'), 'advocate')
    await userEvent.click(within(manager).getByRole('button', { name: 'Change role' }))
    expect(await within(manager).findByText('Role changed.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'PATCH', '/chambers/ch-1/members/user-3')[0])).toEqual({ role: 'advocate' })

    // Custom permissions
    expect(within(manager).getByRole('checkbox', { name: 'Manage hearings' })).toBeChecked()
    await userEvent.click(within(manager).getByRole('checkbox', { name: 'Share documents' }))
    await userEvent.click(within(manager).getByRole('checkbox', { name: 'Upload documents' }))
    await userEvent.click(within(manager).getByRole('button', { name: 'Save permissions' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/chambers/ch-1/members/user-3')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/chambers/ch-1/members/user-3')[1])).toEqual({ permissions: ['hearings.manage', 'documents.share'] })

    // Remove with reassignment (owner by default), after confirmation
    expect(within(manager).getByLabelText('Move their work to')).toHaveValue('user-1')
    await userEvent.selectOptions(within(manager).getByLabelText('Move their work to'), 'user-2')
    await userEvent.click(within(manager).getByRole('button', { name: 'Remove from chamber' }))
    expect(calls(fetchMock, 'DELETE', '/chambers/ch-1/members/user-3')).toHaveLength(0)
    const confirm = within(manager).getByRole('group', { name: 'Remove Neha Singh from the chamber?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove from chamber' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/chambers/ch-1/members/user-3')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'DELETE', '/chambers/ch-1/members/user-3')[0])).toEqual({ reassign_to: 'user-2' })
    expect(await within(panel).findByText('Neha Singh was removed. Moved: 4 cases, 2 clients, 3 hearings, 1 tasks.')).toBeInTheDocument()
  })

  it('puts a member with custom permissions back on the role permissions', async () => {
    const custom = members.map((m) => (m.uuid === 'user-3' ? { ...m, custom_permissions: true } : m))
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1/members') return ok({ items: custom })
      if (method === 'PATCH' && path === '/chambers/ch-1/members/user-3') return ok({ member: custom[2] })
    })
    renderRoute('/advocate/chambers/ch-1?tab=members', advocateUser())
    const rows = await screen.findAllByTestId('member-row')
    expect(rows[2]).toHaveTextContent('Custom permissions')
    await userEvent.click(within(rows[2]).getByRole('button', { name: 'Manage: Neha Singh' }))
    await userEvent.click(within(rows[2]).getByRole('button', { name: 'Use the role’s permissions'.replace('’', "'") }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/chambers/ch-1/members/user-3')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/chambers/ch-1/members/user-3')[0])).toEqual({ permissions: null })
  })

  it('leaves a chamber and forgets it as the selected practice', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-2')
    const junior = makeChamber({ uuid: 'ch-2', name: 'Rao Chambers', role: 'junior_advocate', permissions: ['hearings.manage'] })
    const fetchMock = chambersApi(
      ({ method, path }) => {
        if (method === 'GET' && path === '/chambers/ch-2') return ok({ chamber: junior })
        if (method === 'GET' && path === '/chambers/ch-2/members') return ok({ items: [] })
        if (method === 'POST' && path === '/chambers/ch-2/leave') return ok(null)
        if (method === 'GET' && path === '/chamber-invitations') return ok({ items: [] })
      },
      [independent, raoChambers],
    )
    const { router } = renderRoute('/advocate/chambers/ch-2?tab=members', advocateUser())
    await userEvent.click(await screen.findByRole('button', { name: 'Leave chamber' }))
    await userEvent.click(within(screen.getByRole('group', { name: /Leave this chamber\?/ })).getByRole('button', { name: 'Leave chamber' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/chambers'))
    expect(calls(fetchMock, 'POST', '/chambers/ch-2/leave')).toHaveLength(1)
    expect(localStorage.getItem(PRACTICE_STORAGE_KEY)).toBeNull()
  })

  it('lists and cancels invitations with a pending / all filter', async () => {
    const invitation = (overrides = {}) => ({
      uuid: 'inv-1',
      chamber: { uuid: 'ch-1', name: 'Verma Chambers' },
      contact: '+919876543210',
      role: 'junior_advocate',
      status: 'pending',
      message: null,
      invited_by: { uuid: 'user-1', name: 'Asha Verma' },
      expires_at: '2026-12-15T10:00:00+00:00',
      responded_at: null,
      created_at: '2026-12-08T10:00:00+00:00',
      ...overrides,
    })
    const fetchMock = chambersApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/chambers/ch-1/invitations') {
        return ok({
          items: search.get('status') === 'all' ? [invitation(), invitation({ uuid: 'inv-2', contact: 'old@example.com', status: 'expired' })] : [invitation()],
        })
      }
      if (method === 'DELETE' && path === '/chambers/ch-1/invitations/inv-1') return ok(null)
    })
    renderRoute('/advocate/chambers/ch-1?tab=invitations', advocateUser())

    const panel = await screen.findByTestId('chamber-invitations')
    const [row] = await within(panel).findAllByTestId('chamber-invitation')
    expect(row).toHaveTextContent('+919876543210')
    expect(row).toHaveTextContent('Junior advocate')
    expect(row).toHaveTextContent('Pending')
    expect(calls(fetchMock, 'GET', '/chambers/ch-1/invitations')[0].url.searchParams.get('status')).toBe('pending')

    await userEvent.click(within(panel).getByRole('radio', { name: 'All' }))
    expect(await within(panel).findByText('old@example.com')).toBeInTheDocument()
    expect(within(panel).getByText('Expired')).toBeInTheDocument()
    expect(within(panel).getAllByRole('button', { name: 'Cancel invitation' })).toHaveLength(1)

    await userEvent.click(within(panel).getByRole('button', { name: 'Cancel invitation' }))
    await userEvent.click(within(within(panel).getByRole('group', { name: 'Cancel the invitation to +919876543210?' })).getByRole('button', { name: 'Cancel invitation' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/chambers/ch-1/invitations/inv-1')).toHaveLength(1))
  })

  it('edits the role permission matrix and resets a role', async () => {
    const roles = {
      roles: [
        { role: 'owner', permissions: ALL, customized: false },
        { role: 'senior_advocate', permissions: ['practice.view_all', 'cases.manage', 'work.assign'], customized: false },
        { role: 'advocate', permissions: ['cases.manage', 'hearings.manage', 'documents.upload'], customized: true },
        { role: 'junior_advocate', permissions: ['hearings.manage', 'documents.upload'], customized: false },
        { role: 'staff', permissions: ['documents.upload'], customized: false },
      ],
      permissions: ALL,
      assignable_roles: ['senior_advocate', 'advocate', 'junior_advocate', 'staff'],
    }
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1/roles') return ok(roles)
      if (method === 'PUT' && path === '/chambers/ch-1/roles/junior_advocate') return ok(null)
      if (method === 'DELETE' && path === '/chambers/ch-1/roles/advocate') return ok(null)
    })
    renderRoute('/advocate/chambers/ch-1?tab=roles', advocateUser())

    const panel = await screen.findByTestId('chamber-roles')
    const save = await within(panel).findByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()
    expect(within(panel).getByRole('columnheader', { name: /^Advocate\s*Changed$/ })).toBeInTheDocument()
    expect(within(panel).queryByRole('checkbox', { name: 'Assign work for Owner' })).toBeNull()

    await userEvent.click(within(panel).getByRole('checkbox', { name: 'Assign work for Junior advocate' }))
    await userEvent.click(within(panel).getByRole('checkbox', { name: 'Upload documents for Junior advocate' }))
    await userEvent.click(save)
    expect(await within(panel).findByText('Role permissions saved.')).toBeInTheDocument()
    expect(calls(fetchMock, 'PUT', '/chambers/ch-1/roles/junior_advocate')).toHaveLength(1)
    // Sent in the API's permission order.
    expect(bodyOf(calls(fetchMock, 'PUT', '/chambers/ch-1/roles/junior_advocate')[0])).toEqual({ permissions: ['work.assign', 'hearings.manage'] })
    expect(calls(fetchMock, 'PUT', '/chambers/ch-1/roles/advocate')).toHaveLength(0)

    await userEvent.click(within(panel).getByRole('button', { name: 'Reset Advocate to defaults' }))
    await userEvent.click(
      within(within(panel).getByRole('group', { name: 'Reset Advocate to the default permissions?' })).getByRole('button', { name: 'Reset Advocate to defaults' }),
    )
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/chambers/ch-1/roles/advocate')).toHaveLength(1))
    expect(await within(panel).findByText('Advocate uses the default permissions again.')).toBeInTheDocument()
  })

  it('shows one role at a time on phones and keeps changes across roles', async () => {
    // Phone width: (min-width: 768px) does not match.
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
    const roles = {
      roles: [
        { role: 'owner', permissions: ALL, customized: false },
        { role: 'senior_advocate', permissions: ['practice.view_all', 'cases.manage', 'work.assign'], customized: false },
        { role: 'junior_advocate', permissions: ['hearings.manage', 'documents.upload'], customized: true },
      ],
      permissions: ALL,
      assignable_roles: ['senior_advocate', 'junior_advocate'],
    }
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1/roles') return ok(roles)
      if (method === 'PUT') return ok(null)
    })
    renderRoute('/advocate/chambers/ch-1?tab=roles', advocateUser())

    const list = await screen.findByTestId('role-permissions-list')
    expect(screen.queryByRole('table')).toBeNull()
    const picker = within(list).getByRole('combobox', { name: 'Role' })
    // The owner always has everything, so it is not offered; the first editable role is shown.
    expect(within(picker).queryByRole('option', { name: 'Owner' })).toBeNull()
    expect(within(picker).getByRole('option', { name: 'Junior advocate (Changed)' })).toBeInTheDocument()
    expect(within(list).getByRole('checkbox', { name: 'Assign work for Senior advocate' })).toBeChecked()
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Assign work for Senior advocate' }))

    await userEvent.selectOptions(picker, 'junior_advocate')
    expect(within(list).getByRole('checkbox', { name: 'Upload documents for Junior advocate' })).toBeChecked()
    await userEvent.click(within(list).getByRole('checkbox', { name: 'Share documents for Junior advocate' }))

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Role permissions saved.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'PUT', '/chambers/ch-1/roles/senior_advocate')[0])).toEqual({ permissions: ['practice.view_all', 'cases.manage'] })
    expect(bodyOf(calls(fetchMock, 'PUT', '/chambers/ch-1/roles/junior_advocate')[0])).toEqual({
      permissions: ['hearings.manage', 'documents.upload', 'documents.share'],
    })
  })

  it('shows the role matrix read-only without members.manage', async () => {
    const senior = makeChamber({ role: 'senior_advocate', permissions: ['members.invite', 'audit.view'] })
    chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1') return ok({ chamber: senior })
      if (method === 'GET' && path === '/chambers/ch-1/roles') {
        return ok({ roles: [{ role: 'staff', permissions: ['documents.upload'], customized: false }], permissions: ALL, assignable_roles: ['staff'] })
      }
    })
    renderRoute('/advocate/chambers/ch-1?tab=roles', advocateUser())
    const panel = await screen.findByTestId('chamber-roles')
    expect(await within(panel).findByText('Only members who manage the chamber can change role permissions.')).toBeInTheDocument()
    expect(within(panel).getByRole('checkbox', { name: 'Upload documents for Staff' })).toBeDisabled()
    expect(within(panel).queryByRole('button', { name: 'Save changes' })).toBeNull()
  })

  it('filters and pages the audit log', async () => {
    const entry = (n: number) => ({
      uuid: `audit-${n}`,
      type: 'member_invited',
      actor: { uuid: 'user-1', name: 'Asha Verma' },
      subject_user: null,
      subject: { type: 'invitation', uuid: 'inv-1', label: '+91•••••43210' },
      properties: { contact: '+91•••••43210', role: 'junior_advocate' },
      created_at: '2026-12-08T10:00:00+00:00',
    })
    const fetchMock = chambersApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/chambers/ch-1/audit') {
        const page = Number(search.get('page') ?? 1)
        if (search.get('type') === 'member_role_changed') {
          return ok(
            paged(
              [
                {
                  uuid: 'audit-x',
                  type: 'member_role_changed',
                  actor: { uuid: 'user-1', name: 'Asha Verma' },
                  subject_user: { uuid: 'user-3', name: 'Neha Singh' },
                  subject: null,
                  properties: { from: 'junior_advocate', to: 'advocate' },
                  created_at: '2026-12-08T11:00:00+00:00',
                },
              ],
              1,
              1,
              25,
            ),
          )
        }
        return ok(paged(Array.from({ length: page === 1 ? 25 : 5 }, (_, i) => entry(i + (page - 1) * 25)), 30, page, 25))
      }
    })
    renderRoute('/advocate/chambers/ch-1?tab=audit', advocateUser())

    const panel = await screen.findByTestId('chamber-audit')
    expect(await within(panel).findAllByTestId('audit-entry')).toHaveLength(25)
    expect(within(panel).getAllByTestId('audit-entry')[0]).toHaveTextContent('+91•••••43210 invited as Junior advocate')
    expect(within(panel).getAllByTestId('audit-entry')[0]).toHaveTextContent('by Asha Verma')

    await userEvent.click(within(panel).getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(within(panel).getAllByTestId('audit-entry')).toHaveLength(5))
    expect(calls(fetchMock, 'GET', '/chambers/ch-1/audit').at(-1)!.url.searchParams.get('page')).toBe('2')

    await userEvent.selectOptions(within(panel).getByLabelText('Activity'), 'member_role_changed')
    await userEvent.selectOptions(within(panel).getByLabelText('Member'), 'user-3')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/chambers/ch-1/audit').at(-1)!.url.searchParams
      expect([last.get('type'), last.get('member'), last.get('page')]).toEqual(['member_role_changed', 'user-3', '1'])
    })
    expect(await within(panel).findByText('Neha Singh: role changed from Junior advocate to Advocate')).toBeInTheDocument()
  })
})

describe('member detail', () => {
  it('shows role, permissions, workload and loads more activity', async () => {
    const fetchMock = chambersApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/chambers/ch-1/dashboard') {
        return ok({
          totals: {},
          members: [
            {
              user: { uuid: 'user-3', name: 'Neha Singh' },
              role: 'junior_advocate',
              active_cases: 7,
              hearings_next_7_days: 3,
              overdue_hearings: 0,
              open_tasks: 4,
              overdue_tasks: 2,
              documents_30_days: 11,
              last_activity_at: null,
            },
          ],
          generated_at: '2026-12-09T10:00:00+00:00',
        })
      }
      if (method === 'GET' && path === '/chambers/ch-1/members/user-3/activity') {
        if (search.get('before') === 'cursor-1') {
          return ok({
            items: [
              {
                source: 'document',
                type: 'uploaded',
                case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
                document: { uuid: 'doc-1', title: 'Vakalatnama' },
                subject_user: null,
                properties: { file: 'vakalatnama.pdf' },
                created_at: '2026-12-01T10:00:00+00:00',
              },
            ],
            next_before: null,
          })
        }
        return ok({
          items: [
            {
              source: 'chamber',
              type: 'case_assigned',
              case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
              document: null,
              subject_user: { uuid: 'user-3', name: 'Neha Singh' },
              properties: {},
              created_at: '2026-12-08T10:00:00+00:00',
            },
            {
              source: 'case',
              type: 'hearing_scheduled',
              case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
              document: null,
              subject_user: null,
              properties: { date: '2026-12-20' },
              created_at: '2026-12-07T10:00:00+00:00',
            },
          ],
          next_before: 'cursor-1',
        })
      }
    })
    renderRoute('/advocate/chambers/ch-1/members/user-3', advocateUser())

    const page = await screen.findByTestId('member-detail')
    expect(await within(page).findByRole('heading', { level: 1, name: 'Neha Singh' })).toBeInTheDocument()
    expect(within(page).getByTestId('role-badge')).toHaveTextContent('Junior advocate')
    const permissions = within(page).getByTestId('member-permissions')
    expect(permissions).toHaveTextContent('Manage hearings')
    expect(permissions).toHaveTextContent('Upload documents')
    const workload = await within(page).findByTestId('member-workload')
    expect(within(workload).getByText('Open tasks').nextSibling).toHaveTextContent('4')
    expect(within(workload).getByText('Overdue tasks').nextSibling).toHaveClass('text-danger-strong')

    const activity = within(page).getByTestId('member-activity')
    const items = await within(activity).findAllByTestId('member-activity-item')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Case Sharma v. State of UP assigned to Neha Singh')
    expect(items[1]).toHaveTextContent('Hearing scheduled for 20 Dec 2026')

    await userEvent.click(within(activity).getByRole('button', { name: 'Load more' }))
    expect(await within(activity).findByText('Uploaded vakalatnama.pdf')).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/chambers/ch-1/members/user-3/activity').at(-1)!.url.searchParams.get('before')).toBe('cursor-1')
    expect(within(activity).queryByRole('button', { name: 'Load more' })).toBeNull()
  })
})

describe('assignment', () => {
  it('changes the responsible advocate and team of a case', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-1')
    const record = caseDetail({ advocate: { uuid: 'user-1', name: 'Asha Verma' }, team: [{ uuid: 'user-1', name: 'Asha Verma', role: 'owner' }, { uuid: 'user-3', name: 'Neha Singh', role: 'junior_advocate' }] })
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(record)
      if (method === 'GET' && path === '/practice/members') return ok(practiceMembers)
      if (method === 'PUT' && path === '/cases/case-1/assignment') return ok(record)
    })
    renderRoute('/advocate/cases/case-1', advocateUser())

    const card = await screen.findByTestId('case-team')
    expect(card).toHaveTextContent('Responsible advocate')
    expect(within(card).getByRole('list', { name: 'Team' })).toHaveTextContent('Neha Singh')
    await userEvent.click(await within(card).findByRole('button', { name: 'Change' }))
    await userEvent.selectOptions(within(card).getByRole('combobox', { name: 'Responsible advocate' }), 'user-2')
    expect(within(card).getByRole('option', { name: 'Neha Singh (Junior advocate)' })).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Asha Verma (you)' }))
    await userEvent.click(within(card).getByRole('button', { name: 'Save assignment' }))

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/cases/case-1/assignment')).toHaveLength(1))
    const put = calls(fetchMock, 'PUT', '/cases/case-1/assignment')[0]
    expect(bodyOf(put)).toEqual({ advocate_id: 'user-2', team: ['user-3', 'user-1'] })
    expect(header(put)).toBe('ch-1')
  })

  it('changes the responsible advocate of a client', async () => {
    const client = {
      uuid: 'client-1',
      type: 'individual',
      name: 'Ravi Kumar',
      phone: null,
      alternate_phone: null,
      email: null,
      address: null,
      city: null,
      state: null,
      pincode: null,
      preferred_locale: 'en',
      internal_notes: null,
      archived: false,
      archived_at: null,
      advocate: { uuid: 'user-1', name: 'Asha Verma' },
      portal: { status: 'none', invitation: null },
      created_at: null,
      updated_at: null,
    }
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client, cases: [], invitations: [] })
      if (method === 'GET' && path === '/practice/members') return ok(practiceMembers)
      if (method === 'PUT' && path === '/clients/client-1/assignment') return ok({ client })
    })
    renderRoute('/advocate/clients/client-1', advocateUser())

    const card = await screen.findByTestId('client-advocate')
    expect(card).toHaveTextContent('Asha Verma')
    await userEvent.click(await within(card).findByRole('button', { name: 'Change' }))
    await userEvent.selectOptions(within(card).getByRole('combobox', { name: 'Responsible advocate' }), 'user-3')
    await userEvent.click(within(card).getByRole('button', { name: 'Save assignment' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/clients/client-1/assignment')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/clients/client-1/assignment')[0])).toEqual({ advocate_id: 'user-3' })
  })

  it('offers no member pickers in a one-person practice', async () => {
    chambersApi(
      ({ method, path }) => {
        if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
        if (method === 'GET' && path === '/practice/members') return ok({ items: [practiceMembers.items[0]] })
      },
      [independent],
    )
    renderRoute('/advocate/cases/case-1', advocateUser())
    const card = await screen.findByTestId('case-team')
    expect(card).toHaveTextContent('No other team members.')
    expect(within(card).queryByRole('button', { name: 'Change' })).toBeNull()
  })

  it('assigns a hearing to a member and shows the assignee', async () => {
    const hearing = makeHearing({ assignee: { uuid: 'user-3', name: 'Neha Singh' } })
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing })
      if (method === 'GET' && path === '/practice/members') return ok(practiceMembers)
      if (method === 'PATCH' && path === '/hearings/hearing-1') return ok({ hearing })
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] })
    })
    const { router } = renderRoute('/advocate/hearings/hearing-1/edit', advocateUser())

    const select = await screen.findByLabelText('Assigned to')
    expect(select).toHaveValue('user-3')
    await userEvent.selectOptions(select, 'user-2')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/hearings/hearing-1')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/hearings/hearing-1')[0]).assigned_to).toBe('user-2')

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/hearings/hearing-1'))
    const detail = await screen.findByTestId('hearing-detail')
    expect(within(detail).getByText('Assigned to').nextSibling).toHaveTextContent('Neha Singh')
  })

  it('hides hearing editing from a member without hearings.manage', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-2')
    const staffChamber: Practice = { ...raoChambers, role: 'staff', permissions: ['documents.upload'] }
    chambersApi(
      ({ method, path }) => {
        if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing: makeHearing() })
        if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] })
      },
      [independent, staffChamber],
    )
    renderRoute('/advocate/hearings/hearing-1', advocateUser())
    expect(await screen.findByTestId('practice-switcher')).toHaveValue('ch-2')
    expect(await screen.findByTestId('hearing-detail')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.queryByTestId('outcome-panel')).toBeNull()
  })
})

describe('dashboard chambers widget', () => {
  it('shows invitations with accept / decline, memberships and the current chamber workload', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-1')
    const data = dashboard(
      {
        invitations: [{ uuid: 'inv-1', chamber: { uuid: 'ch-3', name: 'Mehta Chambers' }, role: 'junior_advocate', expires_at: '2026-12-15T10:00:00+00:00' }],
        memberships: [{ uuid: 'ch-1', name: 'Verma Chambers', role: 'owner' }],
        current: {
          uuid: 'ch-1',
          name: 'Verma Chambers',
          members: 3,
          pending_invitations: 1,
          workload: [
            {
              user: { uuid: 'user-3', name: 'Neha Singh' },
              role: 'junior_advocate',
              active_cases: 7,
              hearings_next_7_days: 3,
              overdue_hearings: 0,
              open_tasks: 4,
              overdue_tasks: 0,
              documents_30_days: 1,
              last_activity_at: null,
            },
          ],
        },
      },
      vermaChambers,
    )
    const fetchMock = chambersApi(({ method, path }) => {
      if (method === 'GET' && path === '/dashboard/advocate') return ok(data)
      if (method === 'POST' && path === '/chamber-invitations/inv-1/accept') return ok({ practice: vermaChambers })
    })
    renderRoute('/advocate', advocateUser())

    const widget = await screen.findByTestId('widget-chambers')
    expect(within(widget).getByRole('heading', { name: 'Chambers' })).toBeInTheDocument()
    expect(within(widget).getByTestId('widget-invitation')).toHaveTextContent('Mehta Chambers · as Junior advocate')
    expect(within(widget).getByRole('link', { name: /Verma Chambers/ })).toHaveAttribute('href', '/advocate/chambers/ch-1')
    const current = within(widget).getByTestId('widget-chamber-current')
    expect(current).toHaveTextContent('Verma Chambers: 3 members, 1 pending invitations')
    expect(within(current).getByRole('link', { name: /Neha Singh/ })).toHaveTextContent('7 active cases · 3 hearings (7 days) · 4 open tasks')
    expect(within(widget).getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/advocate/chambers')

    await userEvent.click(within(widget).getByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/chamber-invitations/inv-1/accept')).toHaveLength(1))
    expect(header(calls(fetchMock, 'GET', '/dashboard/advocate')[0])).toBe('ch-1')
  })

  it('hides quick actions the member is not allowed to use', async () => {
    localStorage.setItem(PRACTICE_STORAGE_KEY, 'ch-2')
    chambersApi(({ method, path }) => (method === 'GET' && path === '/dashboard/advocate' ? ok(dashboard(undefined, raoChambers)) : undefined), [
      independent,
      raoChambers,
    ])
    renderRoute('/advocate', advocateUser())
    const actions = await screen.findByRole('region', { name: 'Quick actions' })
    await screen.findByTestId('practice-switcher')
    expect(within(actions).queryByText('New case')).toBeNull()
    expect(within(actions).getByRole('link', { name: /Schedule hearing/ })).toBeInTheDocument()
    expect(within(actions).getByRole('link', { name: /Add task/ })).toBeInTheDocument()
  })
})

describe('notification settings', () => {
  it('labels the chamber updates category', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practices') return ok(practiceList([independent]))
      if (method === 'GET' && path === '/account/devices') return ok([])
      if (method === 'GET' && path === '/account/notification-preferences') {
        return ok({ categories: [{ key: 'chamber_updates', channels: [{ channel: 'in_app', enabled: true, available: true, locked: true }] }] })
      }
      if (method === 'GET' && path === '/account/notification-deliveries') return ok(paged([]))
    })
    renderRoute('/advocate/settings', advocateUser())
    expect(await screen.findByRole('group', { name: 'Chamber updates' })).toBeInTheDocument()
    expect(screen.getByText('Chamber invitations, role changes, removal and work assigned to you.')).toBeInTheDocument()
  })
})

describe('Hindi', () => {
  it('renders the chambers pages in Hindi', async () => {
    chambersApi(({ path }) => (path === '/chamber-invitations' ? ok({ items: [] }) : undefined))
    const { router } = renderRoute('/advocate/chambers', advocateUser({ locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'चैंबर' })).toBeInTheDocument()
    expect(await screen.findByTestId('chamber-card')).toHaveTextContent('स्वामी')
    expect(screen.getByText('कोई लंबित आमंत्रण नहीं।')).toBeInTheDocument()

    await router.navigate('/advocate/chambers/ch-1?tab=members')
    const panel = await screen.findByTestId('chamber-members')
    expect(await within(panel).findByText('जूनियर अधिवक्ता')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'आमंत्रण भेजें' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'भूमिकाएँ और अनुमतियाँ' })).toBeInTheDocument()
  })
})
