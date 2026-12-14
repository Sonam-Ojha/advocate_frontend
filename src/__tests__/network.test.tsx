import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AdvocateCard, AdvocateDetail, NetworkOverview, ReferralDetail } from '@/features/network/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const ALL = ['practice.view_all', 'cases.manage', 'documents.share', 'finances.view', 'finances.manage']
const practices = { items: [{ uuid: 'p-own', name: 'Asha Verma', type: 'individual_practice', role: 'owner', permissions: ALL, is_default: true, members: 1 }], default: 'p-own' }

function card(overrides: Partial<AdvocateCard> = {}): AdvocateCard {
  return {
    uuid: 'adv-2',
    name: 'Meera Nair',
    headline: 'Civil and property matters',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    practice_areas: ['civil', 'family'],
    courts: ['Allahabad High Court'],
    practicing_since: 2012,
    experience_years: 14,
    availability: 'available',
    verification: { status: 'verified', verified: true },
    has_photo: false,
    photo_version: null,
    connection: { state: 'none', uuid: null },
    ...overrides,
  }
}

const detail = (overrides: Partial<AdvocateDetail> = {}): AdvocateDetail => ({
  ...card(),
  about: 'Practising in Lucknow since 2012.',
  availability_note: null,
  qualifications: ['LL.B., Lucknow University'],
  languages: ['Hindi', 'English'],
  office_address: null,
  contact: { phone: null, email: null, phone_visibility: 'connections', email_visibility: 'hidden' },
  ...overrides,
})

const overview: NetworkOverview = {
  profile: { is_listed: false, complete: false },
  connections: { connections: 1, received: 2, sent: 0 },
  referrals: { received_pending: 1, received_accepted: 0, received_total: 1, sent_pending: 0, sent_accepted: 0, sent_rejected: 0, sent_total: 0, completed: 0 },
  options: { practice_areas: ['civil', 'criminal', 'family'], availability: ['available', 'limited', 'unavailable'] },
}

function makeReferral(overrides: Partial<ReferralDetail> = {}): ReferralDetail {
  return {
    uuid: 'ref-1',
    reference: 'REF-2026-000012',
    direction: 'received',
    status: 'pending',
    title: 'Partition suit, Gomti Nagar property',
    case_reference: 'CS 45/2026',
    court: 'Civil Court, Lucknow',
    case_type: 'civil',
    from: card({ uuid: 'adv-3', name: 'Karan Mehta', verification: { status: 'unverified', verified: false } }),
    to: card({ uuid: 'adv-1', name: 'Asha Verma', connection: { state: 'self', uuid: null } }),
    files_count: 2,
    created_at: '2026-12-09T10:00:00+00:00',
    responded_at: null,
    closed_at: null,
    description: 'The client needs local counsel for the partition suit.',
    consent: { confirmed: true, confirmed_at: '2026-12-09T10:00:00+00:00', note: 'Agreed by phone' },
    response_note: null,
    files: null,
    linked_case: null,
    can: { respond: true, withdraw: false, complete: false, manage_files: false, open_files: false },
    events: [{ type: 'created', actor: 'Karan Mehta', by_me: false, at: '2026-12-09T10:00:00+00:00' }],
    ...overrides,
  }
}

function networkApi(extra: ApiHandler = () => undefined) {
  return mockApi((request) => {
    const answer = extra(request)
    if (answer) return answer
    const { method, path } = request
    if (method !== 'GET') return undefined
    if (path === '/practices') return ok(practices)
    if (path === '/network') return ok(overview)
    if (path === '/network/advocates') {
      return ok(paged([card(), card({ uuid: 'adv-3', name: 'Karan Mehta', verification: { status: 'pending', verified: false }, availability: 'limited' })]))
    }
    if (path === '/network/advocates/adv-2') return ok(detail())
    if (path === '/network/connections') return ok({ ...paged([]), counts: overview.connections })
    return undefined
  })
}

