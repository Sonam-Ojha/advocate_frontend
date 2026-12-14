import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminDeletionRequest, AdminVerificationDetail, AdvocateDetail, AdvocateRow, ClientRow } from '@/features/admin/people/types'
import { notificationHref } from '@/features/notifications/links'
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
const adminUser = (permissions: string[]) => makeUser(['super_admin'], [], { admin: summary(permissions) })

const account = {
  email: 'meera@example.test',
  phone: '+919800000001',
  status: 'active' as const,
  email_verified: true,
  phone_verified: true,
  preferred_locale: 'en',
  last_login_at: '2026-12-11T10:00:00+00:00',
  created_at: '2026-11-01T10:00:00+00:00',
}

const advocateRow = (overrides: Partial<AdvocateRow> = {}): AdvocateRow => ({
  uuid: 'adv-1',
  name: 'Meera Iyer',
  ...account,
  enrollment_number: 'MH/1234/2015',
  bar_council: 'Bar Council of Maharashtra and Goa',
  verification_status: 'pending',
  access_status: 'trial',
  cases: 12,
  clients: 5,
  has_admin_access: false,
  ...overrides,
})

const advocateDetail = (overrides: Partial<AdvocateDetail> = {}): AdvocateDetail => ({
  account: { uuid: 'adv-1', name: 'Meera Iyer', ...account },
  has_admin_access: false,
  sign_in_events: [{ uuid: 'ev-1', type: 'login_succeeded', method: 'password', channel: null, portal: 'advocate', reason: null, occurred_at: '2026-12-11T10:00:00+00:00' }],
  moderation: { open_reports: 1, open_reports_by_reason: { spam: 1 }, reports_total: 2, active_restrictions: 0, restrictions: [], restriction_kinds: ['community', 'messaging'] },
  notes: [{ uuid: 'n-1', body: '<b>Called the advocate</b>', author: { uuid: 'a-1', name: 'Asha Admin' }, created_at: '2026-12-10T10:00:00+00:00' }],
  audit: [{ uuid: 'au-1', action: 'advocates.viewed', module: 'advocates', target_type: 'user', admin: { uuid: 'a-1', name: 'Asha Admin' }, reason: null, changes: null, result: 'succeeded', created_at: '2026-12-11T10:00:00+00:00' }],
  deletion_request: null,
  profile: { enrollment_number: 'MH/1234/2015', bar_council: 'Bar Council of Maharashtra and Goa', verification_status: 'pending' },
  verification: { method: 'manual', status: 'pending', requests: [] },
  subscription: { access: null, subscription: null },
  counts: { cases: 12, cases_active: 8, cases_closed: 3, cases_archived: 1, clients: 5, clients_with_portal: 2, documents: 40, chambers: 1, statistics_refreshed_at: null },
  ...overrides,
})

const verificationRequest: AdminVerificationDetail = {
  uuid: 'ver-1',
  method: 'manual',
  status: 'submitted',
  bar_council: 'Bar Council of Delhi',
  enrollment_number: 'D/1234/2018',
  enrollment_date: '2018-07-01',
  name_on_roll: 'Meera Iyer',
  note: null,
  info_request: null,
  info_requested_at: null,
  decision_reason: null,
  decided_at: null,
  cancelled_at: null,
  reverification: null,
  submitted_at: '2026-12-10T10:00:00+00:00',
  documents: [{ uuid: 'doc-1', kind: 'enrollment_certificate', original_name: 'certificate.pdf', mime_type: 'application/pdf', size_bytes: 2048, uploaded_at: '2026-12-10T10:00:00+00:00' }],
  advocate: { uuid: 'adv-1', name: 'Meera Iyer', ...account, verification_status: 'pending', profile_enrollment_number: 'D/1234/2018', profile_bar_council: 'Bar Council of Delhi' },
  decided_by: null,
  history: [],
}

