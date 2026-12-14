import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bodyOf, calls, invalid, mockApi, ok, paged } from '@/test/api'
import { advocateUser, caseDetail, makeCase, makeHearing, makeReminder, makeTask } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

// Only Date is faked: "today" is Wednesday 9 December 2026 for every test here.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

const overdueHearing = makeHearing({ uuid: 'hearing-0', hearing_date: '2026-12-07', hearing_time: null, purpose: 'Evidence' })

describe('advocate: hearings calendar', () => {
  it('shows the week with hearings, task deadlines and overdue hearings, and moves between weeks', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method !== 'GET') return undefined
      if (path === '/hearings' && search.get('scope') === 'overdue') return ok(paged([]))
      if (path === '/hearings' && search.get('from') === '2026-12-07') {
        return ok({ from: '2026-12-07', to: '2026-12-13', items: [overdueHearing, makeHearing()] })
      }
      if (path === '/hearings' && search.get('from')) return ok({ from: search.get('from'), to: search.get('to'), items: [] })
      if (path === '/tasks' && search.get('from') && search.get('status') === 'all') {
        return ok({ from: search.get('from'), to: search.get('to'), items: search.get('from') === '2026-12-07' ? [makeTask()] : [] })
      }
    })
    renderRoute('/advocate/hearings', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Hearings' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('period-label')).toHaveTextContent('7 Dec – 13 Dec 2026')

    const wednesday = await screen.findByRole('listitem', { name: 'Wednesday, 9 December 2026' })
    const hearing = within(wednesday).getByRole('link', { name: /Sharma v. State of UP/ })
    expect(hearing).toHaveAttribute('href', '/advocate/hearings/hearing-1')
    expect(hearing).toHaveTextContent('10:30 am')
    expect(within(hearing).getByTestId('hearing-status')).toHaveTextContent('Scheduled')

    const monday = screen.getByRole('listitem', { name: 'Monday, 7 December 2026' })
    expect(within(monday).getByText('Outcome due')).toBeInTheDocument()
    expect(within(monday).getByText('Time not set')).toBeInTheDocument()

    const thursday = screen.getByRole('listitem', { name: 'Thursday, 10 December 2026' })
    expect(await within(thursday).findByRole('link', { name: /File vakalatnama/ })).toHaveAttribute('href', '/advocate/tasks/task-1/edit')
    expect(within(screen.getByRole('listitem', { name: 'Friday, 11 December 2026' })).getByText('Nothing scheduled')).toBeInTheDocument()

    const range = calls(fetchMock, 'GET', '/hearings').find((c) => c.url.searchParams.get('from'))!
    expect(range.url.searchParams.get('to')).toBe('2026-12-13')

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('14 Dec – 20 Dec 2026')).toBeInTheDocument()
    await waitFor(() => expect(calls(fetchMock, 'GET', '/hearings').some((c) => c.url.searchParams.get('from') === '2026-12-14')).toBe(true))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/tasks').some((c) => c.url.searchParams.get('to') === '2026-12-20')).toBe(true))

    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(await screen.findByText('7 Dec – 13 Dec 2026')).toBeInTheDocument()
  })

  it('shows the month as a grid with the selected day’s agenda below', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method !== 'GET') return undefined
      if (path === '/hearings' && search.get('scope') === 'overdue') return ok(paged([]))
      if (path === '/hearings' && search.get('from')) {
        return ok({ from: search.get('from'), to: search.get('to'), items: [makeHearing({ hearing_date: '2026-12-21' })] })
      }
      if (path === '/tasks') return ok({ from: search.get('from'), to: search.get('to'), items: [makeTask({ due_date: '2026-12-21' })] })
    })
    const { router } = renderRoute('/advocate/hearings?view=month', advocateUser())

    expect(await screen.findByText('December 2026')).toBeInTheDocument()
    // Whole weeks: Monday 30 November to Sunday 3 January.
    expect(await screen.findAllByTestId('month-day')).toHaveLength(35)
    const range = calls(fetchMock, 'GET', '/hearings').find((c) => c.url.searchParams.get('from'))!
    expect(range.url.searchParams.get('from')).toBe('2026-11-30')
    expect(range.url.searchParams.get('to')).toBe('2027-01-03')

    // Today is selected; its agenda is empty.
    expect(within(screen.getByTestId('day-agenda')).getByText('No hearings or task deadlines on this day.')).toBeInTheDocument()

    const busy = await screen.findByRole('button', { name: 'Monday, 21 December 2026, 1 hearing, 1 task' })
    await userEvent.click(busy)
    expect(screen.getByRole('button', { name: 'Monday, 21 December 2026, 1 hearing, 1 task' })).toHaveAttribute('aria-pressed', 'true')
    expect(router.state.location.search).toContain('date=2026-12-21')
    const agenda = screen.getByRole('region', { name: 'Agenda for Monday, 21 December 2026' })
    expect(within(agenda).getByTestId('calendar-hearing')).toHaveAttribute('href', '/advocate/hearings/hearing-1')
    expect(within(agenda).getByRole('link', { name: /File vakalatnama/ })).toHaveAttribute('href', '/advocate/tasks/task-1/edit')

    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(await screen.findByText('November 2026')).toBeInTheDocument()
  })

  it('shows one day in the day view', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method !== 'GET') return undefined
      if (path === '/hearings' && search.get('scope') === 'overdue') return ok(paged([]))
      if (path === '/hearings' && search.get('from')) return ok({ from: '2026-12-09', to: '2026-12-09', items: [makeHearing()] })
      if (path === '/tasks') return ok({ from: '2026-12-09', to: '2026-12-09', items: [] })
    })
    renderRoute('/advocate/hearings?view=day', advocateUser())
    const agenda = await screen.findByRole('region', { name: 'Agenda for Wednesday, 9 December 2026' })
    expect(await within(agenda).findByText('District Court, Lucknow · Court 4 · Arguments')).toBeInTheDocument()
    const range = calls(fetchMock, 'GET', '/hearings').find((c) => c.url.searchParams.get('from'))!
    expect([range.url.searchParams.get('from'), range.url.searchParams.get('to')]).toEqual(['2026-12-09', '2026-12-09'])
  })

  it('lists hearings whose outcome is due and filters the list mode by scope', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method !== 'GET' || path !== '/hearings') return undefined
      if (search.get('scope') === 'overdue') return ok(paged([overdueHearing], 1, 1, 5))
      if (search.get('scope') === 'past') return ok(paged([makeHearing({ uuid: 'h-past', status: 'held', outcome: 'Arguments heard.' })]))
      if (search.get('scope') === 'upcoming') return ok(paged([makeHearing()]))
    })
    renderRoute('/advocate/hearings?view=list', advocateUser())

    const needs = await screen.findByRole('region', { name: /1 hearing needs an outcome/ })
    expect(within(needs).getByRole('link', { name: /7 Dec 2026/ })).toHaveAttribute('href', '/advocate/hearings/hearing-0')

    const list = await screen.findByRole('list', { name: 'Hearings' })
    expect(within(list).getByRole('link', { name: /9 Dec 2026 · 10:30 am/ })).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Show'), 'past')
    expect(await within(list).findByText('Arguments heard.')).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/hearings').at(-1)!.url.searchParams.get('scope')).toBe('past')
  })
})

