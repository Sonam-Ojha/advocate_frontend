import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import { PersonSessionsCard } from '@/features/admin/security/components'
import type { AdminSessionItem, SecurityAlert } from '@/features/admin/security/types'
import type { AdminAccount } from '@/features/admin/types'
import type { AdminSummary, AdminTwoFactorState, AuthUser } from '@/features/auth/types'
import { notificationHref } from '@/features/notifications/links'
import { setSessionEndedNotice } from '@/lib/api/sessionEvents'
import { routes } from '@/routes/routes'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { adminSummaryFor, makeUser, renderRoute } from '@/test/utils'

afterEach(() => {
  setSessionEndedNotice(false)
})

const twoFactor = (overrides: Partial<AdminTwoFactorState> = {}): AdminTwoFactorState => ({
  required: true,
  enabled: true,
  passed: true,
  pending: false,
  recovery_codes_left: 10,
  ...overrides,
})

/** A Super Admin whose console is open (`passed`) or waiting for the code step (`pending`). */
function admin(state: 'open' | 'challenge' | 'setup', summary: Partial<AdminSummary> = {}): AuthUser {
  const open = state === 'open'
  return makeUser(['super_admin'], [], {
    admin: {
      ...adminSummaryFor([]),
      session_active: open,
      two_factor: twoFactor({ passed: open, pending: !open, enabled: state !== 'setup', recovery_codes_left: state === 'setup' ? 0 : 10 }),
      ...summary,
    },
  })
}

const failure = (status: number, code: string, message = 'Refused.') => ({ status, body: { success: false, code, message } })

/** Renders the route tree without an injected user: the session comes from GET /auth/me like in the running app. */
function renderLive(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  )
  return { router }
}

