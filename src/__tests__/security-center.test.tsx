import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import { PersonSessionsCard } from '@/features/admin/security/components'
import type { AdminSessionItem, SecurityAlert } from '@/features/admin/security/types'
import type { AdminSummary, AuthUser } from '@/features/auth/types'
import { notificationHref } from '@/features/notifications/links'
import { setSessionEndedNotice } from '@/lib/api/sessionEvents'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { adminSummaryFor, makeUser, renderRoute } from '@/test/utils'

afterEach(() => {
  setSessionEndedNotice(false)
})

/** A Super Admin whose console is open. */
function admin(summary: Partial<AdminSummary> = {}): AuthUser {
  return makeUser(['super_admin'], [], { admin: { ...adminSummaryFor([]), session_active: true, ...summary } })
}

const failure = (status: number, code: string, message = 'Refused.') => ({ status, body: { success: false, code, message } })

async function signInWithPassword() {
  await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'root@example.test')
  await userEvent.type(screen.getByLabelText('Password'), 'not-a-real-password')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('admin sign-in', () => {
  it('opens the console right after the password', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/auth/login') return failure(403, 'admin_sign_in_required')
      if (method === 'POST' && path === '/auth/admin/login') return ok({ user: admin() })
    })
    const { router } = renderRoute('/login?redirect=%2Fadmin%2Fsecurity')
    await signInWithPassword()
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/security'))
    expect(calls(fetchMock, 'POST', '/auth/admin/login')).toHaveLength(1)
  })
})

const alert = (overrides: Partial<SecurityAlert> = {}): SecurityAlert => ({
  uuid: 'al-1',
  rule: 'failed_attempts_account',
  severity: 'medium',
  status: 'open',
  user: { uuid: 'u-9', name: 'Asha Rao', email: 'a•••@example.test', role: 'advocate', is_admin: false },
  network: '203.0.113.0/24',
  device: 'Chrome · Windows',
  channel: 'web',
  occurrences: 3,
  details: { failures: 12, window_minutes: 15 },
  first_seen_at: '2026-12-14T08:00:00+00:00',
  last_seen_at: '2026-12-14T08:20:00+00:00',
  acknowledged: null,
  resolved: null,
  ...overrides,
})

const securityViewer = () => admin({ level: 'admin', role: 'support_admin', role_name: 'Support Admin', permissions: ['dashboard.view', 'security.view'] })

describe('security alerts', () => {
  it('lists alerts with counts and filters them', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/security/alerts') return ok({ ...paged([alert(), alert({ uuid: 'al-2', rule: 'admin_new_device', severity: 'high', user: null })]), counts: { open: 2, open_high: 1, acknowledged: 4 } })
      return undefined
    })
    renderRoute('/admin/security/alerts', admin())

    expect(await screen.findByRole('link', { name: 'Repeated failed sign-ins (one account)' })).toHaveAttribute('href', '/admin/security/alerts/al-1')
    expect(screen.getByRole('link', { name: 'Console sign-in from a new device' })).toBeInTheDocument()
    expect(screen.getByTestId('security-alert-counts')).toHaveTextContent(/Open2/)
    expect(screen.getByTestId('security-alert-counts')).toHaveTextContent(/Acknowledged4/)
    expect(calls(fetchMock, 'GET', '/admin/security/alerts')[0].url.searchParams.get('status')).toBe('open')

    await userEvent.selectOptions(screen.getByLabelText('Severity'), 'high')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/security/alerts').some(({ url }) => url.searchParams.get('severity') === 'high')).toBe(true))
  })

  it('acknowledges an alert with an optional note and resolves it with a required note', async () => {
    let current = alert()
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/security/alerts/al-1') return ok(current)
      if (method === 'POST' && path === '/admin/security/alerts/al-1/acknowledge') {
        current = alert({ status: 'acknowledged', acknowledged: { by: 'Owner', at: '2026-12-14T09:00:00+00:00' } })
        return { body: { success: true, data: current, message: 'The alert is acknowledged.' } }
      }
      if (method === 'POST' && path === '/admin/security/alerts/al-1/resolve') {
        current = alert({ status: 'resolved', resolved: { by: 'Owner', at: '2026-12-14T09:30:00+00:00', note: (body as { note: string }).note } })
        return { body: { success: true, data: current, message: 'The alert is resolved.' } }
      }
      return undefined
    })
    renderRoute('/admin/security/alerts/al-1', admin())

    const facts = await screen.findByTestId('security-alert-facts')
    expect(facts).toHaveTextContent('203.0.113.0/24')
    expect(facts).toHaveTextContent('Chrome · Windows')
    expect(facts).toHaveTextContent('Failed attempts12')
    expect(within(facts).getByRole('link', { name: 'Asha Rao · a•••@example.test' })).toHaveAttribute('href', '/admin/advocates/u-9')

    await userEvent.click(screen.getByRole('button', { name: 'Acknowledge' }))
    const dialog = await screen.findByTestId('note-dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Acknowledge' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/security/alerts/al-1/acknowledge')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/security/alerts/al-1/acknowledge')[0])).toEqual({ note: null })

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    const resolve = await screen.findByTestId('note-dialog')
    const confirm = within(resolve).getByRole('button', { name: 'Resolve' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(resolve).getByLabelText('Note'), 'Password reset by the owner')
    await userEvent.click(confirm)
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/security/alerts/al-1/resolve')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/security/alerts/al-1/resolve')[0])).toEqual({ note: 'Password reset by the owner' })
    expect(await screen.findByTestId('security-alert-handling')).toHaveTextContent('Password reset by the owner')
  })

  it('hides acknowledge and resolve without security.edit', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/security/alerts/al-1' ? ok(alert()) : undefined))
    renderRoute('/admin/security/alerts/al-1', securityViewer())
    expect(await screen.findByTestId('security-alert-facts')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Resolve' })).toBeNull()
  })

  it('shows the security nav group only with the permission', async () => {
    mockApi(() => ok({}))
    renderRoute('/admin', admin({ level: 'admin', role: 'x', role_name: 'X', permissions: ['dashboard.view'] }))
    expect(await screen.findByRole('main')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Security alerts' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Console sessions' })).toBeNull()
  })
})

