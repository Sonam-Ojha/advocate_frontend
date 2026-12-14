import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AdminLibraryOverview, AdminLibraryPreview } from '@/features/ai/adminTypes'
import type { AiLibraryEntry } from '@/features/ai/types'
import type { MasterCourt, MasterPreview } from '@/features/courts/admin/types'
import type { ModAppeal, ModReportDetail } from '@/features/moderation/types'
import { notificationHref } from '@/features/notifications/links'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const ME = '00000000-0000-4000-8000-000000000001'
const notifications = { body: { success: true, data: [], meta: { unread_count: 0 } } }

/** A console admin with exactly these permissions (the Owner gets everything through `makeUser(['super_admin'])`). */
const adminWith = (permissions: string[]) =>
  makeUser(['super_admin'], [], {
    name: 'Platform Admin',
    admin: { level: 'admin', role: 'custom', role_name: 'Custom', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
  })
const owner = () => makeUser(['super_admin'], [], { name: 'Platform Admin' })

function withBase(handler: ApiHandler): ApiHandler {
  return (request) => {
    const result = handler(request)
    if (result) return result
    if (request.path === '/account/notifications') return notifications
    if (request.path === '/chat/unread') return ok({ conversations: 0, messages: 0 })
    return undefined
  }
}

// ── Moderation: priority, assignment, appeals ─────────────────────────────

const report = (overrides: Partial<ModReportDetail> = {}): ModReportDetail => ({
  uuid: 'r-1',
  type: 'post',
  subject: 'p-1',
  reason: 'confidential',
  details: null,
  snapshot: { title: 'About my client', text: 'Names a client.' },
  status: 'open',
  resolution: null,
  reporter: { uuid: 'u-1', name: 'Meera Nair', role: 'advocate' },
  subject_user: { uuid: 'u-2', name: 'Karan Mehta', role: 'advocate' },
  handled_by: null,
  handled_at: null,
  created_at: '2026-12-11T08:00:00+00:00',
  other_reports: 0,
  subject_state: 'published',
  author_record: null,
  priority: 'urgent',
  priority_source: 'reason',
  assigned_to: null,
  assigned_at: null,
  ...overrides,
})

describe('moderation queue: priority and assignment', () => {
  it('assigns a report to me and changes its priority', async () => {
    const fetchMock = mockApi(
      withBase(({ method, path }) => {
        if (method === 'GET' && path === '/admin/moderation/reports/r-1') return ok(report())
        if (method === 'POST' && path === '/admin/moderation/reports/r-1/assign') {
          return ok({ uuid: 'r-1', priority: 'urgent', priority_source: 'reason', assigned_to: { uuid: ME, name: 'Platform Admin' }, assigned_at: '2026-12-12T06:00:00+00:00' })
        }
        if (method === 'PATCH' && path === '/admin/moderation/reports/r-1/priority') {
          return ok({ uuid: 'r-1', priority: 'low', priority_source: 'moderator', assigned_to: { uuid: ME, name: 'Platform Admin' }, assigned_at: '2026-12-12T06:00:00+00:00' })
        }
      }),
    )
    renderRoute('/admin/moderation/reports/r-1', owner())

    const queue = await screen.findByTestId('report-queue')
    expect(within(queue).getByTestId('report-priority')).toHaveTextContent('Urgent')
    expect(within(queue).getByText('(from the reason)')).toBeInTheDocument()
    expect(within(queue).getByTestId('report-assignee')).toHaveTextContent('Nobody')

    await userEvent.click(within(queue).getByRole('button', { name: 'Assign to me' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/assign')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/assign')[0])).toEqual({ moderator: ME })
    expect(await within(screen.getByTestId('report-queue')).findByText('Platform Admin (you)')).toBeInTheDocument()

    const card = screen.getByTestId('report-queue')
    await userEvent.selectOptions(within(card).getByLabelText('Change priority'), 'low')
    await userEvent.type(within(card).getByLabelText(/^Why/), 'Mild wording only.')
    await userEvent.click(within(card).getByRole('button', { name: 'Save priority' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/moderation/reports/r-1/priority')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/moderation/reports/r-1/priority')[0])).toEqual({ priority: 'low', reason: 'Mild wording only.' })
    expect(await within(screen.getByTestId('report-queue')).findByText('(set by a moderator)')).toBeInTheDocument()
  })

  it('filters the queue by priority and assignee and shows the counts', async () => {
    const fetchMock = mockApi(
      withBase(({ method, path }) => {
        if (method === 'GET' && path === '/admin/moderation/reports') {
          return ok({
            ...paged([report()]),
            counts: { status: { open: 3, actioned: 1 }, reason: {}, priority: { urgent: 1, normal: 2 }, type: {}, assigned_to_me: 0, unassigned: 3 },
          })
        }
        if (method === 'GET' && path === '/admin/moderation/moderators') return ok({ items: [{ uuid: 'mod-2', name: 'Neha Singh', open_assigned: 2 }] })
      }),
    )
    renderRoute('/admin/moderation?tab=reports', owner())

    expect(await screen.findByRole('option', { name: 'Urgent (1)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Nobody (3)' })).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Priority' }), 'urgent')
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Assigned to' }), 'mod-2')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Order' }), 'priority')
    await waitFor(() =>
      expect(
        calls(fetchMock, 'GET', '/admin/moderation/reports').some(
          ({ url }) => url.searchParams.get('priority') === 'urgent' && url.searchParams.get('assignee') === 'mod-2' && url.searchParams.get('sort') === 'priority',
        ),
      ).toBe(true),
    )
  })

  it('hides the decision and queue controls from a view-only moderator', async () => {
    mockApi(withBase(({ method, path }) => (method === 'GET' && path === '/admin/moderation/reports/r-1' ? ok(report()) : undefined)))
    renderRoute('/admin/moderation/reports/r-1', adminWith(['moderation.view']))

    const queue = await screen.findByTestId('report-queue')
    expect(within(queue).queryByRole('button', { name: 'Assign to me' })).toBeNull()
    expect(within(queue).queryByLabelText('Change priority')).toBeNull()
    expect(screen.queryByTestId('moderation-action-form')).toBeNull()
    expect(screen.getAllByText('Your admin role can view moderation but not act on it.').length).toBeGreaterThan(0)
  })
})