describe('Super Admin people console (Phase 16, group A)', () => {
  it('lists advocates and sends the chosen filters to the server', async () => {
    const fetchMock = mockApi(({ method, path }) => (method === 'GET' && path === '/admin/advocates' ? ok(paged([advocateRow()])) : undefined))
    renderRoute('/admin/advocates', adminUser(['advocates.view', 'advocates.export']))

    expect(await screen.findByRole('link', { name: 'Meera Iyer' })).toHaveAttribute('href', '/admin/advocates/adv-1')
    expect(screen.getByText('MH/1234/2015')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Verification'), 'pending')
    await userEvent.selectOptions(screen.getByLabelText('Access'), 'grace')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'MH/1234')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/admin/advocates').at(-1)!
      expect(last.url.searchParams.get('verification')).toBe('pending')
      expect(last.url.searchParams.get('access')).toBe('grace')
      expect(last.url.searchParams.get('search')).toBe('MH/1234')
    })
  })

  it('suspends selected advocates in bulk with a reason and reports the skipped ones', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/advocates') return ok(paged([advocateRow(), advocateRow({ uuid: 'adv-2', name: 'Ravi Kumar', has_admin_access: true })]))
      if (method === 'POST' && path === '/admin/advocates/bulk')
        return {
          status: 200,
          body: {
            success: true,
            message: '1 of 2 accounts updated.',
            data: { results: [{ uuid: 'adv-1', result: 'done', code: null }, { uuid: 'adv-2', result: 'skipped', code: 'target_is_admin' }], done: 1, skipped: 1 },
          },
        }
      return undefined
    })
    renderRoute('/admin/advocates', adminUser(['advocates.view', 'advocates.suspend']))

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Select every account on this page' }))
    const bar = screen.getByTestId('bulk-bar')
    expect(within(bar).getByText('Selected: 2')).toBeInTheDocument()
    await userEvent.click(within(bar).getByRole('button', { name: 'Suspend' }))
    const form = await screen.findByTestId('bulk-form')
    expect(within(form).getByRole('button', { name: 'Confirm' })).toBeDisabled()
    await userEvent.type(within(form).getByLabelText(/Reason/), 'Fake registrations')
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/advocates/bulk')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/advocates/bulk')[0])).toEqual({ action: 'suspend', users: ['adv-1', 'adv-2'], reason: 'Fake registrations' })
    const result = await screen.findByTestId('bulk-result')
    expect(within(result).getByText('1 of 2 accounts updated.')).toBeInTheDocument()
    expect(within(result).getByText('Ravi Kumar: not changed (has admin access)')).toBeInTheDocument()
  })

  it('shows an advocate and suspends them with a reason; notes are plain text', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/advocates/adv-1') return ok(advocateDetail())
      if (method === 'POST' && path === '/admin/advocates/adv-1/suspend') return { status: 200, body: { success: true, data: advocateDetail().account, message: 'Account suspended. It has been signed out everywhere.' } }
      return undefined
    })
    renderRoute('/admin/advocates/adv-1', adminUser(['advocates.view', 'advocates.edit', 'advocates.suspend']))

    expect(await screen.findByRole('heading', { level: 1, name: 'Meera Iyer' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All advocates' })).toHaveAttribute('href', '/admin/advocates')
    expect(within(screen.getByTestId('people-counts')).getByText('40')).toBeInTheDocument()
    expect(within(screen.getByTestId('sign-in-events')).getByText('Signed in')).toBeInTheDocument()
    expect(within(screen.getByTestId('admin-notes')).getByText('<b>Called the advocate</b>')).toBeInTheDocument()
    expect(screen.getByText('Spam: 1')).toBeInTheDocument()
    expect(screen.getByTestId('note-form')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Meera Iyer' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Suspend' }))
    const form = await screen.findByTestId('people-action-form')
    await userEvent.type(within(form).getByLabelText(/Reason/), 'Impersonating another advocate')
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/advocates/adv-1/suspend')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/advocates/adv-1/suspend')[0])).toEqual({ reason: 'Impersonating another advocate' })
    expect(await screen.findByText('Account suspended. It has been signed out everywhere.')).toBeInTheDocument()
  })

  it('hides actions, selection, export and notes from an admin who may only view', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/advocates') return ok(paged([advocateRow()]))
      if (method === 'GET' && path === '/admin/advocates/adv-1') return ok(advocateDetail())
      return undefined
    })
    const { router } = renderRoute('/admin/advocates', adminUser(['advocates.view']))

    expect(await screen.findByRole('link', { name: 'Meera Iyer' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull()

    await router.navigate('/admin/advocates/adv-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Meera Iyer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Meera Iyer' })).toBeNull()
    expect(screen.queryByTestId('note-form')).toBeNull()
  })

  it('does not offer account actions for an advocate with admin access', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/advocates/adv-1' ? ok(advocateDetail({ has_admin_access: true })) : undefined))
    renderRoute('/admin/advocates/adv-1', adminUser(['advocates.view', 'advocates.suspend']))
    expect(await screen.findByText('This account has admin access. Suspend or change it in the admins section.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Meera Iyer' })).toBeNull()
  })

  it('lists clients with the reports filter', async () => {
    const client: ClientRow = { uuid: 'cl-1', name: 'Sunil Das', ...account, linked_advocates: 2, open_reports: 3 }
    const fetchMock = mockApi(({ method, path }) => (method === 'GET' && path === '/admin/clients' ? ok(paged([client])) : undefined))
    renderRoute('/admin/clients', adminUser(['clients.view']))

    expect(await screen.findByRole('link', { name: 'Sunil Das' })).toHaveAttribute('href', '/admin/clients/cl-1')
    await userEvent.selectOptions(screen.getByLabelText('Reports'), '1')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/clients').at(-1)!.url.searchParams.get('reported')).toBe('1'))
  })

  it('approves a verification request with a corrected enrollment number and says the review is manual', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/verification/ver-1') return ok(verificationRequest)
      if (method === 'POST' && path === '/admin/verification/ver-1/approve') return { status: 200, body: { success: true, data: { ...verificationRequest, status: 'approved' }, message: 'Verification approved.' } }
      return undefined
    })
    renderRoute('/admin/verification/ver-1', adminUser(['verification.view', 'verification.approve']))

    expect(await screen.findByRole('heading', { level: 1, name: 'Meera Iyer' })).toBeInTheDocument()
    expect(screen.getByText(/There is no automatic Bar Council check/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    const form = await screen.findByTestId('people-action-form')
    await userEvent.type(within(form).getByLabelText(/Corrected enrollment number/), 'D/1234/2018-A')
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/verification/ver-1/approve')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/verification/ver-1/approve')[0])).toEqual({ enrollment_number: 'D/1234/2018-A' })
    expect(await screen.findByText('Verification approved.')).toBeInTheDocument()
  })

  it('rejects a verification request only with a reason', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/verification/ver-1') return ok(verificationRequest)
      if (method === 'POST' && path === '/admin/verification/ver-1/reject') return { status: 200, body: { success: true, data: verificationRequest, message: 'Verification rejected.' } }
      return undefined
    })
    renderRoute('/admin/verification/ver-1', adminUser(['verification.view', 'verification.approve']))

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const form = await screen.findByTestId('people-action-form')
    expect(within(form).getByRole('button', { name: 'Confirm' })).toBeDisabled()
    await userEvent.type(within(form).getByLabelText(/Reason/), 'The certificate is not readable.')
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/verification/ver-1/reject')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/verification/ver-1/reject')[0])).toEqual({ reason: 'The certificate is not readable.' })
  })

  it('opens a verification document through the API as an object URL and revokes it on close', async () => {
    const api = mockApi(({ method, path }) => (method === 'GET' && path === '/admin/verification/ver-1' ? ok(verificationRequest) : undefined))
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).endsWith('/admin/verification/ver-1/documents/doc-1')
        ? Promise.resolve(new Response('%PDF-1.4', { status: 200, headers: { 'Content-Type': 'application/pdf' } }))
        : api(input, init),
    )
    vi.stubGlobal('fetch', fetchMock)
    const createObjectURL = vi.fn(() => 'blob:certificate')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
    // Without the approve permission there are no decision buttons.
    renderRoute('/admin/verification/ver-1', adminUser(['verification.view']))

    await userEvent.click(await screen.findByRole('button', { name: 'Open certificate.pdf' }))
    const viewer = await screen.findByTestId('protected-file')
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
    expect(within(viewer).getByTitle('certificate.pdf')).toHaveAttribute('src', 'blob:certificate')
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/admin/verification/ver-1/documents/doc-1'))).toBe(true)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:certificate'))
  })

  it('approves a deletion request and says no data is erased', async () => {
    const request: AdminDeletionRequest = {
      uuid: 'del-1',
      status: 'pending',
      reason: 'Moving abroad',
      response: null,
      requested_at: '2026-12-10T10:00:00+00:00',
      decided_at: null,
      cancelled_at: null,
      erases_data: false,
      role: 'advocate',
      account: { uuid: 'adv-1', name: 'Meera Iyer', ...account },
      decided_by: null,
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/advocates/deletion-requests') return ok({ ...paged([request]), counts: { pending: 1 } })
      if (method === 'POST' && path === '/admin/advocates/deletion-requests/del-1/approve')
        return { status: 200, body: { success: true, data: { ...request, status: 'approved' }, message: 'Request approved. The account is deactivated; no data was erased.' } }
      return undefined
    })
    renderRoute('/admin/deletion-requests', adminUser(['advocates.view', 'advocates.edit']))

    expect(await screen.findByText(/No data is erased: cases/)).toBeInTheDocument()
    // Only the advocates list: this admin may not open client accounts.
    expect(screen.queryByRole('tab')).toBeNull()
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/admin/clients/'))).toBe(false)
    await userEvent.click(await screen.findByRole('button', { name: 'Approve the deletion request of Meera Iyer' }))
    const form = await screen.findByTestId('people-action-form')
    expect(within(form).getByText('The account will be deactivated and signed out everywhere. No data is erased.')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/advocates/deletion-requests/del-1/approve')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/advocates/deletion-requests/del-1/approve')[0])).toEqual({})
    expect(await screen.findByText('Request approved. The account is deactivated; no data was erased.')).toBeInTheDocument()
  })

  it('maps the verification and deletion request notification links to the settings pages', () => {
    expect(notificationHref({ type: 'verification', request: 'ver-1' }, 'advocate')).toBe('/advocate/settings')
    expect(notificationHref({ type: 'deletion_request', request: 'del-1' }, 'advocate')).toBe('/advocate/settings')
  })

  it('keeps the advocate list in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/advocates' ? ok(paged([advocateRow()])) : undefined))
    await i18n.changeLanguage('hi')
    renderRoute('/admin/advocates', makeUser(['super_admin'], [], { locale: 'hi', admin: summary(['advocates.view']) }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Advocates' })).toBeInTheDocument()
    expect(within(await screen.findByRole('table')).getByText(i18n.t('peopleAccount.verificationStates.pending', { lng: 'en' }))).toBeInTheDocument()
  })
})