const session = (overrides: Partial<AdminSessionItem> = {}): AdminSessionItem => ({
  uuid: '11111111-1111-4111-8111-111111111111',
  admin: { uuid: 'a-2', name: 'Ravi Kumar', email: 'r•••@example.test', is_owner: false, is_me: false },
  device: 'Firefox · Linux',
  network: '198.51.100.0/24',
  console_opened_at: '2026-12-14T07:00:00+00:00',
  last_seen_at: '2026-12-14T08:00:00+00:00',
  recently_active: true,
  created_at: '2026-12-14T07:00:00+00:00',
  ...overrides,
})

describe('console sessions', () => {
  it("ends another admin's console session with a reason; never your own", async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/security/sessions')
        return ok({ items: [session({ uuid: '22222222-2222-4222-8222-222222222222', admin: { ...session().admin, uuid: 'a-me', name: 'Me Myself', is_me: true, is_owner: true } }), session()] })
      if (method === 'POST' && path === '/admin/security/sessions/11111111-1111-4111-8111-111111111111/end') return { body: { success: true, data: null, message: 'The session has ended.' } }
      return undefined
    })
    renderRoute('/admin/security/sessions', admin())

    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    expect(screen.getAllByText('Active now').length).toBe(2)
    expect(screen.queryByRole('button', { name: 'End the console session of Me Myself' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'End the console session of Ravi Kumar' }))
    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Left the laptop open')
    await userEvent.click(within(dialog).getByRole('button', { name: 'End session' }))

    const path = '/admin/security/sessions/11111111-1111-4111-8111-111111111111/end'
    await waitFor(() => expect(calls(fetchMock, 'POST', path)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', path)[0])).toEqual({ reason: 'Left the laptop open' })
  })

  it('shows no end buttons without security.edit', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/security/sessions' ? ok({ items: [session()] }) : undefined))
    renderRoute('/admin/security/sessions', securityViewer())
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /End the console session/ })).toBeNull()
  })
})