const appeal = (overrides: Partial<ModAppeal> = {}): ModAppeal => ({
  uuid: 'ap-1',
  status: 'pending',
  subject_type: 'restriction',
  subject: { uuid: 'rs-1', kind: 'community', reason: 'Shared a client name.', active: true, starts_at: '2026-12-10T08:00:00+00:00', ends_at: null, lifted_at: null, restricted_by: 'Neha Singh' },
  statement: 'The name was already public in the judgment.',
  appellant: { uuid: 'u-2', name: 'Karan Mehta', role: 'advocate' },
  decided_by: null,
  decided_at: null,
  decision_reason: null,
  withdrawn_at: null,
  created_at: '2026-12-11T09:00:00+00:00',
  earlier_appeals: 0,
  ...overrides,
})

describe('moderation appeals (console)', () => {
  it('lists waiting appeals and accepts one after confirmation', async () => {
    let current = appeal()
    const fetchMock = mockApi(
      withBase(({ method, path }) => {
        if (method === 'GET' && path === '/admin/moderation/appeals') return ok({ ...paged([current]), counts: { pending: 1, upheld: 2 } })
        if (method === 'GET' && path === '/admin/moderation/appeals/ap-1') return ok(current)
        if (method === 'POST' && path === '/admin/moderation/appeals/ap-1/decide') {
          current = appeal({ status: 'overturned', decided_by: { uuid: ME, name: 'Platform Admin' }, decided_at: '2026-12-12T06:00:00+00:00', decision_reason: 'Public information.' })
          return ok(current)
        }
      }),
    )
    const { router } = renderRoute('/admin/moderation/appeals', owner())

    // The old path opens the Appeals tab of the moderation page.
    await waitFor(() => expect(router.state.location.search).toBe('?tab=appeals'))
    const list = await screen.findByTestId('moderation-appeals')
    expect(await within(list).findByRole('option', { name: 'Waiting (1)' })).toBeInTheDocument()
    await userEvent.click(await within(list).findByRole('link', { name: 'Karan Mehta' }))

    expect(await screen.findByTestId('appeal-statement')).toHaveTextContent('The name was already public in the judgment.')
    const form = screen.getByTestId('appeal-decide')
    await userEvent.click(within(form).getByRole('radio', { name: /Accept the appeal/ }))
    await userEvent.type(within(form).getByLabelText(/^Reason/), 'Public information.')
    await userEvent.click(within(form).getByRole('button', { name: 'Decide' }))
    expect(await within(form).findByText('Confirm this action')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/admin/moderation/appeals/ap-1/decide')).toHaveLength(0)
    await userEvent.click(within(form).getByRole('button', { name: 'Yes, apply' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/moderation/appeals/ap-1/decide')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/moderation/appeals/ap-1/decide')[0])).toEqual({ decision: 'overturned', reason: 'Public information.' })
    expect(await screen.findByText('Public information.')).toBeInTheDocument()
    expect(screen.queryByTestId('appeal-decide')).toBeNull()
  })

  it('shows the server refusal when an admin tries to decide their own appeal', async () => {
    mockApi(
      withBase(({ method, path }) => {
        if (method === 'GET' && path === '/admin/moderation/appeals/ap-1') return ok(appeal())
        if (method === 'POST' && path === '/admin/moderation/appeals/ap-1/decide') {
          return { status: 422, body: { success: false, code: 'own_appeal', message: 'You cannot decide your own appeal.' } }
        }
      }),
    )
    renderRoute('/admin/moderation/appeals/ap-1', owner())
    const form = await screen.findByTestId('appeal-decide')
    await userEvent.type(within(form).getByLabelText(/^Reason/), 'Kept as decided.')
    await userEvent.click(within(form).getByRole('button', { name: 'Decide' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Yes, apply' }))
    expect(await within(form).findByText('You cannot decide your own appeal.')).toBeInTheDocument()
  })
})

describe('appeals (advocate)', () => {
  it('sends an appeal against a restriction and lists it', async () => {
    let sent = false
    const fetchMock = mockApi(
      withBase(({ method, path }) => {
        if (method === 'GET' && path === '/appeals/appealable') {
          return ok({
            restrictions: [{ uuid: 'rs-1', kind: 'community', reason: 'Shared a client name.', starts_at: '2026-12-10T08:00:00+00:00', ends_at: null, open_appeal: sent ? 'ap-1' : null }],
            removals: [],
          })
        }
        if (method === 'GET' && path === '/appeals') {
          return ok(
            paged(
              sent
                ? [
                    {
                      uuid: 'ap-1',
                      status: 'pending',
                      subject_type: 'restriction',
                      subject: 'rs-1',
                      restriction_kind: 'community',
                      content_type: null,
                      statement: 'The name was already public in the judgment.',
                      decision_reason: null,
                      decided_at: null,
                      withdrawn_at: null,
                      created_at: '2026-12-12T06:00:00+00:00',
                    },
                  ]
                : [],
            ),
          )
        }
        if (method === 'POST' && path === '/appeals') {
          sent = true
          return ok({ uuid: 'ap-1' }, 201)
        }
      }),
    )
    renderRoute('/advocate/appeals', advocateUser())

    const row = await screen.findByTestId('appealable-row')
    expect(row).toHaveTextContent('Restriction: Community')
    expect(screen.getByText('You have not sent any appeals.')).toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: 'Appeal' }))
    const send = within(row).getByRole('button', { name: 'Send appeal' })
    await userEvent.type(within(row).getByLabelText(/^Why should this be reviewed/), 'Too short')
    expect(send).toBeDisabled()
    await userEvent.clear(within(row).getByLabelText(/^Why should this be reviewed/))
    await userEvent.type(within(row).getByLabelText(/^Why should this be reviewed/), 'The name was already public in the judgment.')
    await userEvent.click(send)

    await waitFor(() => expect(calls(fetchMock, 'POST', '/appeals')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/appeals')[0])).toEqual({ subject_type: 'restriction', subject: 'rs-1', statement: 'The name was already public in the judgment.' })
    expect(await within(screen.getByTestId('appealable-row')).findByText('Appeal waiting')).toBeInTheDocument()
    expect(await screen.findByTestId('my-appeal')).toHaveTextContent('Waiting for a moderator')
  })

  it('maps appeal and library notifications to their pages', () => {
    expect(notificationHref({ type: 'appeal', appeal: 'ap-1' }, 'advocate')).toBe('/advocate/appeals')
    expect(notificationHref({ type: 'legal_source', source: 'lib-1' }, 'admin')).toBe('/admin/ai/library')
    expect(notificationHref({ type: 'legal_library' }, 'admin')).toBe('/admin/ai/library')
  })

  it('is linked from the settings page', async () => {
    mockApi(withBase(() => undefined))
    renderRoute('/advocate/settings', advocateUser())
    expect(await screen.findByRole('link', { name: 'Open appeals' })).toHaveAttribute('href', '/advocate/appeals')
  })
})

// ── Legal library: publication workflow and import preview ────────────────

const overview: AdminLibraryOverview = {
  acts: { with_text: 1, link_only: 0, repealed: 0 },
  judgments: { total: 0, by_court: [] },
  index: { sources: 1, indexed: 1, passages: 3, embedded: 3, embedding_model: null, embeddings_available: false },
  catalogue: { acts: 0, in_library: 0, verified_on: null },
  active_run: null,
  publication: { draft: 1, published: 4, archived: 0 },
}

const draftEntry = {
  uuid: 'lib-1',
  kind: 'act' as const,
  title: 'Bharatiya Nyaya Sanhita, 2023',
  short_name: 'BNS',
  citations: [],
  court: null,
  decided_on: null,
  year: 2023,
  source_url: 'https://example.test/bns',
  sections_count: 1,
  publication_status: 'draft' as const,
  published_at: null,
  category: null,
  title_hi: null,
}

const entryDetail = (status: 'draft' | 'published' | 'archived'): AiLibraryEntry & { publication_status: string } => ({
  ...draftEntry,
  publication_status: status,
  aliases: [],
  summary: null,
  sections: [{ number: '101', heading: 'Murder', text: 'Whoever commits murder…' }],
})

function libraryApi(extra: ApiHandler) {
  return mockApi(
    withBase((request) => {
      const handled = extra(request)
      if (handled) return handled
      const { method, path } = request
      if (method !== 'GET') return undefined
      if (path === '/admin/ai/library') return ok(paged([draftEntry]))
      if (path === '/admin/ai/library/overview') return ok(overview)
      if (path === '/admin/ai/library/import-options') return ok({ sources: [], high_courts: [], years: { min: 1950, max: 2026 }, max_per_run: 100, license: 'CC-BY-4.0' })
      if (path === '/admin/ai/library/imports') return ok(paged([], 0, 1, 8))
      if (path === '/admin/ai/library/categories') return ok({ items: [{ key: 'criminal', label: 'Criminal law', entries: 1 }], uncategorised: 0 })
    }),
  )
}

describe('legal library workflow', () => {
  it('says only published entries are used, then publishes and archives a draft', async () => {
    let status: 'draft' | 'published' | 'archived' = 'draft'
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/library/lib-1') return ok(entryDetail(status))
      if (method === 'POST' && path === '/admin/ai/library/lib-1/publish') {
        status = 'published'
        return ok({ ...draftEntry, publication_status: 'published' })
      }
      if (method === 'POST' && path === '/admin/ai/library/lib-1/archive') {
        status = 'archived'
        return ok({ ...draftEntry, publication_status: 'archived' })
      }
    })
    renderRoute('/admin/ai/library', owner())

    const summary = await screen.findByTestId('library-publication-summary')
    expect(summary).toHaveTextContent('uses only published entries')
    await waitFor(() => expect(screen.getByTestId('library-publication-summary')).toHaveTextContent('Published · 4'))
    const row = await screen.findByTestId('library-row')
    expect(within(row).getByTestId('library-publication')).toHaveTextContent('Draft')
    await userEvent.click(within(row).getByRole('button', { name: 'View Bharatiya Nyaya Sanhita, 2023' }))

    const workflow = await within(row).findByTestId('library-workflow')
    expect(workflow).toHaveTextContent('Not used by the assistant')
    await userEvent.click(within(workflow).getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/library/lib-1/publish')).toHaveLength(1))

    await userEvent.click(await within(row).findByRole('button', { name: 'Archive' }))
    const archive = within(row).getByRole('button', { name: 'Archive entry' })
    expect(archive).toBeDisabled()
    await userEvent.type(within(row).getByLabelText(/^Why archive it/), 'Replaced by a newer import.')
    await userEvent.click(archive)
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/library/lib-1/archive')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/library/lib-1/archive')[0])).toEqual({ reason: 'Replaced by a newer import.' })
    expect(await within(row).findByRole('button', { name: 'Publish again' })).toBeInTheDocument()
  })

  it('checks an import file first and commits only after review', async () => {
    const preview: AdminLibraryPreview = {
      uuid: 'pv-1',
      counts: { total: 3, new: 1, update: 0, duplicate: 1, invalid: 1 },
      rows: [
        { row: 1, kind: 'act', title: 'Bharatiya Sakshya Adhiniyam, 2023', outcome: 'new', reasons: [], entry: null },
        { row: 2, kind: 'act', title: 'Bharatiya Nyaya Sanhita, 2023', outcome: 'duplicate', reasons: ['The library already has this entry with the same content.'], entry: null },
        { row: 3, kind: 'act', title: 'Indian Penal Code', outcome: 'invalid', reasons: ['Act text from India Code cannot be imported without written permission.'], entry: null },
      ],
      expires_at: '2026-12-12T07:00:00+00:00',
      expired: false,
      committed_at: null,
      result: null,
    }
    const fetchMock = libraryApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/ai/library/import-previews') return ok(preview, 201)
      if (method === 'POST' && path === '/admin/ai/library/import-previews/pv-1/commit') {
        return ok({ preview: 'pv-1', publication: 'published', created: 1, updated: 0, unchanged: 0, imported: [], run: null }, 201)
      }
    })
    renderRoute('/admin/ai/library', owner())

    const card = await screen.findByTestId('library-import')
    await userEvent.click(within(card).getByRole('tab', { name: 'Check first (preview)' }))
    await userEvent.upload(within(card).getByTestId('library-preview-file'), new File(['{"sources":[]}'], 'acts.json', { type: 'application/json' }))
    await userEvent.click(within(card).getByRole('button', { name: 'Check file' }))

    const result = await within(card).findByTestId('library-preview-result')
    expect(result).toHaveTextContent('Act text from India Code cannot be imported without written permission.')
    expect(result).toHaveTextContent('1 entry will be imported and published.')
    expect(calls(fetchMock, 'POST', '/admin/ai/library/import-previews/pv-1/commit')).toHaveLength(0)
    expect((calls(fetchMock, 'POST', '/admin/ai/library/import-previews')[0].init?.body as FormData).get('file')).toBeInstanceOf(File)

    await userEvent.click(within(result).getByRole('button', { name: 'Import 1 entry' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/ai/library/import-previews/pv-1/commit')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/ai/library/import-previews/pv-1/commit')[0])).toEqual({ publish: true })
    expect(await within(card).findByTestId('library-preview-committed')).toHaveTextContent('Imported: 1 new, 0 updated (Published).')
  })

  it('shows a view-only admin no import, publish or delete controls', async () => {
    libraryApi(({ method, path }) => (method === 'GET' && path === '/admin/ai/library/lib-1' ? ok(entryDetail('draft')) : undefined))
    renderRoute('/admin/ai/library', adminWith(['legal.view']))

    const row = await screen.findByTestId('library-row')
    expect(screen.queryByTestId('library-import')).toBeNull()
    expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull()
    await userEvent.click(within(row).getByRole('button', { name: 'View Bharatiya Nyaya Sanhita, 2023' }))
    const workflow = await within(row).findByTestId('library-workflow')
    expect(within(workflow).queryByRole('button', { name: 'Publish' })).toBeNull()
    expect(within(workflow).queryByRole('button', { name: 'Save details' })).toBeNull()
  })
})

