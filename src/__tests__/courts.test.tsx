import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CourtTrackerWidget } from '@/features/courts/DashboardWidget'
import type { CaseCourtRecord, CourtTrackerWidgetData } from '@/features/courts/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { court, makeBoardRoom, makeCauseItem, makeCourtRecord, makeCourtStatus, makeEntry, makeTracking, makeUpdate } from '@/test/courtFixtures'
import { advocateUser, caseDetail } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

// Only Date is faked: "today" is Thursday 10 December 2026, 11:00.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 10, 11, 0, 0))
})
afterEach(async () => {
  vi.useRealTimers()
  await i18n.changeLanguage('en')
})

describe('advocate: court tracker', () => {
  it('shows the live board with the source, reporter, time and the reader’s own matters', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined
      if (path === '/courts/status') return ok(makeCourtStatus())
      if (path === '/courts') return ok(paged([court]))
      if (path === '/courts/board') {
        return ok({ date: '2026-12-10', court: null, rooms: [makeBoardRoom(), makeBoardRoom({ uuid: 'room-2', name: 'Court No. 7', current: null, my_items: [] })] })
      }
    })
    renderRoute('/advocate/courts', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Court tracker' })).toBeInTheDocument()
    expect(await screen.findByText(/No official court feed is connected/)).toBeInTheDocument()

    const cards = await screen.findAllByTestId('room-card')
    expect(cards).toHaveLength(2)
    const first = within(cards[0])
    expect(first.getByRole('link', { name: 'Court No. 5' })).toHaveAttribute('href', '/advocate/courts/rooms/room-1')
    expect(first.getByText('Item 12')).toBeInTheDocument()
    expect(first.getByTestId('source-community')).toHaveTextContent('Reported by advocates')
    expect(first.getByText('by Meera Nair')).toBeInTheDocument()
    expect(first.getByText(/Updated .* · 5 min ago/)).toBeInTheDocument()
    expect(first.getByRole('link', { name: /Item 15 · Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/cases/case-1?tab=court')
    expect(first.getByText('3 items ahead')).toBeInTheDocument()
    expect(within(cards[1]).getByText('No update for this room today.')).toBeInTheDocument()

    // The legend explains each source.
    expect(screen.getByText(/It is not from the court and may be late or wrong/)).toBeInTheDocument()
  })

  it('flags an old report and marks official data differently', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined
      if (path === '/courts/status') return ok(makeCourtStatus({ provider: { key: 'authorized_api', label: 'Authorized court data API', source: 'official' } }))
      if (path === '/courts') return ok(paged([court]))
      if (path === '/courts/board') {
        return ok({
          date: '2026-12-10',
          court: null,
          rooms: [
            makeBoardRoom({ current: makeUpdate({ stale: true }), my_items: [] }),
            makeBoardRoom({
              uuid: 'room-2',
              name: 'Court No. 7',
              my_items: [],
              current: makeUpdate({ uuid: 'update-2', source: 'official', provider: 'authorized_api', provider_label: 'Authorized court data API', reported_by: null }),
            }),
          ],
        })
      }
    })
    renderRoute('/advocate/courts', advocateUser())

    const cards = await screen.findAllByTestId('room-card')
    expect(within(cards[0]).getByText('This update is old and may be out of date.')).toBeInTheDocument()
    expect(within(cards[1]).getByTestId('source-official')).toHaveTextContent('Official court data · Authorized court data API')
    expect(within(cards[1]).queryByTestId('source-community')).not.toBeInTheDocument()
    expect(screen.queryByText(/No official court feed is connected/)).not.toBeInTheDocument()
  })

  it('lists my cause list by day with the position of today’s matters', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined
      if (path === '/courts/status') return ok(makeCourtStatus())
      if (path === '/courts/cause-list') {
        return ok({
          from: '2026-12-10',
          to: '2027-01-09',
          today: '2026-12-10',
          items: [
            makeCauseItem({ current: makeUpdate(), state: 'approaching', ahead: 3 }),
            makeCauseItem({ uuid: 'item-2', list_date: '2026-12-14', item_number: 4 }),
          ],
        })
      }
    })
    renderRoute('/advocate/courts?tab=list', advocateUser())

    expect(await screen.findByRole('heading', { level: 2, name: /10 Dec 2026 · Today/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: /14 Dec 2026/ })).toBeInTheDocument()
    expect(screen.getByText('3 items ahead')).toBeInTheDocument()
    expect(screen.getByText(/court is on Item 12/)).toBeInTheDocument()
    expect(screen.getAllByTestId('source-manual')).toHaveLength(2)
    const range = calls(fetchMock, 'GET', '/courts/cause-list')[0]
    expect(range.url.searchParams.get('from')).toBe('2026-12-10')
    expect(range.url.searchParams.get('to')).toBe('2027-01-09')
  })

  it('reports the current item from the court room page and validates the form', async () => {
    let room = { date: '2026-12-10', room: makeBoardRoom(), history: [makeUpdate()] }
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/courts/status') return ok(makeCourtStatus())
      if (method === 'GET' && path === '/courts/board/room-1') return ok(room)
      if (method === 'POST' && path === '/courts/board/room-1/updates') {
        const sent = body as { item_number: number }
        const next = makeUpdate({ uuid: 'update-2', item_number: sent.item_number, reported_by: { uuid: 'user-1', name: 'Asha Verma' } })
        room = { ...room, room: makeBoardRoom({ current: next }), history: [next, makeUpdate()] }
        return ok(room, 201)
      }
    })
    renderRoute('/advocate/courts/rooms/room-1', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Court No. 5' })).toBeInTheDocument()
    expect(within(screen.getByTestId('room-now')).getByText('Item 12')).toBeInTheDocument()
    const form = within(await screen.findByTestId('report-form'))
    expect(form.getByText(/never a party's name/)).toBeInTheDocument()

    // In progress needs an item or a case number; a case number needs a digit.
    await userEvent.click(form.getByRole('button', { name: 'Report' }))
    expect(form.getByText('Enter the item number or the case number being heard.')).toBeInTheDocument()
    await userEvent.type(form.getByLabelText('Case number (optional)'), 'Sharma versus State')
    await userEvent.click(form.getByRole('button', { name: 'Report' }))
    expect(form.getByText('Enter a case number (it must contain a number), not a name.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/courts/board/room-1/updates')).toHaveLength(0)

    // One tap for the next item.
    await userEvent.click(form.getByRole('button', { name: 'Now on item 13' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/courts/board/room-1/updates')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/courts/board/room-1/updates')[0])).toEqual({
      status: 'in_progress',
      item_number: 13,
      case_reference: null,
      note: null,
    })
    expect(await form.findByText('Reported. Other advocates can see it now.')).toBeInTheDocument()
    expect(within(screen.getByTestId('room-now')).getByText('Item 13')).toBeInTheDocument()
  })

  it('explains why an unapproved advocate cannot report', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/courts/status') return ok(makeCourtStatus({ reporting: { mode: 'approved', state: 'approval_required' } }))
      if (method === 'GET' && path === '/courts/board/room-1') return ok({ date: '2026-12-10', room: makeBoardRoom(), history: [] })
    })
    renderRoute('/advocate/courts/rooms/room-1', advocateUser())

    expect(await screen.findByText(/Only approved advocates can report on the live board/)).toBeInTheDocument()
    expect(screen.queryByTestId('report-form')).not.toBeInTheDocument()
  })
})