describe('people sessions card', () => {
  it('lists app sign-ins and website sessions and ends one with a reason', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/people/u-9/sessions')
        return ok({
          user: { uuid: 'u-9', name: 'Asha Rao', email: 'a•••@example.test', role: 'advocate', is_admin: false },
          items: [
            { id: '41', kind: 'app', device: 'Pixel 9', network: null, last_seen_at: '2026-12-14T08:00:00+00:00', created_at: null },
            { id: '33333333-3333-4333-8333-333333333333', kind: 'web', device: 'Chrome · Windows', network: '203.0.113.0/24', last_seen_at: null, created_at: null },
          ],
        })
      if (method === 'POST' && path === '/admin/people/u-9/sessions/33333333-3333-4333-8333-333333333333/end') return { body: { success: true, data: null, message: 'The session has ended.' } }
      return undefined
    })
    render(
      <AppProviders queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} initialUser={admin()}>
        <PersonSessionsCard userUuid="u-9" manageable />
      </AppProviders>,
    )
    const card = await screen.findByTestId('people-sessions')
    expect(await within(card).findByText('Pixel 9')).toBeInTheDocument()
    expect(within(card).getByText('Website')).toBeInTheDocument()
    expect(within(card).getByText('Mobile app')).toBeInTheDocument()
    expect(card).toHaveTextContent('Network 203.0.113.0/24')

    await userEvent.click(within(card).getByRole('button', { name: 'End the session on Chrome · Windows' }))
    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Asked by the advocate')
    await userEvent.click(within(dialog).getByRole('button', { name: 'End' }))
    const path = '/admin/people/u-9/sessions/33333333-3333-4333-8333-333333333333/end'
    await waitFor(() => expect(calls(fetchMock, 'POST', path)).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', path)[0])).toEqual({ reason: 'Asked by the advocate' })
  })

  it('shows sessions read-only for accounts with console access or without security.edit', async () => {
    mockApi(({ path }) =>
      path === '/admin/people/u-9/sessions'
        ? ok({ user: { uuid: 'u-9', name: 'A', email: null, role: 'advocate', is_admin: true }, items: [{ id: '41', kind: 'app', device: 'Pixel 9', network: null, last_seen_at: null, created_at: null }] })
        : undefined,
    )
    render(
      <AppProviders queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} initialUser={admin()}>
        <PersonSessionsCard userUuid="u-9" manageable={false} />
      </AppProviders>,
    )
    const card = await screen.findByTestId('people-sessions')
    expect(await within(card).findByText('Pixel 9')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: /End the session/ })).toBeNull()
  })
})

describe('account devices and website sessions', () => {
  const devices = [
    { id: '7', kind: 'app', name: 'Pixel 9', network: null, last_used_at: '2026-12-08T09:30:00+00:00', created_at: null, expires_at: null, current: false },
    { id: '44444444-4444-4444-8444-444444444444', kind: 'web', name: 'Firefox · Linux', network: '198.51.100.0/24', last_used_at: '2026-12-14T09:30:00+00:00', created_at: null, expires_at: null, current: false },
    { id: '55555555-5555-4555-8555-555555555555', kind: 'web', name: 'Chrome · Windows', network: '203.0.113.0/24', last_used_at: null, created_at: null, expires_at: null, current: true },
  ]

  it('lists app sign-ins and website sessions and ends another website session', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/devices') return ok(devices)
      if (method === 'DELETE' && path === '/account/sessions/44444444-4444-4444-8444-444444444444') return ok(null)
      return undefined
    })
    renderRoute('/advocate/settings', makeUser(['advocate']))

    const card = await screen.findByRole('region', { name: 'Devices and sessions' })
    expect(await within(card).findByText('Firefox · Linux')).toBeInTheDocument()
    expect(within(card).getAllByText('Website')).toHaveLength(2)
    expect(within(card).getByText('Mobile app')).toBeInTheDocument()
    expect(within(card).getByText('This device')).toBeInTheDocument()
    expect(card).toHaveTextContent('Network 198.51.100.0/24')
    expect(within(card).getByRole('button', { name: 'Sign out of this browser (Chrome · Windows)' })).toBeInTheDocument()

    await userEvent.click(within(card).getByRole('button', { name: 'End the website session on Firefox · Linux' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/account/sessions/44444444-4444-4444-8444-444444444444')).toHaveLength(1))
    expect(screen.getByText(/ends every website session/)).toBeInTheDocument()
  })

  it('shows the Hindi labels', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/account/devices' ? ok(devices) : undefined))
    renderRoute('/advocate/settings', makeUser(['advocate'], [], { locale: 'hi' }))
    const card = await screen.findByRole('region', { name: 'डिवाइस और सत्र' })
    expect(await within(card).findAllByText('वेबसाइट')).toHaveLength(2)
  })

  it('signs out with a notice when the website session was ended elsewhere', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/devices') return failure(401, 'session_ended', 'Your session has ended.')
      if (path.startsWith('/')) return failure(401, 'unauthenticated')
      return undefined
    })
    const { router } = renderRoute('/advocate/settings', makeUser(['advocate']))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(await screen.findByTestId('session-ended-notice')).toHaveTextContent(/ended from another device/)
  })
})

describe('security notification links', () => {
  it('opens the alert in the console and the account settings for advocates', () => {
    expect(notificationHref({ type: 'security_alert', alert: 'al-1' }, 'admin')).toBe('/admin/security/alerts/al-1')
    expect(notificationHref({ type: 'security_alert' }, 'admin')).toBe('/admin/security?tab=alerts')
    expect(notificationHref({ type: 'account_security' }, 'admin')).toBeNull()
    expect(notificationHref({ type: 'account_security' }, 'advocate')).toBe('/advocate/settings#devices')
    expect(notificationHref({ type: 'security_alert', alert: 'al-1' }, 'advocate')).toBeNull()
  })
})