// ── Court master data ─────────────────────────────────────────────────────

const court = (overrides: Partial<MasterCourt> = {}): MasterCourt => ({
  uuid: 'c-1',
  name: 'District Court Lucknow',
  type: 'district_court',
  state: 'Uttar Pradesh',
  district: 'Lucknow',
  city: 'Lucknow',
  complex_name: 'Civil Court Complex',
  establishment_code: 'UPLK01',
  address: null,
  pincode: '226001',
  source: 'manual',
  is_active: true,
  courtrooms_count: 3,
  updated_at: '2026-12-10T08:00:00+00:00',
  ...overrides,
})

function masterApi(extra: ApiHandler) {
  return mockApi(
    withBase((request) => {
      const handled = extra(request)
      if (handled) return handled
      const { method, path, search } = request
      if (method === 'GET' && path === '/admin/courts/master') return ok({ ...paged([court()]), counts: { total: 1, active: 1, inactive: 0 } })
      if (method === 'GET' && path === '/admin/courts/master/hierarchy') {
        return search.get('state')
          ? ok({ level: 'district', items: [{ value: 'Lucknow', courts: 1, active: 1 }] })
          : ok({ level: 'state', items: [{ value: 'Uttar Pradesh', courts: 1, active: 1 }] })
      }
    }),
  )
}