describe('advocate: scheduling and editing hearings', () => {
  it('requires a case and a date before sending anything', async () => {
    const fetchMock = mockApi(({ method, path }) => (method === 'GET' && path === '/cases' ? ok(paged([])) : undefined))
    renderRoute('/advocate/hearings/new', advocateUser())

    await userEvent.click(await screen.findByRole('button', { name: 'Schedule hearing' }))
    expect(screen.getByText('Choose the case for this hearing.')).toBeInTheDocument()
    expect(screen.getByText('Enter the hearing date.')).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0)
  })

  it('finds a case, schedules the hearing with the entered fields and opens it', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/cases') return ok(paged(search.get('q') === 'sharma' ? [makeCase()] : []))
      if (method === 'POST' && path === '/cases/case-1/hearings') return ok({ hearing: makeHearing({ uuid: 'hearing-9' }) }, 201)
      if (method === 'GET' && path === '/hearings/hearing-9') return ok({ hearing: makeHearing({ uuid: 'hearing-9', hearing_date: '2026-12-20' }) })
      if (method === 'GET' && path === '/hearings/hearing-9/reminders') return ok({ items: [] })
    })
    const { router } = renderRoute('/advocate/hearings/new', advocateUser())

    await userEvent.type(await screen.findByRole('searchbox', { name: 'Case' }), 'sharma')
    const results = screen.getByRole('list', { name: 'Matching cases' })
    await userEvent.click(await within(results).findByRole('button', { name: /Sharma v. State of UP/ }))
    expect(screen.getByTestId('picked-case')).toHaveTextContent('Sharma v. State of UP')
    // The case's court and judge are the defaults.
    expect(screen.getByText("Leave empty to use the case's court: District Court, Lucknow")).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Hearing date/), '2026-12-20')
    await userEvent.type(screen.getByLabelText('Time'), '10:30')
    await userEvent.type(screen.getByLabelText('Purpose'), 'Arguments')
    await userEvent.type(screen.getByLabelText('Courtroom'), 'Court 4')
    await userEvent.type(screen.getByLabelText('Preparation notes'), 'Bring the record.')
    await userEvent.click(screen.getByRole('button', { name: 'Schedule hearing' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/hearings/hearing-9'))
    expect(bodyOf(calls(fetchMock, 'POST', '/cases/case-1/hearings')[0])).toEqual({
      hearing_date: '2026-12-20',
      hearing_time: '10:30',
      court_name: null,
      courtroom: 'Court 4',
      judge_name: null,
      purpose: 'Arguments',
      notes: 'Bring the record.',
    })
  })

  it('preselects the case from the link and shows server validation errors', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
      if (method === 'POST' && path === '/cases/case-1/hearings') return invalid({ hearing_date: ['The hearing date is too far ahead.'] })
    })
    renderRoute('/advocate/hearings/new?case=case-1', advocateUser())
    expect(await screen.findByTestId('picked-case')).toHaveTextContent('Sharma v. State of UP')
    await userEvent.type(screen.getByLabelText(/Hearing date/), '2101-01-01')
    await userEvent.click(screen.getByRole('button', { name: 'Schedule hearing' }))
    expect(await screen.findByText('The hearing date is too far ahead.')).toBeInTheDocument()
  })

  it('locks the date of a hearing whose outcome is recorded and lets the outcome be corrected', async () => {
    const held = makeHearing({ status: 'held', outcome: 'Arguments heard', outcome_recorded_at: '2026-12-09T12:00:00+00:00' })
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing: held })
      if (method === 'PATCH' && path === '/hearings/hearing-1') return ok({ hearing: held })
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] })
    })
    renderRoute('/advocate/hearings/hearing-1/edit', advocateUser())

    expect(await screen.findByLabelText(/Hearing date/)).toBeDisabled()
    const outcome = screen.getByLabelText('Outcome / order')
    await userEvent.clear(outcome)
    await userEvent.type(outcome, 'Arguments heard; order reserved')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/hearings/hearing-1')).toHaveLength(1))
    const body = bodyOf(calls(fetchMock, 'PATCH', '/hearings/hearing-1')[0])
    expect(body).not.toHaveProperty('hearing_date')
    expect(body).not.toHaveProperty('hearing_time')
    expect(body.outcome).toBe('Arguments heard; order reserved')
  })
})

