import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AdminAccount, AdminAuditEntry, AdminRolesPayload } from '@/features/admin/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { ALL_ADMIN_PERMISSIONS, makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const summary = (permissions: string[], overrides = {}) => ({
  level: 'admin' as const,
  role: 'custom',
  role_name: 'Custom',
  permissions,
  session_active: true,
  reauth_fresh: true,
  ...overrides,
})

const dashboard = {
  range: { from: '2026-11-13', to: '2026-12-12', timezone: 'Asia/Kolkata' },
  generated_at: '2026-12-12T06:00:00+00:00',
  currency: 'INR',
  sections: {
    people: {
      advocate: { total: 12, active: 10, suspended: 2, deactivated: 0, new_in_range: 3, signed_in_in_range: 8, verified: 4 },
      registrations: { advocate: [{ date: '2026-12-11', count: 1 }, { date: '2026-12-12', count: 2 }] },
    },
    support: { open: 5, waiting_for_user: 1, created_in_range: 7 },
  },
}

const roles: AdminRolesPayload = {
  roles: [
    { uuid: 'r-super', key: 'super_admin', name: 'Super Admin', description: 'Everything', is_preset: true, permissions: ALL_ADMIN_PERMISSIONS, admins_count: 1 },
    { uuid: 'r-support', key: 'support_admin', name: 'Support Admin', description: 'Support', is_preset: true, permissions: ['dashboard.view', 'support.view', 'support.edit'], admins_count: 0 },
  ],
  modules: [
    { key: 'dashboard', actions: ['view'] },
    { key: 'support', actions: ['view', 'edit'] },
    { key: 'billing', actions: ['view', 'edit'] },
  ],
  grantable: ['dashboard.view', 'support.view', 'support.edit'],
}

const account = (overrides: Partial<AdminAccount> = {}): AdminAccount => ({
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
  ...overrides,
})

