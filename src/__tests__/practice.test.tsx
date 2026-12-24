import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CaseActivity, CaseNote, Client, Invitation, LegalCase, Paginated } from '@/features/practice/types'
import { makeUser, renderRoute } from '@/test/utils'

type Handler = (request: { method: string; path: string; search: URLSearchParams; body: unknown }) => { status?: number; body: unknown } | undefined

/**
 * Stubs fetch by API path (query string parsed separately), so list requests
 * with filters can be matched and inspected. Unmatched requests reject.
 */
function mockApi(handler: Handler) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname.endsWith('/sanctum/csrf-cookie')) return Promise.resolve(new Response(null, { status: 204 }))
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.pathname.replace(/^.*\/api\/v1/, '')
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const result = handler({ method, path, search: url.searchParams, body })
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`))
    return Promise.resolve(Response.json(result.body, { status: result.status ?? 200 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const ok = <T,>(data: T) => ({ body: { success: true, data } })
const page = <T,>(items: T[], total = items.length, current = 1): Paginated<T> => ({
  items,
  pagination: { page: current, per_page: 15, total, last_page: Math.max(1, Math.ceil(total / 15)) },
})
const calls = (fetchMock: ReturnType<typeof mockApi>, method: string, path: string) =>
  fetchMock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input), 'http://localhost'), init }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path))

const advocate = (overrides = {}) => makeUser(['advocate'], ['portal.advocate.access'], { name: 'Asha Verma', ...overrides })
const clientUser = (overrides = {}) => makeUser(['client'], ['portal.client.access'], { name: 'Ravi Kumar', ...overrides })

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    uuid: 'client-1',
    type: 'individual',
    name: 'Ravi Kumar',
    phone: '+919000000002',
    alternate_phone: null,
    email: null,
    address: null,
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    pincode: null,
    preferred_locale: 'en',
    internal_notes: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    portal: { status: 'none', invitation: null },
    cases_count: 1,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: 'UPLK010012342026',
    filing_year: 2026,
    category: 'criminal',
    case_type: 'Crl.A.',
    court_name: 'District Court',
    court_location: 'Lucknow',
    judge_name: 'Hon. R. Singh',
    petitioner: 'Ravi Kumar',
    respondent: 'State of Uttar Pradesh',
    opposing_advocate: 'Public Prosecutor',
    client_side: 'petitioner',
    status: 'active',
    priority: 'high',
    filed_on: '2026-01-10',
    next_hearing_date: null,
    description: 'Appeal against conviction.',
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    clients: [{ uuid: 'client-1', name: 'Ravi Kumar', phone: '+919000000002', archived: false }],
    acts: [{ act: 'Bharatiya Nyaya Sanhita, 2023', sections: '318, 316(2)' }],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

const note = (overrides: Partial<CaseNote> = {}): CaseNote => ({
  uuid: 'note-1',
  body: 'Collect the trial court record.',
  visibility: 'private',
  author: { name: 'Asha Verma' },
  can_edit: true,
  created_at: '2026-12-02T10:00:00+00:00',
  updated_at: '2026-12-02T10:00:00+00:00',
  ...overrides,
})

const activity = (overrides: Partial<CaseActivity> = {}): CaseActivity => ({
  uuid: 'act-1',
  type: 'status_changed',
  client_visible: true,
  title: null,
  description: null,
  properties: { from: 'pending', to: 'active' },
  actor: { name: 'Asha Verma' },
  occurred_at: '2026-12-03T10:00:00+00:00',
  ...overrides,
})

describe('advocate: clients', () => {
  it('lists clients with portal status and pagination, and searches through the API', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/clients') {
        return search.get('q') === 'meera'
          ? ok(page([makeClient({ uuid: 'client-2', name: 'Meera Joshi', portal: { status: 'linked', invitation: null } })]))
          : ok(page([makeClient()], 31))
      }
    })
    renderRoute('/advocate/clients', advocate())

    const list = await screen.findByRole('list', { name: 'Clients' })
    expect(within(list).getByRole('link', { name: /Ravi Kumar/ })).toHaveAttribute('href', '/advocate/clients/client-1')
    expect(within(list).getByText('Not invited')).toBeInTheDocument()
    const pager = screen.getByRole('navigation', { name: 'Pages' })
    expect(within(pager).getByText('Showing 1–15 of 31')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search clients' }), 'meera')
    expect(await within(list).findByText('Meera Joshi')).toBeInTheDocument()
    expect(within(list).getByText('Portal active')).toBeInTheDocument()
    const last = calls(fetchMock, 'GET', '/clients').at(-1)!
    expect(last.url.searchParams.get('q')).toBe('meera')
    expect(last.url.searchParams.get('state')).toBe('active')
  })

  it('shows an honest empty state when the practice has no clients', async () => {
    mockApi(({ path }) => (path === '/clients' ? ok(page([])) : undefined))
    renderRoute('/advocate/clients', advocate())
    expect(await screen.findByRole('heading', { name: 'No clients yet' })).toBeInTheDocument()
  })

  it('creates a client and opens the new client', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/clients') return { status: 201, body: { success: true, data: { client: makeClient({ uuid: 'client-9', name: 'Meera Joshi' }), cases: [], invitations: [] } } }
      if (method === 'GET' && path === '/clients/client-9') return ok({ client: makeClient({ uuid: 'client-9', name: 'Meera Joshi', cases_count: 0 }), cases: [], invitations: [] })
    })
    const { router } = renderRoute('/advocate/clients/new', advocate())

    await userEvent.type(await screen.findByLabelText(/Full name/), 'Meera Joshi')
    await userEvent.type(screen.getByLabelText('Mobile number'), '9000000003')
    await userEvent.click(screen.getByRole('button', { name: 'Add client' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/clients/client-9'))
    const body = JSON.parse(String(calls(fetchMock, 'POST', '/clients')[0].init?.body))
    expect(body).toMatchObject({ name: 'Meera Joshi', phone: '9000000003', type: 'individual' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Meera Joshi' })).toBeInTheDocument()
  })

  it('shows API validation errors next to the field', async () => {
    mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/clients') {
        return { status: 422, body: { success: false, message: 'The given data was invalid.', code: 'validation_failed', errors: { phone: ['Enter a valid mobile number.'] } } }
      }
    })
    renderRoute('/advocate/clients/new', advocate())
    await userEvent.type(await screen.findByLabelText(/Full name/), 'Meera Joshi')
    await userEvent.type(screen.getByLabelText('Mobile number'), '12')
    await userEvent.click(screen.getByRole('button', { name: 'Add client' }))
    expect(await screen.findByText('Enter a valid mobile number.')).toBeInTheDocument()
  })

  it('shows the client profile, case history, and creates a portal invitation link once', async () => {
    const invitation: Invitation = {
      uuid: 'inv-1',
      status: 'pending',
      phone: '+919000000002',
      email: null,
      email_status: 'not_sent',
      sms_status: 'pending_provider',
      sent_at: '2026-12-08T10:00:00+00:00',
      expires_at: '2026-12-15T10:00:00+00:00',
      accepted_at: null,
      revoked_at: null,
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient(), cases: [makeCase()], invitations: [] })
      if (method === 'POST' && path === '/clients/client-1/invitation') return { status: 201, body: { success: true, data: { invitation, link: 'http://localhost:5173/invite/abc123' } } }
    })
    renderRoute('/advocate/clients/client-1', advocate())

    expect(await screen.findByRole('heading', { level: 1, name: 'Ravi Kumar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/cases/case-1')

    const panel = screen.getByTestId('invitation-panel')
    await userEvent.click(within(panel).getByRole('button', { name: 'Create invitation link' }))
    expect(await within(panel).findByDisplayValue('http://localhost:5173/invite/abc123')).toBeInTheDocument()
    // With a mobile number no link is needed: the client signs in with it.
    expect(within(panel).getByText(/taps Sign in and enters \+919000000002/)).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/clients/client-1/invitation')).toHaveLength(1)
  })

  it('invites on WhatsApp with a ready message in the client\'s language', async () => {
    const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    const invitation: Invitation = {
      uuid: 'inv-1',
      status: 'pending',
      phone: '+919000000002',
      email: null,
      email_status: 'not_sent',
      sms_status: 'pending_provider',
      sent_at: '2026-12-08T10:00:00+00:00',
      expires_at: '2026-12-15T10:00:00+00:00',
      accepted_at: null,
      revoked_at: null,
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient({ preferred_locale: 'hi' }), cases: [], invitations: [] })
      if (method === 'POST' && path === '/clients/client-1/invitation') return { status: 201, body: { success: true, data: { invitation, link: 'http://localhost:5173/invite/abc123' } } }
    })
    renderRoute('/advocate/clients/client-1', advocate())

    const panel = await screen.findByTestId('invitation-panel')
    expect(within(panel).getByText(/taps Sign in and enters \+919000000002/)).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Invite on WhatsApp' }))
    await waitFor(() => expect(tab.location.href).not.toBe(''))
    expect(open).toHaveBeenCalledWith('about:blank', '_blank')
    expect(tab.opener).toBeNull()
    const url = new URL(tab.location.href)
    expect(`${url.origin}${url.pathname}`).toBe('https://wa.me/919000000002')
    const message = url.searchParams.get('text') ?? ''
    expect(message).toContain('साइन इन')
    expect(message).toContain('+919000000002')
    expect(message).toContain('http://localhost:5173/invite/abc123')
    expect(calls(fetchMock, 'POST', '/clients/client-1/invitation')).toHaveLength(1)
    open.mockRestore()
  })

  it('archives a client after confirmation', async () => {
    let archived = false
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient({ archived, archived_at: archived ? '2026-12-08T10:00:00+00:00' : null }), cases: [], invitations: [] })
      if (method === 'POST' && path === '/clients/client-1/archive') {
        archived = true
        return ok({ client: makeClient({ archived: true }), cases: [], invitations: [] })
      }
    })
    renderRoute('/advocate/clients/client-1', advocate())

    await userEvent.click(await screen.findByRole('button', { name: 'Archive' }))
    expect(calls(fetchMock, 'POST', '/clients/client-1/archive')).toHaveLength(0)
    await userEvent.click(screen.getAllByRole('button', { name: 'Archive' }).at(-1)!)
    expect(await screen.findByText(/This client is archived/)).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/clients/client-1/archive')).toHaveLength(1)
  })
})

describe('advocate: cases', () => {
  it('lists cases with status, priority, clients and filters sent to the API', async () => {
    const fetchMock = mockApi(({ method, path }) => (method === 'GET' && path === '/cases' ? ok(page([makeCase()])) : undefined))
    renderRoute('/advocate/cases', advocate())

    const row = await screen.findByRole('link', { name: /Sharma v. State of UP/ })
    expect(row).toHaveAttribute('href', '/advocate/cases/case-1')
    expect(within(row).getByTestId('case-status')).toHaveTextContent('Active')
    expect(within(row).getByText('High')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'pending')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/cases').at(-1)!.url.searchParams.get('status')).toBe('pending'))
  })

  it('keeps the filters behind a Filters button, closed at first (as on the Super Admin pages)', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/cases' ? ok(page([makeCase()])) : undefined))
    renderRoute('/advocate/cases', advocate())
    await screen.findByRole('link', { name: /Sharma v. State of UP/ })

    const toggle = screen.getByRole('button', { name: 'Filters' })
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panel).toHaveAttribute('inert')
    expect(within(panel).getByLabelText('Status')).toBeInTheDocument()

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panel).not.toHaveAttribute('inert')
  })

  it('creates a case with several clients and Acts', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients') {
        return ok(page([makeClient(), makeClient({ uuid: 'client-2', name: 'Meera Joshi', phone: '+919000000003' })]))
      }
      if (method === 'POST' && path === '/cases') return { status: 201, body: { success: true, data: { case: makeCase({ uuid: 'case-9' }), counts: { notes: 0, timeline: 1 } } } }
      if (method === 'GET' && path === '/cases/case-9') return ok({ case: makeCase({ uuid: 'case-9' }), counts: { notes: 0, timeline: 1 } })
    })
    const { router } = renderRoute('/advocate/cases/new', advocate())

    await userEvent.type(await screen.findByLabelText(/Case title/), 'Sharma v. State of UP')
    await userEvent.type(screen.getByLabelText('CNR number'), 'uplk010012342026')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'criminal')
    await userEvent.type(screen.getByLabelText('Next hearing date'), '2026-12-20')

    const results = screen.getByRole('list', { name: 'Matching clients' })
    await userEvent.click(await within(results).findByRole('button', { name: /Ravi Kumar/ }))
    await userEvent.click(within(results).getByRole('button', { name: /Meera Joshi/ }))
    expect(within(screen.getByRole('list', { name: 'Selected clients' })).getAllByRole('listitem')).toHaveLength(2)

    await userEvent.click(screen.getByRole('button', { name: 'Add Act' }))
    await userEvent.type(screen.getByLabelText('Act'), 'Bharatiya Nyaya Sanhita, 2023')
    await userEvent.type(screen.getByLabelText('Sections'), '318')

    await userEvent.click(screen.getByRole('button', { name: 'Create case' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/cases/case-9'))

    const body = JSON.parse(String(calls(fetchMock, 'POST', '/cases')[0].init?.body))
    expect(body).toMatchObject({
      title: 'Sharma v. State of UP',
      cnr_number: 'uplk010012342026',
      category: 'criminal',
      status: 'active',
      priority: 'normal',
      next_hearing_date: '2026-12-20',
      client_ids: ['client-1', 'client-2'],
      acts: [{ act: 'Bharatiya Nyaya Sanhita, 2023', sections: '318' }],
    })
  })

  it('shows the API error when no client is selected', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients') return ok(page([]))
      if (method === 'POST' && path === '/cases') {
        return { status: 422, body: { success: false, message: 'The given data was invalid.', code: 'validation_failed', errors: { client_ids: ['Select at least one client.'] } } }
      }
    })
    renderRoute('/advocate/cases/new', advocate())
    await userEvent.type(await screen.findByLabelText(/Case title/), 'A new matter')
    await userEvent.click(screen.getByRole('button', { name: 'Create case' }))
    expect(await screen.findByText('Select at least one client.')).toBeInTheDocument()
  })

  it('shows case details, then adds a client-visible note and reads the timeline', async () => {
    let notes: CaseNote[] = [note()]
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: notes.length, timeline: 2 } })
      if (method === 'GET' && path === '/cases/case-1/notes') return ok(page(notes))
      if (method === 'POST' && path === '/cases/case-1/notes') {
        const created = note({ uuid: 'note-2', ...(body as Partial<CaseNote>) })
        notes = [created, ...notes]
        return { status: 201, body: { success: true, data: created } }
      }
      if (method === 'GET' && path === '/cases/case-1/timeline') {
        return ok(page([activity(), activity({ uuid: 'act-2', type: 'event', title: 'Written statement filed', client_visible: false, properties: {} })]))
      }
    })
    renderRoute('/advocate/cases/case-1', advocate())

    expect(await screen.findByRole('heading', { level: 1, name: 'Sharma v. State of UP' })).toBeInTheDocument()
    expect(screen.getAllByText('UPLK010012342026', { exact: false }).length).toBeGreaterThan(0)
    expect(within(screen.getByTestId('case-acts')).getByText('Sections 318, 316(2)')).toBeInTheDocument()
    expect(within(screen.getByTestId('case-clients')).getByRole('link', { name: 'Ravi Kumar' })).toHaveAttribute('href', '/advocate/clients/client-1')
    expect(screen.getByTestId('next-hearing')).toHaveTextContent('No hearing date')

    await userEvent.click(screen.getByRole('tab', { name: /Notes/ }))
    expect(await screen.findByText('Collect the trial court record.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Note'), 'Hearing moved; please bring ID.')
    await userEvent.click(screen.getByRole('radio', { name: 'Visible to client' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save note' }))
    expect(await screen.findByText('Hearing moved; please bring ID.')).toBeInTheDocument()
    expect(JSON.parse(String(calls(fetchMock, 'POST', '/cases/case-1/notes')[0].init?.body))).toEqual({
      body: 'Hearing moved; please bring ID.',
      visibility: 'client',
    })

    await userEvent.click(screen.getByRole('tab', { name: /Timeline/ }))
    const timeline = await screen.findByRole('list', { name: 'Timeline and activity' })
    expect(within(timeline).getByText('Status changed from Pending to Active')).toBeInTheDocument()
    expect(within(timeline).getByText('Written statement filed')).toBeInTheDocument()
    expect(within(timeline).getByText('Advocates only')).toBeInTheDocument()
  })

  it('renders the cases list in Hindi', async () => {
    mockApi(({ path }) => (path === '/cases' ? ok(page([makeCase()])) : undefined))
    renderRoute('/advocate/cases', advocate({ locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'केस' })).toBeInTheDocument()
    expect(within(await screen.findByRole('link', { name: /Sharma v. State of UP/ })).getByTestId('case-status')).toHaveTextContent('सक्रिय')
  })
})

// KNOWN_ISSUES #190: clients have no portal on the website (their case screens are tested in the app).
describe('clients on the website', () => {
  it('is not reachable for clients on advocate pages', async () => {
    const { router } = renderRoute('/advocate/clients', clientUser())
    await waitFor(() => expect(router.state.location.pathname).toBe('/403'))
  })
})

describe('client invitation', () => {
  const preview = {
    status: 'pending',
    client_name: 'Ravi Kumar',
    advocate_name: 'Asha Verma',
    practice_name: 'Verma Chambers',
    phone_hint: '+91 ******0002',
    email_hint: null,
    expires_at: '2026-12-15T10:00:00+00:00',
  }

  it('shows who invited the client and how to accept in the mobile app, with no web sign-in or accept', async () => {
    const fetchMock = mockApi(({ path }) => (path === '/invitations/tok123' ? ok(preview) : undefined))
    renderRoute('/invite/tok123')

    expect(await screen.findByRole('heading', { level: 1, name: 'Invitation from your advocate' })).toBeInTheDocument()
    expect(screen.getByText(/Asha Verma \(Verma Chambers\) invited you to follow your cases in the mobile app/)).toBeInTheDocument()
    expect(screen.getByText('+91 ******0002')).toBeInTheDocument()
    const steps = screen.getByTestId('invitation-app-steps')
    expect(within(steps).getByRole('heading', { name: 'Accept in the mobile app' })).toBeInTheDocument()
    // Sent to a mobile number: the client just signs in with it, no link to paste.
    expect(steps).toHaveTextContent('tap Sign in and enter the mobile number above')
    expect(steps).not.toHaveTextContent('paste this link')
    const card = screen.getByTestId('invitation-page')
    expect(within(card).queryByRole('link', { name: /Sign in/ })).toBeNull()
    expect(within(card).queryByRole('button', { name: /Accept/ })).toBeNull()
    expect(calls(fetchMock, 'POST', '/invitations/tok123/accept')).toHaveLength(0)
  })

  it('still explains the link for an invitation sent only by email', async () => {
    mockApi(({ path }) => (path === '/invitations/tok123' ? ok({ ...preview, phone_hint: null, email_hint: 'r•••@example.test' }) : undefined))
    renderRoute('/invite/tok123')

    const steps = await screen.findByTestId('invitation-app-steps')
    expect(steps).toHaveTextContent('open More → "Accept an invitation" and paste this link')
    expect(steps).toHaveTextContent('Register as a client in the app')
    expect(screen.getByText('Use the account with this mobile number or email address.')).toBeInTheDocument()
  })

  it('shows store links only when the console set https ones', async () => {
    mockApi(({ path }) => {
      if (path === '/invitations/tok123') return ok(preview)
      if (path === '/config') {
        return ok({
          branding: { app_name: 'LegalWorkspace', company_name: 'RisoDev' },
          app: {
            maintenance: { enabled: false, message: { en: null, hi: null }, ends_at: null },
            versions: {
              android: { minimum: null, latest: null, store_url: 'https://play.example.test/app' },
              ios: { minimum: null, latest: null, store_url: 'http://insecure.example.test/app' },
              message: { en: null, hi: null },
            },
            registration: { advocates: true, clients: true },
            support: { email: null, phone: null, whatsapp: null, hours: { en: null, hi: null } },
          },
        })
      }
      return undefined
    })
    renderRoute('/invite/tok123')
    const stores = await screen.findByRole('list', { name: 'Get the app' })
    expect(within(stores).getByRole('link', { name: 'Get it on Google Play' })).toHaveAttribute('href', 'https://play.example.test/app')
    expect(within(stores).queryByRole('link', { name: 'Download on the App Store' })).toBeNull()
  })

  it('names the advocate once when the practice carries their name', async () => {
    mockApi(({ path }) => (path === '/invitations/tok123' ? ok({ ...preview, practice_name: 'Asha Verma' }) : undefined))
    renderRoute('/invite/tok123')

    expect(await screen.findByText('Asha Verma invited you to follow your cases in the mobile app.')).toBeInTheDocument()
  })

  it('sends the old in-portal invitation link home (no client pages on the website)', async () => {
    const { router } = renderRoute('/client/invitations/tok123', clientUser())
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })

  it('explains a revoked link', async () => {
    mockApi(({ path }) => {
      if (path === '/invitations/old') return ok({ ...preview, status: 'revoked' })
    })
    renderRoute('/invite/old')
    expect(await screen.findByRole('alert')).toHaveTextContent('This invitation link is no longer active.')
    expect(screen.queryByTestId('invitation-app-steps')).toBeNull()
  })

  it('shows an unknown link as not found', async () => {
    mockApi(({ path }) => (path === '/invitations/nope' ? { status: 404, body: { success: false, message: 'Not found', code: 'not_found' } } : undefined))
    renderRoute('/invite/nope')
    expect(await screen.findByRole('heading', { name: 'Invitation not found' })).toBeInTheDocument()
  })
})