describe('advocate: hearing detail', () => {
  function detailApi(hearing = makeHearing({ hearing_date: '2026-12-07' })) {
    return mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing })
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') {
        return ok({
          items: [
            makeReminder({
              status: 'sent',
              sent_at: '2026-12-03T03:30:00+00:00',
              deliveries: [
                { channel: 'in_app', provider: 'database', status: 'sent', error_code: null, sent_at: '2026-12-03T03:30:00+00:00' },
                { channel: 'email', provider: 'log', status: 'logged', error_code: null, sent_at: '2026-12-03T03:30:00+00:00' },
                { channel: 'sms', provider: 'log', status: 'skipped', error_code: 'no_phone', sent_at: null },
              ],
            }),
            makeReminder({ uuid: 'rem-2', audience: 'client', recipient: 'Ravi Kumar', days_before: 1, status: 'skipped', skip_reason: 'hearing_moved' }),
          ],
        })
      }
      if (method === 'POST' && path === '/hearings/hearing-1/outcome') return ok({ hearing: { ...hearing, status: 'adjourned' } })
    })
  }

  it('shows the hearing, the overdue notice and the reminders with per-channel deliveries', async () => {
    detailApi()
    renderRoute('/advocate/hearings/hearing-1', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Monday, 7 December 2026, 10:30 am' })).toBeInTheDocument()
    expect(screen.getByText("This hearing's date has passed. Record its outcome below.")).toBeInTheDocument()
    expect(screen.getByText('Carry the trial court record.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sharma v. State of UP/ })).toHaveAttribute('href', '/advocate/cases/case-1')

    const reminders = await screen.findAllByTestId('reminder')
    expect(reminders[0]).toHaveTextContent('Advocate')
    expect(reminders[0]).toHaveTextContent('4 days before')
    expect(within(reminders[0]).getByText('Test mode')).toBeInTheDocument()
    expect(within(reminders[0]).getByText('Test mode: not actually sent.')).toBeInTheDocument()
    expect(within(reminders[0]).getByText('No mobile number on the account')).toBeInTheDocument()
    expect(reminders[1]).toHaveTextContent('Client')
    expect(reminders[1]).toHaveTextContent('Not sent: the hearing date changed')
  })

  it('checks that the next date is after the hearing before recording an adjournment', async () => {
    const fetchMock = detailApi()
    renderRoute('/advocate/hearings/hearing-1', advocateUser())
    const panel = await screen.findByTestId('outcome-panel')

    expect(within(panel).getByRole('radio', { name: 'Adjourned' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.type(within(panel).getByLabelText('Outcome / order'), 'Respondent sought time.')
    await userEvent.type(within(panel).getByLabelText('Adjournment reason'), 'Counsel unavailable')
    await userEvent.type(within(panel).getByLabelText(/Next hearing date/), '2026-12-06')
    await userEvent.click(within(panel).getByRole('button', { name: 'Save outcome' }))
    expect(within(panel).getByText('The next hearing must be after 7 Dec 2026.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/hearings/hearing-1/outcome')).toHaveLength(0)

    const next = within(panel).getByLabelText(/Next hearing date/)
    await userEvent.clear(next)
    await userEvent.type(next, '2027-01-12')
    await userEvent.type(within(panel).getByLabelText('Time'), '11:00')
    await userEvent.type(within(panel).getByLabelText('Purpose'), 'Final arguments')
    await userEvent.click(within(panel).getByRole('button', { name: 'Save outcome' }))

    expect(await screen.findByText('Outcome saved. Reminders have been updated.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'POST', '/hearings/hearing-1/outcome')[0])).toEqual({
      status: 'adjourned',
      outcome: 'Respondent sought time.',
      adjournment_reason: 'Counsel unavailable',
      next_hearing: { hearing_date: '2027-01-12', hearing_time: '11:00', purpose: 'Final arguments', courtroom: 'Court 4' },
    })
  })

  it('sends no next hearing for a cancelled hearing', async () => {
    const fetchMock = detailApi()
    renderRoute('/advocate/hearings/hearing-1', advocateUser())
    const panel = await screen.findByTestId('outcome-panel')

    await userEvent.click(within(panel).getByRole('radio', { name: 'Cancelled' }))
    expect(within(panel).queryByLabelText(/Next hearing date/)).toBeNull()
    expect(within(panel).queryByLabelText('Adjournment reason')).toBeNull()
    await userEvent.click(within(panel).getByRole('button', { name: 'Save outcome' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/hearings/hearing-1/outcome')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/hearings/hearing-1/outcome')[0])).toEqual({ status: 'cancelled', outcome: null, adjournment_reason: null })
  })

  it('shows server errors next to the next date and records a held hearing without one', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing: makeHearing({ hearing_date: '2026-12-07' }) })
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] })
      if (method === 'POST' && path === '/hearings/hearing-1/outcome') {
        return calls(fetchMock, 'POST', '/hearings/hearing-1/outcome').length === 1
          ? invalid({ 'next_hearing.hearing_date': ['The next hearing must be after this one.'] })
          : ok({ hearing: makeHearing({ status: 'held' }) })
      }
    })
    renderRoute('/advocate/hearings/hearing-1', advocateUser())
    const panel = await screen.findByTestId('outcome-panel')
    await userEvent.click(within(panel).getByRole('radio', { name: 'Held' }))
    await userEvent.type(within(panel).getByLabelText(/Next hearing date/), '2026-12-08')
    await userEvent.click(within(panel).getByRole('button', { name: 'Save outcome' }))
    expect(await within(panel).findByText('The next hearing must be after this one.')).toBeInTheDocument()

    await userEvent.click(within(panel).getByRole('checkbox', { name: 'Schedule the next hearing' }))
    await userEvent.click(within(panel).getByRole('button', { name: 'Save outcome' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/hearings/hearing-1/outcome')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'POST', '/hearings/hearing-1/outcome')[1])).toEqual({ status: 'held', outcome: null, adjournment_reason: null })
  })

  it('shows a recorded outcome and the adjournment chain instead of the form', async () => {
    detailApi(
      makeHearing({
        status: 'adjourned',
        outcome: 'Respondent sought time.',
        adjournment_reason: 'Counsel unavailable',
        outcome_recorded_at: '2026-12-09T09:00:00+00:00',
        previous: { uuid: 'hearing-0', hearing_date: '2026-11-20', status: 'adjourned' },
        next: { uuid: 'hearing-2', hearing_date: '2027-01-12', status: 'scheduled' },
      }),
    )
    renderRoute('/advocate/hearings/hearing-1', advocateUser())
    const outcome = await screen.findByTestId('hearing-outcome')
    expect(outcome).toHaveTextContent('Respondent sought time.')
    expect(outcome).toHaveTextContent('Counsel unavailable')
    expect(screen.queryByTestId('outcome-panel')).toBeNull()
    const chain = screen.getByTestId('hearing-chain')
    expect(within(chain).getByRole('link', { name: /20 Nov 2026/ })).toHaveAttribute('href', '/advocate/hearings/hearing-0')
    expect(within(chain).getByRole('link', { name: /12 Jan 2027/ })).toHaveAttribute('href', '/advocate/hearings/hearing-2')
  })
})