describe('advocate: network', () => {
  it('finds advocates, shows the verified badge only for verified profiles and sends a connection request', async () => {
    const fetchMock = networkApi(({ method, path }) => {
      if (method === 'POST' && path === '/network/connections') {
        return { status: 201, body: { success: true, data: { uuid: 'con-1', status: 'pending', direction: 'sent', message: null, requested_at: null, responded_at: null, advocate: card() }, message: 'Connection request sent.' } }
      }
    })
    renderRoute('/advocate/network', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Advocate network' })).toBeInTheDocument()
    // The reader's own profile is not listed yet: say so.
    expect(await screen.findByText('Your profile is not in the directory')).toBeInTheDocument()

    const rows = await screen.findAllByTestId('advocate-row')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole('link', { name: 'Meera Nair' })).toHaveAttribute('href', '/advocate/network/advocates/adv-2')
    expect(within(rows[0]).getByTestId('verified-badge')).toHaveTextContent('Verified')
    expect(within(rows[0]).getByText('Lucknow, Uttar Pradesh · 14 years in practice')).toBeInTheDocument()
    // A pending verification never shows a badge.
    expect(within(rows[1]).queryByTestId('verified-badge')).toBeNull()
    expect(within(rows[1]).getByText('Limited availability')).toBeInTheDocument()

    await userEvent.click(within(rows[0]).getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/network/connections')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/network/connections')[0])).toEqual({ advocate: 'adv-2' })
    expect(await screen.findByText('Connection request sent.')).toBeInTheDocument()
  })

  it('sends the chosen filters to the server', async () => {
    const fetchMock = networkApi()
    renderRoute('/advocate/network?area=family&verified=1&city=Lucknow', advocateUser())

    await screen.findAllByTestId('advocate-row')
    const search = fetchMock.mock.calls.map(([input]) => new URL(String(input), 'http://localhost')).find((url) => url.pathname.endsWith('/network/advocates'))
    expect(search?.searchParams.get('practice_area')).toBe('family')
    expect(search?.searchParams.get('verified')).toBe('1')
    expect(search?.searchParams.get('city')).toBe('Lucknow')
    expect(screen.getByLabelText('Verified advocates only')).toBeChecked()
  })

  it('keeps contact details private unless the advocate shares them', async () => {
    networkApi()
    renderRoute('/advocate/network/advocates/adv-2', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Meera Nair' })).toBeInTheDocument()
    const contact = within(await screen.findByTestId('advocate-contact'))
    const hidden = contact.getAllByTestId('contact-hidden')
    expect(hidden).toHaveLength(2)
    expect(hidden[0]).toHaveTextContent('Shared with connections only')
    expect(hidden[1]).toHaveTextContent('Not shared')
    expect(screen.getByRole('link', { name: 'Refer a case' })).toHaveAttribute('href', '/advocate/referrals/new?advocate=adv-2')
  })
})