describe('advocate: court record of a case', () => {
  const caseApi = (current: () => CaseCourtRecord, extra?: ApiHandler) =>
    mockApi((request) => {
      const custom = extra?.(request)
      if (custom) return custom
      const { method, path } = request
      if (method !== 'GET') return undefined
      if (path === '/cases/case-1') return ok(caseDetail({ cnr_number: 'DLHC010012342024' }))
      if (path === '/cases/case-1/court') return ok(current())
      if (path === '/courts/status') return ok(makeCourtStatus())
    })

  it('without a provider points to the official services and saves a status entered by hand', async () => {
    let current = makeCourtRecord()
    const fetchMock = caseApi(
      () => current,
      ({ method, path, body }) => {
        if (method === 'PUT' && path === '/cases/case-1/court') {
          current = makeCourtRecord({ tracking: makeTracking(body as object), next_date_in_diary: false })
          return ok(current)
        }
      },
    )
    renderRoute('/advocate/cases/case-1?tab=court', advocateUser())

    const panel = within(await screen.findByTestId('case-court-panel'))
    expect(panel.getByText('Court data is entered by hand')).toBeInTheDocument()
    expect(await panel.findByText('CNR number: DLHC010012342024')).toBeInTheDocument()
    expect(await panel.findByRole('link', { name: /Open eCourts case status/ })).toHaveAttribute('href', 'https://services.ecourts.gov.in/ecourtindia_v6/')
    expect(panel.getByText('Or send an SMS "ECOURTS DLHC010012342024" to 9766899899.')).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: 'Fetch from court' })).not.toBeInTheDocument()

    await userEvent.click(panel.getByRole('button', { name: 'Enter status' }))
    const form = within(panel.getByRole('form', { name: 'Case status in court' }))
    await userEvent.type(form.getByLabelText('Case status'), 'Pending')
    await userEvent.type(form.getByLabelText('Next hearing date'), '2026-12-18')
    await userEvent.click(form.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/cases/case-1/court')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/cases/case-1/court')[0])).toMatchObject({ court_status: 'Pending', next_hearing_date: '2026-12-18', stage: null })

    const card = within(await screen.findByTestId('court-status-card'))
    expect(await card.findByTestId('source-manual')).toHaveTextContent('Entered by hand')
    expect(card.getByText(/Entered by Asha Verma/)).toBeInTheDocument()
    // The court's next date is not in the diary: offer to schedule it (never done automatically).
    expect(card.getByText(/no hearing is scheduled for that day/)).toBeInTheDocument()
    expect(card.getByRole('link', { name: 'Schedule hearing' })).toHaveAttribute('href', '/advocate/hearings/new?case=case-1')
  })

  it('with a provider fetches by CNR, labels the data and keeps provider entries read-only', async () => {
    const provider = { key: 'mock', label: 'Development sandbox', source: 'sandbox' as const }
    const sandbox = { source: 'sandbox' as const, provider: 'mock', provider_label: 'Development sandbox' }
    const fetched = makeCourtRecord({
      provider,
      can_refresh: true,
      tracking: makeTracking({ ...sandbox, synced_at: '2026-12-10T05:00:00+00:00', updated_by: null }),
      next_date_in_diary: true,
      hearings: [makeEntry({ uuid: 'entry-s', ...sandbox, editable: false, added_by: null }), makeEntry({ uuid: 'entry-m', title: 'Mention' })],
      orders: [
        makeEntry({ uuid: 'order-1', kind: 'order', title: 'Interim order', next_date: null, order_url: 'https://example.test/order.pdf', ...sandbox, editable: false, added_by: null }),
      ],
    })
    let current = makeCourtRecord({ provider, can_refresh: true })
    const fetchMock = caseApi(
      () => current,
      ({ method, path }) => {
        if (method === 'POST' && path === '/cases/case-1/court/refresh') {
          current = fetched
          return ok(current)
        }
      },
    )
    renderRoute('/advocate/cases/case-1?tab=court', advocateUser())

    const panel = within(await screen.findByTestId('case-court-panel'))
    expect(panel.getByText('Court data from Development sandbox')).toBeInTheDocument()
    expect(panel.getByText(/This is a development sandbox: the data is invented/)).toBeInTheDocument()
    await userEvent.click(panel.getByRole('button', { name: 'Fetch from court' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/cases/case-1/court/refresh')).toHaveLength(1))
    expect(await panel.findByText('Court record updated.')).toBeInTheDocument()

    const statusCard = within(screen.getByTestId('court-status-card'))
    expect(await statusCard.findByTestId('source-sandbox')).toHaveTextContent('Sandbox test data')
    expect(statusCard.queryByText(/no hearing is scheduled/)).not.toBeInTheDocument()

    const history = within(screen.getByTestId('court-history-card'))
    const rows = within(history.getByRole('list', { name: 'Hearing history in court' })).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByTestId('source-sandbox')).toBeInTheDocument()
    expect(within(rows[0]).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(within(rows[1]).getByTestId('source-manual')).toBeInTheDocument()
    expect(within(rows[1]).getByRole('button', { name: 'Edit' })).toBeInTheDocument()

    const order = within(screen.getByTestId('court-orders-card')).getByRole('link', { name: /Open order/ })
    expect(order).toHaveAttribute('href', 'https://example.test/order.pdf')
    expect(order).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows the provider’s reason when a fetch fails', async () => {
    caseApi(
      () => makeCourtRecord({ provider: { key: 'authorized_api', label: 'Authorized court data API', source: 'official' }, can_refresh: true }),
      ({ method, path }) => {
        if (method === 'POST' && path === '/cases/case-1/court/refresh') {
          return {
            status: 502,
            body: { success: false, message: 'The court data service could not provide this case.', code: 'court_refresh_failed', meta: { provider_error: 'case_not_found' } },
          }
        }
      },
    )
    renderRoute('/advocate/cases/case-1?tab=court', advocateUser())

    const panel = within(await screen.findByTestId('case-court-panel'))
    await userEvent.click(panel.getByRole('button', { name: 'Fetch from court' }))
    const alert = await panel.findByRole('alert')
    expect(alert).toHaveTextContent('The court data service could not provide this case.')
    expect(alert).toHaveTextContent('The court data service has no case with this CNR number.')
  })

  it('adds a cause list entry by picking the court room, and a hearing history entry', async () => {
    let current = makeCourtRecord()
    const fetchMock = caseApi(
      () => current,
      ({ method, path, body }) => {
        if (method === 'GET' && path === '/courts') return ok(paged([court]))
        if (method === 'POST' && path === '/cases/case-1/cause-list') {
          current = makeCourtRecord({ cause_list: [makeCauseItem({ list_date: (body as { list_date: string }).list_date })] })
          return ok(current.cause_list[0], 201)
        }
        if (method === 'POST' && path === '/cases/case-1/court/entries') {
          current = { ...current, hearings: [makeEntry()] }
          return ok(current, 201)
        }
      },
    )
    renderRoute('/advocate/cases/case-1?tab=court', advocateUser())

    const causeCard = within(await screen.findByTestId('cause-list-card'))
    await userEvent.click(causeCard.getByRole('button', { name: 'Add listing' }))
    const form = within(causeCard.getByRole('form', { name: 'Add listing' }))
    await userEvent.click(form.getByRole('button', { name: 'Save listing' }))
    expect(form.getByText('Choose the court room.')).toBeInTheDocument()
    expect(form.getByText('Enter the item number.')).toBeInTheDocument()

    await form.findByRole('option', { name: 'Delhi High Court, New Delhi' })
    await userEvent.selectOptions(form.getByLabelText('Court'), 'court-1')
    await userEvent.selectOptions(form.getByLabelText('Court room'), 'room-1')
    await userEvent.type(form.getByLabelText('Item number'), '15')
    await userEvent.click(form.getByRole('button', { name: 'Save listing' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/cases/case-1/cause-list')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/cases/case-1/cause-list')[0])).toEqual({ courtroom: 'room-1', list_date: '2026-12-10', item_number: 15, notes: null })
    expect(await causeCard.findByRole('link', { name: 'Court No. 5 · Delhi High Court, New Delhi' })).toHaveAttribute('href', '/advocate/courts/rooms/room-1')

    const history = within(screen.getByTestId('court-history-card'))
    await userEvent.click(history.getByRole('button', { name: 'Add entry' }))
    const entryForm = within(history.getByRole('form', { name: 'Add entry' }))
    await userEvent.click(entryForm.getByRole('button', { name: 'Save' }))
    expect(entryForm.getByText('Choose the date.')).toBeInTheDocument()
    await userEvent.type(entryForm.getByLabelText('Hearing date'), '2026-11-20')
    await userEvent.type(entryForm.getByLabelText('Purpose'), 'Arguments')
    await userEvent.click(entryForm.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/cases/case-1/court/entries')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/cases/case-1/court/entries')[0])).toMatchObject({ kind: 'hearing', entry_date: '2026-11-20', title: 'Arguments', next_date: null })
    expect(await history.findByText(/20 Nov 2026 · Arguments/)).toBeInTheDocument()
  })

  it('hides every write control from a member who may only read', async () => {
    caseApi(() => makeCourtRecord({ can_manage: false, tracking: makeTracking(), hearings: [makeEntry()] }))
    renderRoute('/advocate/cases/case-1?tab=court', advocateUser())

    const panel = within(await screen.findByTestId('case-court-panel'))
    expect(panel.getByText('Pending')).toBeInTheDocument()
    for (const name of ['Edit', 'Add listing', 'Add entry', 'Add order', 'Delete']) {
      expect(panel.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('renders the court record in Hindi', async () => {
    await i18n.changeLanguage('hi')
    caseApi(() => makeCourtRecord({ tracking: makeTracking(), hearings: [makeEntry()] }))
    renderRoute('/advocate/cases/case-1?tab=court', advocateUser({ locale: 'hi' }))

    const panel = within(await screen.findByTestId('case-court-panel'))
    expect(panel.getByText('न्यायालय का डेटा हाथ से दर्ज होता है')).toBeInTheDocument()
    expect(panel.getAllByTestId('source-manual')[0]).toHaveTextContent('हाथ से दर्ज')
    expect(panel.getByText('न्यायालय में सुनवाई का इतिहास')).toBeInTheDocument()
    expect(panel.getByText('अगली सुनवाई की तिथि')).toBeInTheDocument()
  })
})

describe('advocate dashboard: court tracker widget', () => {
  it('renders today’s matters with their position and the source note', () => {
    const data: CourtTrackerWidgetData = {
      date: '2026-12-10',
      listed_today: 1,
      rooms_reporting_today: 1,
      reporting_state: 'allowed',
      items: [makeCauseItem({ current: makeUpdate(), state: 'now', ahead: 0 })],
    }
    render(
      <MemoryRouter>
        <CourtTrackerWidget data={data} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Being heard now')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Item 15 · Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/courts/rooms/room-1')
    expect(screen.getByTestId('source-community')).toBeInTheDocument()
    expect(screen.getByText('Board updates are reported by advocates in court, not by the court.')).toBeInTheDocument()
  })
})