describe('Super Admin console (Phase 16)', () => {
  it('groups the sidebar and shows only the modules the role may open', async () => {
    mockApi(({ path }) => (path === '/admin/dashboard' ? ok(dashboard) : undefined))
    renderRoute('/admin', makeUser(['super_admin'], [], { admin: summary(['dashboard.view', 'support.view']) }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Platform dashboard' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('button', { name: 'Overview' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Support tickets' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Advocates' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Audit log' })).toBeNull()
    // Real figures from the server; the support figure links to its module.
    expect(await screen.findByText('Open support tickets')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  it('sends an advocate with admin access but no admin session to the admin sign-in', async () => {
    const { router } = renderRoute('/admin', makeUser(['advocate'], [], { admin: summary(['dashboard.view'], { session_active: false }) }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/login'))
    expect(await screen.findByText('Confirm your password to open the admin console.')).toBeInTheDocument()
  })

  it('refuses the console to an account without admin access', async () => {
    const { router } = renderRoute('/admin', makeUser(['super_admin'], [], { admin: null }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/403'))
  })

  it('asks for the password again when an action needs it, then repeats the request once', async () => {
    let reauthed = false
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/roles') return ok(roles)
      if (method === 'POST' && path === '/admin/session/reauth') {
        reauthed = true
        return ok({ reauth_fresh: true })
      }
      if (method === 'PATCH' && path === '/admin/roles/r-support') {
        return reauthed
          ? { status: 200, body: { success: true, data: roles.roles[1], message: 'Role saved.' } }
          : { status: 403, body: { success: false, code: 'reauth_required', message: 'Enter your password again to continue.' } }
      }
      return undefined
    })
    renderRoute('/admin/roles', makeUser(['super_admin'], [], { admin: summary(['dashboard.view', 'roles.view', 'roles.edit', 'support.view', 'support.edit']) }))

    const card = await screen.findByTestId('role-support_admin')
    await userEvent.click(within(card).getByRole('button', { name: 'Edit permissions' }))
    const form = await screen.findByTestId('role-form')
    // A permission the admin does not hold cannot be ticked.
    expect(within(form).getAllByRole('checkbox', { name: 'Edit' })[1]).toBeDisabled()
    await userEvent.click(within(form).getAllByRole('checkbox', { name: 'Edit' })[0])
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

    const dialog = await screen.findByTestId('admin-reauth')
    await userEvent.type(within(dialog).getByLabelText('Password'), 'not-a-real-secret')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/roles/r-support')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/roles/r-support')[1])).toEqual({ permissions: ['dashboard.view', 'support.view'] })
    expect(await screen.findByText('Role saved.')).toBeInTheDocument()
  })

  it('lists admins and suspends one with a reason; the Owner Admin has no actions', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/roles') return ok(roles)
      if (method === 'GET' && path === '/admin/admins')
        return ok({ ...paged([account({ uuid: 'owner', is_owner: true, level: 'owner', role: null, user: { ...account().user, name: 'Owner Person' } }), account()]), invitations: [] })
      if (method === 'POST' && path === '/admin/admins/a-1/status') return { status: 200, body: { success: true, data: account({ status: 'suspended' }), message: 'Admin access updated.' } }
      return undefined
    })
    renderRoute('/admin/admins', makeUser(['super_admin'], [], { admin: summary(['dashboard.view', 'admins.view', 'admins.suspend', 'roles.view']) }))

    expect(await screen.findByText('Owner Person')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Owner Person' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Asha Rao' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Suspend' }))
    const form = await screen.findByTestId('admin-action-form')
    const confirm = within(form).getByRole('button', { name: 'Confirm' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(form).getByLabelText('Reason'), 'Left the team')
    await userEvent.click(confirm)

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/admins/a-1/status')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/admins/a-1/status')[0])).toEqual({ status: 'suspended', reason: 'Left the team' })
  })

  it('shows audit entries with their changes as text', async () => {
    const entry: AdminAuditEntry = {
      uuid: 'e-1',
      admin: { uuid: 'u-1', name: 'Asha Rao', email: 'asha@example.test' },
      admin_level: 'admin',
      admin_role: 'support_admin',
      action: 'admins.role_changed',
      module: 'admins',
      target_type: 'platform_admin',
      target_uuid: 'a-2',
      changes: { before: { role: 'support_admin' }, after: { role: '<b>finance_admin</b>' } },
      reason: null,
      result: 'succeeded',
      request_id: 'req-1',
      ip_address: '127.0.0.1',
      created_at: '2026-12-12T06:00:00+00:00',
    }
    mockApi(({ path }) => (path === '/admin/audit' ? ok({ ...paged([entry]), modules: ['admins'] }) : undefined))
    renderRoute('/admin/audit', makeUser(['super_admin'], [], { admin: summary(['dashboard.view', 'audit.view']) }))

    await userEvent.click(await screen.findByRole('button', { name: 'Changed an admin role' }))
    const details = await screen.findByTestId('audit-entry')
    expect(within(details).getByText('Support Admin')).toBeInTheDocument()
    expect(within(details).getByText('<b>finance_admin</b>')).toBeInTheDocument()
    // No export without the export permission.
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull()
  })

  it('names service and route actions by module and action word', async () => {
    const base = { admin: { uuid: 'u-1', name: 'Asha Rao', email: 'asha@example.test' }, admin_level: 'admin' as const, admin_role: 'support_admin', target_type: null, target_uuid: null, changes: null, reason: null, result: 'succeeded' as const, request_id: null, ip_address: null, created_at: '2026-12-12T06:00:00+00:00' }
    const entries: AdminAuditEntry[] = [
      { ...base, uuid: 'e-1', action: 'support.note', module: 'support' },
      { ...base, uuid: 'e-2', action: 'moderation.appeal.upheld', module: 'moderation' },
      { ...base, uuid: 'e-3', action: 'api.v1.admin.ai.providers.update', module: 'ai' },
      { ...base, uuid: 'e-4', action: 'unknown.thing', module: 'support' },
    ]
    mockApi(({ path }) => (path === '/admin/audit' ? ok({ ...paged(entries), modules: ['support'] }) : undefined))
    renderRoute('/admin/audit', makeUser(['super_admin'], [], { admin: summary(['dashboard.view', 'audit.view']) }))
    expect(await screen.findByRole('button', { name: 'Support: Added an internal note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Moderation: Appeal refused (decision upheld)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'AI management: Changed' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'unknown.thing' })).toBeInTheDocument()
  })

  it('offers the console from the advocate menu only to advocates with admin access', async () => {
    renderRoute('/advocate', makeUser(['advocate'], ['portal.advocate.access'], { admin: summary(['dashboard.view']) }))
    await userEvent.click(await screen.findByRole('button', { name: 'Account menu' }))
    expect(screen.getByTestId('open-admin-console')).toHaveAttribute('href', '/admin')
  })

  it('keeps the console in English for a person who reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    mockApi(({ path }) => (path === '/admin/dashboard' ? ok(dashboard) : undefined))
    await i18n.changeLanguage('hi')
    renderRoute('/admin', makeUser(['super_admin'], [], { locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Platform dashboard' })).toBeInTheDocument()
    expect(screen.getAllByText(i18n.t('adminNav.groups.users', { lng: 'en' })).length).toBeGreaterThan(0)
    expect(screen.queryByLabelText('Language')).toBeNull()
    expect(document.documentElement.lang).toBe('en')
    // The person's own language is untouched.
    expect(i18n.resolvedLanguage).toBe('hi')
  })
})

describe('admin invitations for advocates (Phase 16)', () => {
  it('lets an advocate accept an invitation in their own settings', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/admin-invitations')
        return ok({ items: [{ uuid: 'inv-1', role: 'Support Admin', permissions: ['dashboard.view', 'support.view'], invited_by: 'Owner Person', message: 'Please help with tickets', expires_at: '2026-12-19T00:00:00+00:00' }] })
      if (method === 'POST' && path === '/account/admin-invitations/inv-1/accept') return { status: 200, body: { success: true, data: null, message: 'You now have access to the admin console on the website.' } }
      return undefined
    })
    renderRoute('/advocate/settings', makeUser(['advocate'], ['portal.advocate.access']))

    const invitation = await screen.findByTestId('admin-invitation')
    expect(within(invitation).getByText('Owner Person invited you as Support Admin')).toBeInTheDocument()
    await userEvent.click(within(invitation).getByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/admin-invitations/inv-1/accept')).toHaveLength(1))
    expect(await screen.findByText('You now have access to the admin console on the website.')).toBeInTheDocument()
  })
})