describe('advocate: case referrals', () => {
  it('does not send a referral until the client’s consent is confirmed', async () => {
    const formData: FormData[] = []
    const fetchMock = networkApi(({ method, path }) => {
      if (method === 'POST' && path === '/referrals') return { status: 201, body: { success: true, data: makeReferral({ uuid: 'ref-9', direction: 'sent' }) } }
      if (method === 'GET' && path === '/referrals/ref-9') return ok(makeReferral({ uuid: 'ref-9', direction: 'sent', can: { respond: false, withdraw: true, complete: false, manage_files: true, open_files: true }, files: [] }))
    })
    const { router } = renderRoute('/advocate/referrals/new?advocate=adv-2', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Refer a case' })).toBeInTheDocument()
    expect(await within(await screen.findByTestId('referral-recipient')).findByText('Meera Nair')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/^Title/), 'Partition suit, Gomti Nagar property')
    await userEvent.type(screen.getByLabelText(/^Description/), 'The client needs local counsel for the partition suit.')
    await userEvent.click(screen.getByRole('button', { name: 'Send referral' }))

    expect(await screen.findByText("Confirm the client's consent before sending.")).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/referrals')).toHaveLength(0)

    await userEvent.click(screen.getByLabelText(/I confirm that the client has agreed/))
    await userEvent.click(screen.getByRole('button', { name: 'Send referral' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/referrals')).toHaveLength(1))
    const body = calls(fetchMock, 'POST', '/referrals')[0].init?.body
    expect(body).toBeInstanceOf(FormData)
    formData.push(body as FormData)
    expect(formData[0].get('advocate')).toBe('adv-2')
    expect(formData[0].get('consent_confirmed')).toBe('1')
    expect(formData[0].get('case_type')).toBe('civil')
    expect(formData[0].get('title')).toBe('Partition suit, Gomti Nagar property')
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/referrals/ref-9'))
  })

  it('keeps the documents closed until the receiving advocate accepts', async () => {
    let accepted = false
    const fetchMock = networkApi(({ method, path }) => {
      if (method === 'GET' && path === '/referrals/ref-1') {
        return ok(
          accepted
            ? makeReferral({
                status: 'accepted',
                can: { respond: false, withdraw: false, complete: false, manage_files: false, open_files: true },
                files: [{ uuid: 'file-1', title: 'sale-deed', extension: 'pdf', mime_type: 'application/pdf', size_bytes: 20480, from_case: true, added_at: null }],
              })
            : makeReferral(),
        )
      }
      if (method === 'POST' && path === '/referrals/ref-1/accept') {
        accepted = true
        return { status: 200, body: { success: true, data: makeReferral({ status: 'accepted' }), message: 'Referral accepted.' } }
      }
    })
    renderRoute('/advocate/referrals/ref-1', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Partition suit, Gomti Nagar property' })).toBeInTheDocument()
    expect(await screen.findByTestId('files-locked')).toHaveTextContent('2 documents are attached. You can open them after you accept the referral.')
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    expect(screen.getByTestId('referral-consent')).toHaveTextContent(/The referring advocate confirmed the client's consent/)
    expect(within(screen.getByTestId('referral-events')).getByText('Karan Mehta sent the referral')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Note \(optional\)/), 'Happy to take this up.')
    await userEvent.click(within(screen.getByTestId('referral-actions')).getByRole('button', { name: 'Accept' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/referrals/ref-1/accept')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/referrals/ref-1/accept')[0])).toEqual({ note: 'Happy to take this up.' })
    expect(await screen.findByText('sale-deed.pdf')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument()
    expect(screen.queryByTestId('referral-actions')).toBeNull()
  })

  it('shows the sender their own actions and never the accept buttons', async () => {
    networkApi(({ method, path }) => {
      if (method === 'GET' && path === '/referrals/ref-1') {
        return ok(
          makeReferral({
            direction: 'sent',
            from: card({ uuid: 'adv-1', name: 'Asha Verma', connection: { state: 'self', uuid: null } }),
            to: card(),
            files: [],
            linked_case: { uuid: 'case-1', title: 'Sharma v. Sharma' },
            can: { respond: false, withdraw: true, complete: false, manage_files: true, open_files: true },
            events: [{ type: 'created', actor: 'Asha Verma', by_me: true, at: '2026-12-09T10:00:00+00:00' }],
          }),
        )
      }
    })
    renderRoute('/advocate/referrals/ref-1', advocateUser())

    const actions = within(await screen.findByTestId('referral-actions'))
    expect(actions.getByRole('button', { name: 'Withdraw referral' })).toBeInTheDocument()
    expect(actions.queryByRole('button', { name: 'Accept' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Sharma v. Sharma' })).toHaveAttribute('href', '/advocate/cases/case-1')
    expect(screen.getByRole('button', { name: 'Add document' })).toBeInTheDocument()
    expect(within(screen.getByTestId('referral-events')).getByText('You sent the referral')).toBeInTheDocument()
  })
})