async function signInWithPassword() {
  await userEvent.type(await screen.findByLabelText('Email address'), 'root@example.test')
  await userEvent.type(screen.getByLabelText('Password'), 'not-a-real-password')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('admin sign-in with two-factor', () => {
  it('asks for the code after the password, shows a wrong code and opens the console with the right one', async () => {
    let attempts = 0
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/auth/admin/login') return ok({ user: admin('challenge'), two_factor: 'challenge' })
      if (method === 'POST' && path === '/admin/two-factor/verify') {
        attempts += 1
        return attempts === 1
          ? { status: 422, body: { success: false, code: 'two_factor_invalid_code', message: 'That code is not valid.', errors: { code: ['That code is not valid.'] } } }
          : ok({ method: 'totp', recovery_codes_left: 10, user: admin('open') })
      }
      return undefined
    })
    const { router } = renderRoute('/admin/login?redirect=%2Fadmin%2Fsecurity%2Ftwo-factor')
    await signInWithPassword()

    const step = await screen.findByTestId('two-factor-challenge')
    expect(router.state.location.pathname).toBe('/admin/login')
    const field = within(step).getByLabelText('Authentication code')
    const submit = within(step).getByRole('button', { name: 'Verify and open the console' })
    expect(submit).toBeDisabled()
    await userEvent.type(field, '12a3456')
    expect(field).toHaveValue('123456')
    await userEvent.click(submit)
    expect(await within(step).findByText('That code is not valid.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/login')

    await userEvent.clear(field)
    await userEvent.type(field, '654321')
    await userEvent.click(within(step).getByRole('button', { name: 'Verify and open the console' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/security/two-factor'))
    const verifies = calls(fetchMock, 'POST', '/admin/two-factor/verify')
    expect(verifies.map(bodyOf)).toEqual([{ code: '123456' }, { code: '654321' }])
    // The session (and its CSRF token) was regenerated: the XSRF cookie is fetched again after the code.
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls.slice(urls.findLastIndex((url) => url.endsWith('/admin/two-factor/verify'))).some((url) => url.endsWith('/sanctum/csrf-cookie'))).toBe(true)
  })

  it('accepts a recovery code instead of the app code', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/auth/admin/login') return ok({ user: admin('challenge'), two_factor: 'challenge' })
      if (method === 'POST' && path === '/admin/two-factor/verify') return ok({ method: 'recovery', recovery_codes_left: 9, user: admin('open') })
      if (path.startsWith('/admin/')) return failure(500, 'server_error')
      return undefined
    })
    const { router } = renderRoute('/admin/login')
    await signInWithPassword()

    const step = await screen.findByTestId('two-factor-challenge')
    await userEvent.click(within(step).getByRole('button', { name: 'Use a recovery code' }))
    await userEvent.type(within(step).getByLabelText('Recovery code'), 'abcde-12345')
    await userEvent.click(within(step).getByRole('button', { name: 'Verify and open the console' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/two-factor/verify')[0])).toEqual({ recovery_code: 'abcde-12345' })
  })

  it('sets two-factor up with a QR code and the key, then shows the recovery codes once before the console', async () => {
    const codes = Array.from({ length: 10 }, (_, index) => `code${index}-abcde`)
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/auth/admin/login') return ok({ user: admin('setup'), two_factor: 'setup' })
      if (method === 'POST' && path === '/admin/two-factor/setup')
        return ok({ secret: 'JBSWY3DPEHPK3PXPJBSW', otpauth_uri: 'otpauth://totp/LW:root%40example.test?secret=JBSWY3DPEHPK3PXPJBSW&issuer=LW', issuer: 'LW', account: 'root@example.test' })
      if (method === 'POST' && path === '/admin/two-factor/confirm') return ok({ recovery_codes: codes, user: admin('open') })
      if (path.startsWith('/admin/')) return failure(500, 'server_error')
      return undefined
    })
    const { router } = renderRoute('/admin/login')
    await signInWithPassword()

    const setup = await screen.findByTestId('two-factor-setup')
    expect(within(setup).getByTestId('two-factor-qr')).toHaveAttribute('aria-label', 'QR code for two-factor setup of root@example.test')
    expect(within(setup).getByTestId('two-factor-qr').querySelector('path')?.getAttribute('d')).toMatch(/^M\d+ \d+h1v1h-1z/)
    expect(within(setup).getByTestId('two-factor-key')).toHaveTextContent('JBSW Y3DP EHPK 3PXP JBSW')
    await userEvent.type(within(setup).getByLabelText('Authentication code'), '246810')
    await userEvent.click(within(setup).getByRole('button', { name: 'Turn on two-factor' }))

    const panel = await screen.findByTestId('recovery-codes')
    expect(within(panel).getAllByRole('listitem')).toHaveLength(10)
    expect(panel).toHaveTextContent('code0-abcde')
    // The console is open on the server, but the page stays until the codes are saved.
    expect(router.state.location.pathname).toBe('/admin/login')
    const go = within(panel).getByRole('button', { name: 'Continue to the console' })
    expect(go).toBeDisabled()
    await userEvent.click(within(panel).getByLabelText('I have saved these recovery codes'))
    await userEvent.click(go)
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/two-factor/confirm')[0])).toEqual({ code: '246810' })
  })

  it('sends an admin whose code step is open back to it instead of an error', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/auth/me' ? ok(admin('challenge')) : undefined))
    const { router } = renderLive('/admin/security/alerts')
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/login'))
    expect(router.state.location.search).toContain('reason=two_factor')
    expect(await screen.findByTestId('two-factor-challenge')).toBeInTheDocument()
    // The password notice is not shown during the code step.
    expect(screen.queryByText(/confirm your password/i)).toBeNull()
  })

  it('shows the code step when a console request answers two_factor_required', async () => {
    let me = 0
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/auth/me') {
        me += 1
        return ok(me === 1 ? admin('open') : admin('challenge'))
      }
      if (path === '/admin/security/alerts') return failure(403, 'two_factor_required', 'Enter the code.')
      return undefined
    })
    const { router } = renderLive('/admin/security/alerts')
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/login'))
    expect(await screen.findByTestId('two-factor-challenge')).toBeInTheDocument()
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

const securityViewer = () => admin('open', { level: 'admin', role: 'support_admin', role_name: 'Support Admin', permissions: ['dashboard.view', 'security.view'] })