describe('case and client hearing history', () => {
  it('shows the case’s hearings with the next one highlighted and a schedule link', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
      if (method === 'GET' && path === '/cases/case-1/hearings') {
        return ok({
          next: 'hearing-2',
          items: [
            makeHearing({ uuid: 'hearing-2', hearing_date: '2026-12-20', previous: { uuid: 'hearing-1', hearing_date: '2026-12-01', status: 'adjourned' } }),
            makeHearing({ uuid: 'hearing-1', hearing_date: '2026-12-01', status: 'adjourned', adjournment_reason: 'Counsel unavailable' }),
          ],
        })
      }
    })
    renderRoute('/advocate/cases/case-1?tab=hearings', advocateUser())

    expect(await screen.findByRole('tab', { name: 'Hearings 2' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Tasks 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Schedule hearing' })).toHaveAttribute('href', '/advocate/hearings/new?case=case-1')
    const list = await screen.findByRole('list', { name: 'Hearing history' })
    const rows = within(list).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('Next hearing')
    expect(rows[0]).toHaveAttribute('href', '/advocate/hearings/hearing-2')
    expect(rows[1]).toHaveTextContent('Adjourned')
    expect(rows[1]).toHaveTextContent('Counsel unavailable')
    expect(rows[1]).not.toHaveTextContent('Next hearing')
  })

  it('describes hearing activity on the timeline in both languages', async () => {
    const entry = (uuid: string, type: string, properties: Record<string, unknown>) => ({
      uuid,
      type,
      client_visible: true,
      title: null,
      description: null,
      properties,
      actor: null,
      occurred_at: '2026-12-08T10:00:00+00:00',
    })
    const entries = [
      entry('a1', 'hearing_scheduled', { date: '2026-12-20', time: '10:30', purpose: 'Arguments' }),
      entry('a2', 'hearing_adjourned', { date: '2026-12-01', next_date: '2026-12-20', reason: 'Counsel unavailable' }),
      entry('a3', 'hearing_held', { date: '2026-11-20' }),
      entry('a4', 'hearing_cancelled', { date: '2026-11-10' }),
    ]
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
      if (method === 'GET' && path === '/cases/case-1/timeline') return ok(paged(entries))
    })
    const { unmount } = renderRoute('/advocate/cases/case-1?tab=timeline', advocateUser())
    const timeline = await screen.findByRole('list', { name: 'Timeline and activity' })
    expect(within(timeline).getByText('Hearing scheduled for 20 Dec 2026 (10:30 am · Arguments)')).toBeInTheDocument()
    expect(within(timeline).getByText('Hearing of 1 Dec 2026 adjourned to 20 Dec 2026 — Counsel unavailable')).toBeInTheDocument()
    expect(within(timeline).getByText('Hearing of 20 Nov 2026 held')).toBeInTheDocument()
    expect(within(timeline).getByText('Hearing of 10 Nov 2026 cancelled')).toBeInTheDocument()
    unmount()

    renderRoute('/advocate/cases/case-1?tab=timeline', advocateUser({ locale: 'hi' }))
    const hindi = await screen.findByRole('list', { name: 'टाइमलाइन और गतिविधि' })
    expect(within(hindi).getByText(/की सुनवाई रद्द हुई$/)).toBeInTheDocument()
    expect(within(hindi).getByText(/तक स्थगित हुई — Counsel unavailable$/)).toBeInTheDocument()
  })
})