describe('court master data', () => {
  it('adds a court and browses by state', async () => {
    const fetchMock = masterApi(({ method, path }) => (method === 'POST' && path === '/admin/courts/master' ? ok(court({ uuid: 'c-2', name: 'Family Court Kanpur' }), 201) : undefined))
    renderRoute('/admin/courts?tab=master', owner())

    const page = await screen.findByTestId('courts-master')
    expect(await within(page).findByText('District Court Lucknow')).toBeInTheDocument()
    expect(within(page).getByTestId('source-manual')).toBeInTheDocument()
    expect(within(page).getByTestId('master-counts')).toHaveTextContent('1 courts · 1 active · 0 inactive')

    await userEvent.click(within(screen.getByTestId('master-hierarchy')).getByRole('button', { name: /Uttar Pradesh/ }))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/courts/master').some(({ url }) => url.searchParams.get('state') === 'Uttar Pradesh')).toBe(true))
    expect(await within(screen.getByTestId('master-hierarchy')).findByRole('button', { name: /Lucknow/ })).toBeInTheDocument()

    await userEvent.click(within(page).getByRole('button', { name: 'Add court' }))
    const form = await screen.findByTestId('master-court-form')
    await userEvent.type(within(form).getByLabelText('Court name'), 'Family Court Kanpur')
    await userEvent.selectOptions(within(form).getByLabelText('Type of court'), 'other')
    await userEvent.type(within(form).getByLabelText('District'), 'Kanpur Nagar')
    await userEvent.type(within(form).getByLabelText('Pincode'), '208001')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add court' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/courts/master')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/courts/master')[0])).toEqual({
      name: 'Family Court Kanpur',
      type: 'other',
      state: null,
      district: 'Kanpur Nagar',
      city: null,
      complex_name: null,
      establishment_code: null,
      address: null,
      pincode: '208001',
    })
  })

  it('offers to deactivate a court that is in use instead of deleting it', async () => {
    const fetchMock = masterApi(({ method, path }) => {
      if (method === 'DELETE' && path === '/admin/courts/master/c-1') {
        return {
          status: 422,
          body: {
            success: false,
            code: 'court_in_use',
            message: 'This court is in use. Deactivate it instead.',
            meta: { usage: { courtrooms: 3, cause_list_items: 0, board_updates: 12, cases: 2, hearings: 0 } },
          },
        }
      }
      if (method === 'POST' && path === '/admin/courts/master/c-1/status') return ok(court({ is_active: false }))
    })
    renderRoute('/admin/courts?tab=master', owner())

    await userEvent.click(await screen.findByRole('button', { name: 'Actions for District Court Lucknow' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    const inUse = await within(dialog).findByTestId('master-in-use')
    expect(inUse).toHaveTextContent('3 court rooms')
    expect(inUse).toHaveTextContent('12 board reports')
    expect(inUse).toHaveTextContent('2 cases')
    expect(inUse).not.toHaveTextContent('hearing')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate instead' }))

    const status = await screen.findByRole('dialog', { name: 'Deactivate District Court Lucknow?' })
    await userEvent.click(within(status).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/courts/master/c-1/status')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/courts/master/c-1/status')[0])).toEqual({ active: false })
  })

  it('previews a CSV file and imports the new courts', async () => {
    const preview: MasterPreview = {
      uuid: 'cp-1',
      columns: ['name', 'type'],
      counts: { total: 2, new: 1, duplicate: 1, invalid: 0 },
      rows: [
        { line: 2, data: { name: 'Family Court Kanpur', type: 'other' }, outcome: 'new', reasons: [] },
        { line: 3, data: { name: 'District Court Lucknow', type: 'district_court' }, outcome: 'duplicate', reasons: ['This court is already in the directory.'] },
      ],
      expires_at: '2026-12-12T07:00:00+00:00',
      expired: false,
      committed_at: null,
      result: null,
    }
    const fetchMock = masterApi(({ method, path }) => {
      if (method === 'POST' && path === '/admin/courts/master/import-previews') return ok(preview, 201)
      if (method === 'POST' && path === '/admin/courts/master/import-previews/cp-1/commit') return ok({ preview: 'cp-1', created: 1, skipped: 0 }, 201)
    })
    renderRoute('/admin/courts?tab=master', owner())

    await userEvent.click(await screen.findByRole('button', { name: 'Import CSV' }))
    const card = await screen.findByTestId('master-import')
    await userEvent.upload(within(card).getByTestId('master-csv'), new File(['name,type\n'], 'courts.csv', { type: 'text/csv' }))
    await userEvent.click(within(card).getByRole('button', { name: 'Check file' }))
    const result = await within(card).findByTestId('master-preview')
    expect(result).toHaveTextContent('This court is already in the directory.')
    await userEvent.click(within(result).getByRole('button', { name: 'Import 1 court' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/courts/master/import-previews/cp-1/commit')).toHaveLength(1))
    expect(await within(card).findByTestId('master-imported')).toHaveTextContent('1 courts added, 0 skipped.')
  })

  it('hides add, import and row actions from a view-only admin', async () => {
    masterApi(() => undefined)
    renderRoute('/admin/courts?tab=master', adminWith(['courts.view']))
    const page = await screen.findByTestId('courts-master')
    expect(await within(page).findByText('District Court Lucknow')).toBeInTheDocument()
    expect(within(page).queryByRole('button', { name: 'Add court' })).toBeNull()
    expect(within(page).queryByRole('button', { name: 'Import CSV' })).toBeNull()
    expect(within(page).queryByRole('button', { name: 'Actions for District Court Lucknow' })).toBeNull()
  })

  it('stays in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    await i18n.changeLanguage('hi')
    masterApi(() => undefined)
    renderRoute('/admin/courts?tab=master', makeUser(['super_admin'], [], { locale: 'hi' }))
    const page = await screen.findByTestId('courts-master')
    expect(within(page).getByRole('heading', { name: 'Court master data' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Court master data' })).toBeInTheDocument()
  })
})

describe('moderation tab labels', () => {
  it('has a label for every tab in English and Hindi', async () => {
    for (const lng of ['en', 'hi']) {
      for (const tab of ['overview', 'reports', 'appeals', 'posts', 'users', 'history', 'activity', 'guidelines', 'categories']) {
        expect(i18n.exists(`moderation.tabs.${tab}`, { lng, fallbackLng: false }), `${lng}: moderation.tabs.${tab}`).toBe(true)
      }
    }
  })
})