describe('security alerts', () => {
  it('lists alerts with counts and filters them', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/security/alerts') return ok({ ...paged([alert(), alert({ uuid: 'al-2', rule: 'admin_two_factor_failures', severity: 'high', user: null })]), counts: { open: 2, open_high: 1, acknowledged: 4 } })
      return undefined
    })
    renderRoute('/admin/security/alerts', admin('open'))

    expect(await screen.findByRole('link', { name: 'Repeated failed sign-ins (one account)' })).toHaveAttribute('href', '/admin/security/alerts/al-1')
    expect(screen.getByRole('link', { name: 'Repeated wrong two-factor codes' })).toBeInTheDocument()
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
    renderRoute('/admin/security/alerts/al-1', admin('open'))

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

  it('shows the security nav group only with the permission, and two-factor to every admin', async () => {
    mockApi(() => ok({}))
    renderRoute('/admin/security/two-factor', admin('open', { level: 'admin', role: 'x', role_name: 'X', permissions: ['dashboard.view'] }))
    expect(await screen.findByTestId('my-two-factor')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'My two-factor' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'Security alerts' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Console sessions' })).toBeNull()
  })
})

const session = (overrides: Partial<AdminSessionItem> = {}): AdminSessionItem => ({
  uuid: '11111111-1111-4111-8111-111111111111',
  admin: { uuid: 'a-2', name: 'Ravi Kumar', email: 'r•••@example.test', is_owner: false, is_me: false, two_factor_enabled: true },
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
    renderRoute('/admin/security/sessions', admin('open'))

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

const adminAccount = (overrides: Partial<AdminAccount> = {}): AdminAccount => ({
  uuid: 'a-1',
  user: { uuid: 'u-1', name: 'Asha Rao', email: 'asha@example.test', status: 'active', is_advocate: false, last_login_at: null },
  level: 'admin',
  is_owner: false,
  is_me: false,
  role: { uuid: 'r-support', key: 'support_admin', name: 'Support Admin' },
  status: 'active',
  status_reason: null,
  status_changed_at: null,
  granted_by: 'Owner',
  granted_at: '2026-12-10T10:00:00+00:00',
  two_factor: { enabled: true, confirmed_at: '2026-12-11T10:00:00+00:00' },
  ...overrides,
})

describe('admin list two-factor', () => {
  const list = () =>
    ok({ ...paged([adminAccount(), adminAccount({ uuid: 'a-3', user: { ...adminAccount().user, name: 'New Admin' }, two_factor: { enabled: false, confirmed_at: null } })]), invitations: [] })

  it('shows each admin’s two-factor and lets the Owner Admin reset it with a reason', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/roles') return ok({ roles: [], modules: [], grantable: [] })
      if (method === 'GET' && path === '/admin/admins') return list()
      if (method === 'POST' && path === '/admin/admins/a-1/reset-two-factor') return { body: { success: true, data: null, message: 'Two-factor authentication was reset.' } }
      return undefined
    })
    renderRoute('/admin/admins', admin('open'))

    expect(await screen.findByText('New Admin')).toBeInTheDocument()
    expect(screen.getAllByText('On').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Not set up').length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Actions for New Admin' }))
    expect(screen.queryByRole('menuitem', { name: 'Reset two-factor' })).toBeNull()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Asha Rao' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Reset two-factor' }))
    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Lost phone')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reset two-factor' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/admins/a-1/reset-two-factor')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/admins/a-1/reset-two-factor')[0])).toEqual({ reason: 'Lost phone' })
  })

  it('offers no reset to admins who are not the Owner Admin', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/roles') return ok({ roles: [], modules: [], grantable: [] })
      if (method === 'GET' && path === '/admin/admins') return list()
      return undefined
    })
    renderRoute('/admin/admins', admin('open', { level: 'admin', role: 'super_admin', role_name: 'Super Admin', permissions: ['dashboard.view', 'admins.view', 'admins.suspend', 'roles.view'] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Asha Rao' }))
    expect(screen.getByRole('menuitem', { name: 'Suspend' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Reset two-factor' })).toBeNull()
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
      <AppProviders queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} initialUser={admin('open')}>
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
      <AppProviders queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })} initialUser={admin('open')}>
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
    expect(notificationHref({ type: 'security_alert' }, 'admin')).toBe('/admin/security/alerts')
    expect(notificationHref({ type: 'account_security' }, 'admin')).toBe('/admin/security/two-factor')
    expect(notificationHref({ type: 'account_security' }, 'advocate')).toBe('/advocate/settings#devices')
    expect(notificationHref({ type: 'security_alert', alert: 'al-1' }, 'advocate')).toBeNull()
  })
})
