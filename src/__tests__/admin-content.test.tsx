import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AdminAnnouncementDetail, AdminFeedbackItem, AdminTicketDetail, CmsPageDetail, CmsPageOverview } from '@/features/admin/content/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const admin = (permissions: string[]) =>
  makeUser(['super_admin'], [], {
    admin: { level: 'admin', role: 'custom', role_name: 'Custom', permissions: ['dashboard.view', ...permissions], session_active: true, reauth_fresh: true },
  })
const owner = makeUser(['super_admin'])

const announcement = (overrides: Partial<AdminAnnouncementDetail> = {}): AdminAnnouncementDetail => ({
  uuid: 'an-1',
  type: 'maintenance',
  priority: 'high',
  status: 'draft',
  state: 'draft',
  title_en: 'Planned maintenance',
  title_hi: null,
  body_en: 'The service will be down on Sunday.',
  body_hi: null,
  audience: { roles: ['advocate', 'client'], plans: [], verified_only: false },
  starts_at: null,
  ends_at: null,
  requires_acknowledgement: false,
  dismissible: true,
  notify: false,
  placement: 'card',
  link_url: null,
  link_label_en: null,
  link_label_hi: null,
  notification_queued_at: null,
  published_at: null,
  published_by: null,
  archived_at: null,
  created_by: { uuid: 'u-1', name: 'Owner' },
  created_at: '2026-12-10T10:00:00+00:00',
  updated_at: '2026-12-10T10:00:00+00:00',
  stats: { audience_estimate: 12, seen: 0, acknowledged: 0, dismissed: 0 },
  ...overrides,
})

const options = { types: [], priorities: [], statuses: [], roles: ['advocate', 'client'] }

describe('console: announcements', () => {
  it('lists announcements and creates a draft with the chosen audience', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/announcements') return ok({ ...paged([announcement()]), options })
      if (method === 'POST' && path === '/admin/announcements') return ok(announcement({ uuid: 'an-2', title_en: 'New feature' }), 201)
      if (method === 'GET' && path === '/admin/announcements/an-2') return ok(announcement({ uuid: 'an-2', title_en: 'New feature' }))
      return undefined
    })
    const { router } = renderRoute('/admin/announcements', owner)
    expect(await screen.findByRole('link', { name: 'Planned maintenance' })).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Draft')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: 'New announcement' }))
    const form = await screen.findByTestId('announcement-form')
    await userEvent.selectOptions(within(form).getByLabelText('Type'), 'feature')
    await userEvent.type(within(form).getByLabelText(/Title \(English\)/), 'New feature')
    await userEvent.type(within(form).getByLabelText(/Message \(English\)/), 'Court tracker now shows boards.')
    await userEvent.click(within(form).getByLabelText('Clients'))
    await userEvent.click(within(form).getByLabelText('Only verified advocates'))
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/announcements')).toHaveLength(1))
    const body = bodyOf(calls(fetchMock, 'POST', '/admin/announcements')[0])
    expect(body).toMatchObject({ type: 'feature', title_en: 'New feature', audience_roles: ['advocate'], verified_only: true, title_hi: null, starts_at: null })
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/announcements/an-2'))
  })

  it('previews in both languages and publishes a draft', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/announcements/an-1') return ok(announcement())
      if (method === 'GET' && path === '/admin/announcements/an-1/preview') {
        const user = { uuid: 'an-1', type: 'maintenance', type_label: 'Maintenance', priority: 'high', title: 'Planned maintenance', body: 'Down on Sunday.', content_locale: 'en' }
        return ok({ state: 'draft', locales: { en: user, hi: user }, audience_estimate: 12 })
      }
      if (method === 'POST' && path === '/admin/announcements/an-1/publish') return { status: 200, body: { success: true, data: announcement({ status: 'published', state: 'active' }), message: 'Announcement published.' } }
      return undefined
    })
    renderRoute('/admin/announcements/an-1', owner)
    expect(await screen.findByRole('heading', { level: 1, name: 'Planned maintenance' })).toBeInTheDocument()
    expect(within(screen.getByTestId('announcement-stats')).getByText('12')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Preview' }))
    const preview = await screen.findByTestId('announcement-preview')
    expect(within(preview).getByText('Reaches about 12 people now.')).toBeInTheDocument()
    await userEvent.click(within(preview).getByRole('tab', { name: 'Hindi' }))
    expect(within(preview).getByText('Readers who use Hindi will see the English text.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('dialog', { name: 'Publish this announcement?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/announcements/an-1/publish')).toHaveLength(1))
    expect(await screen.findByText('Announcement published.')).toBeInTheDocument()
  })

  it('hides create, publish and delete from a view-only role and disables the form', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/announcements') return ok({ ...paged([announcement()]), options })
      if (method === 'GET' && path === '/admin/announcements/an-1') return ok(announcement())
      return undefined
    })
    renderRoute('/admin/announcements', admin(['announcements.view']))
    expect(await screen.findByRole('link', { name: 'Planned maintenance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'New announcement' })).toBeNull()

    await userEvent.click(screen.getByRole('link', { name: 'Planned maintenance' }))
    await screen.findByRole('heading', { level: 1, name: 'Planned maintenance' })
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete draft' })).toBeNull()
    expect(screen.getByLabelText(/Title \(English\)/)).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
  })

  it('shows a refused deletion as a translated error', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/announcements/an-1') return ok(announcement())
      if (method === 'DELETE' && path === '/admin/announcements/an-1') {
        return { status: 409, body: { success: false, code: 'announcement_not_draft', message: 'server text' } }
      }
      return undefined
    })
    renderRoute('/admin/announcements/an-1', owner)
    await userEvent.click(await screen.findByRole('button', { name: 'Delete draft' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this draft?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete draft' }))
    expect(await screen.findByText('Only a draft can be published or deleted. Archive a published announcement instead.')).toBeInTheDocument()
  })
})

const ticket = (overrides: Partial<AdminTicketDetail> = {}): AdminTicketDetail => ({
  uuid: 't-1',
  number: 'T-000123',
  category: 'billing',
  subject: 'Invoice is missing',
  status: 'open',
  created_at: '2026-12-11T10:00:00+00:00',
  last_activity_at: '2026-12-11T10:00:00+00:00',
  resolved_at: null,
  closed_at: null,
  priority: 'normal',
  requester: { uuid: 'u-9', name: 'Meera Iyer', email: 'meera@example.test', role: 'advocate' },
  assignee: null,
  assigned_at: null,
  first_response_at: null,
  rating: null,
  messages: [
    { uuid: 'm-1', internal: false, author_kind: 'user', author: { uuid: 'u-9', name: 'Meera Iyer' }, body: 'I paid but see no invoice.', created_at: '2026-12-11T10:00:00+00:00', attachments: [{ uuid: 'f-1', name: 'receipt.pdf', mime_type: 'application/pdf', size_bytes: 2048, kind: 'document' }] },
    { uuid: 'm-2', internal: true, author_kind: 'admin', author: { uuid: 'u-1', name: 'Owner' }, body: 'Check the gateway log.', created_at: '2026-12-11T11:00:00+00:00', attachments: [] },
  ],
  events: [{ uuid: 'e-1', type: 'created', actor_kind: 'user', actor: { uuid: 'u-9', name: 'Meera Iyer' }, properties: { category: 'billing' }, created_at: '2026-12-11T10:00:00+00:00' }],
  ...overrides,
})

const supportOptions = { categories: [], statuses: [], priorities: [], assignees: [{ uuid: 'u-2', name: 'Ravi Support' }] }

describe('console: support tickets', () => {
  it('shows real statistics and filters the queue', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/support/statistics') {
        const figures = { created: 7, open: 3, resolved: 4, average_first_response_seconds: 5400, average_resolution_seconds: null }
        return ok({ from: '2026-11-13', to: '2026-12-12', timezone: 'Asia/Kolkata', open_now: 5, unassigned_now: 2, totals: figures, by_category: [] })
      }
      if (method === 'GET' && path === '/admin/support/tickets') return ok({ ...paged([ticket()]), options: supportOptions })
      return undefined
    })
    renderRoute('/admin/support', owner)
    const stats = await screen.findByTestId('support-statistics')
    expect(within(stats).getByText('5')).toBeInTheDocument()
    expect(within(stats).getByText('1 h 30 min')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Invoice is missing' })).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/admin/support/tickets')[0].url.searchParams.get('status')).toBe('unfinished')

    await userEvent.click(screen.getByLabelText('Only unassigned'))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/support/tickets').at(-1)!.url.searchParams.get('unassigned')).toBe('1'))
  })

  it('shows internal notes, replies, adds a note and assigns the ticket', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/support/tickets/t-1') return ok(ticket())
      if (method === 'GET' && path === '/admin/support/options') return ok(supportOptions)
      if (method === 'POST' && path === '/admin/support/tickets/t-1/replies') return ok(ticket(), 201)
      if (method === 'POST' && path === '/admin/support/tickets/t-1/notes') return ok(ticket(), 201)
      if (method === 'POST' && path === '/admin/support/tickets/t-1/assign') return ok(ticket({ assignee: { uuid: 'u-2', name: 'Ravi Support' } }))
      return undefined
    })
    renderRoute('/admin/support/t-1', owner)
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice is missing' })).toBeInTheDocument()
    const note = screen.getByTestId('internal-note')
    expect(within(note).getByText('Check the gateway log.')).toBeInTheDocument()
    expect(within(note).getByText('Internal note')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download receipt.pdf' })).toBeInTheDocument()
    expect(within(screen.getByTestId('ticket-history')).getByText('Ticket created (Subscription and payments)')).toBeInTheDocument()

    const form = screen.getByTestId('admin-reply-form')
    await userEvent.type(within(form).getByLabelText('Reply to the requester'), 'We are checking.')
    await userEvent.click(within(form).getByLabelText("Wait for the requester's answer"))
    await userEvent.click(within(form).getByRole('button', { name: 'Send reply' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/support/tickets/t-1/replies')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/support/tickets/t-1/replies')[0])).toEqual({ message: 'We are checking.', waiting_for_user: true })

    await userEvent.click(within(form).getByRole('radio', { name: 'Internal note' }))
    await userEvent.type(within(form).getByLabelText('Internal note'), 'Gateway delayed.')
    await userEvent.click(within(form).getByRole('button', { name: 'Add note' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/support/tickets/t-1/notes')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/support/tickets/t-1/notes')[0])).toEqual({ note: 'Gateway delayed.' })

    await waitFor(() => expect(screen.getByRole('option', { name: 'Ravi Support' })).toBeInTheDocument())
    await userEvent.selectOptions(screen.getByLabelText('Assigned to'), 'u-2')
    await userEvent.click(screen.getByRole('button', { name: 'Save assignment' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/support/tickets/t-1/assign')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/support/tickets/t-1/assign')[0])).toEqual({ assignee: 'u-2' })
  })

  it('a view-only admin reads the ticket but gets no reply or management controls', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/support/tickets/t-1' ? ok(ticket()) : undefined))
    renderRoute('/admin/support/t-1', admin(['support.view']))
    await screen.findByRole('heading', { level: 1, name: 'Invoice is missing' })
    expect(screen.queryByTestId('admin-reply-form')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save status' })).toBeNull()
  })
})

const feedbackItem = (overrides: Partial<AdminFeedbackItem> = {}): AdminFeedbackItem => ({
  uuid: 'fb-1',
  type: 'feature_request',
  category: 'courts',
  title: 'Show board history',
  description: 'I would like yesterday’s board.',
  status: 'new',
  is_duplicate: false,
  admin_response: null,
  responded_at: null,
  status_changed_at: null,
  created_at: '2026-12-10T10:00:00+00:00',
  updated_at: '2026-12-10T10:00:00+00:00',
  priority: 'normal',
  internal_note: null,
  duplicate_of: null,
  duplicates_count: 0,
  requester: { uuid: 'u-9', name: 'Meera Iyer', email: 'meera@example.test', role: 'advocate' },
  events: [{ uuid: 'e-1', type: 'created', actor: { uuid: 'u-9', name: 'Meera Iyer' }, properties: {}, created_at: '2026-12-10T10:00:00+00:00' }],
  ...overrides,
})

describe('console: feedback', () => {
  it('saves only the changed fields and marks a duplicate', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/admin/feedback/fb-1') return ok(feedbackItem())
      if (method === 'PATCH' && path === '/admin/feedback/fb-1') return ok(feedbackItem({ status: 'planned' }))
      if (method === 'GET' && path === '/admin/feedback' && search.get('search') === 'board') {
        return ok({ ...paged([feedbackItem(), feedbackItem({ uuid: 'fb-0', title: 'Board archive' })]), options: {} })
      }
      if (method === 'POST' && path === '/admin/feedback/fb-1/duplicate') return ok(feedbackItem({ duplicate_of: { uuid: 'fb-0', title: 'Board archive' } }))
      return undefined
    })
    renderRoute('/admin/feedback/fb-1', owner)
    await screen.findByRole('heading', { level: 1, name: 'Show board history' })
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    const form = screen.getByTestId('feedback-admin-form')
    await userEvent.selectOptions(within(form).getByLabelText('Status'), 'planned')
    await userEvent.type(within(form).getByLabelText('Response to the sender'), 'Planned for next month.')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/feedback/fb-1')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/feedback/fb-1')[0])).toEqual({ status: 'planned', admin_response: 'Planned for next month.' })

    await userEvent.click(screen.getByRole('button', { name: 'Mark as duplicate' }))
    const picker = await screen.findByTestId('duplicate-picker')
    await userEvent.type(within(picker).getByRole('searchbox'), 'board')
    const option = await within(picker).findByText('Board archive')
    // The item itself is never offered.
    expect(within(picker).queryByText('Show board history')).toBeNull()
    await userEvent.click(within(option.closest('li')!).getByRole('button', { name: 'Choose' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/feedback/fb-1/duplicate')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/feedback/fb-1/duplicate')[0])).toEqual({ duplicate_of: 'fb-0' })
  })
})

const cmsVersion = (overrides = {}) => ({
  uuid: 'v-2',
  key: 'terms' as const,
  version: 2,
  status: 'published' as const,
  title_en: 'Terms of use',
  title_hi: null,
  has_hindi: false,
  change_note: 'Clarified refunds',
  based_on_version: null,
  created_by: { uuid: 'u-1', name: 'Owner' },
  updated_by: null,
  published_by: { uuid: 'u-1', name: 'Owner' },
  published_at: '2026-12-01T10:00:00+00:00',
  archived_at: null,
  created_at: '2026-12-01T09:00:00+00:00',
  updated_at: '2026-12-01T10:00:00+00:00',
  body_en: 'First paragraph.\n\nSecond paragraph.',
  body_hi: null,
  ...overrides,
})

describe('console: content pages', () => {
  it('lists the pages with their published version and draft', async () => {
    const items: CmsPageOverview[] = [
      { key: 'terms', is_policy: true, published: cmsVersion(), draft: null, versions: 2 },
      { key: 'faq', is_policy: false, published: null, draft: cmsVersion({ uuid: 'v-9', key: 'faq', status: 'draft', version: 1 }), versions: 1 },
    ]
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/cms/pages' ? ok({ items }) : undefined))
    renderRoute('/admin/pages', owner)
    expect(await screen.findByRole('link', { name: 'Terms of use' })).toBeInTheDocument()
    expect(screen.getByText('Policy page')).toBeInTheDocument()
    expect(screen.getByText('Not published')).toBeInTheDocument()
  })

  it('saves a draft and explains a refused copy in the UI language', async () => {
    const detail: CmsPageDetail = {
      key: 'terms',
      is_policy: true,
      published: cmsVersion(),
      draft: cmsVersion({ uuid: 'v-3', version: 3, status: 'draft', published_at: null, published_by: null, change_note: null }),
      versions: [cmsVersion({ uuid: 'v-3', version: 3, status: 'draft' }), cmsVersion(), cmsVersion({ uuid: 'v-1', version: 1, status: 'archived' })],
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/cms/pages/terms') return ok(detail)
      if (method === 'PUT' && path === '/admin/cms/pages/terms/draft') return ok(detail.draft)
      if (method === 'POST' && path === '/admin/cms/versions/v-1/copy') return { status: 409, body: { success: false, code: 'cms_draft_exists', message: 'raw' } }
      return undefined
    })
    renderRoute('/admin/pages/terms', owner)
    await screen.findByRole('heading', { level: 1, name: 'Terms of use' })
    expect(screen.getByText('Draft: version 3')).toBeInTheDocument()

    const form = screen.getByTestId('page-draft-form')
    await userEvent.type(within(form).getByLabelText('Change note (optional)'), 'Refund window')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/cms/pages/terms/draft')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/cms/pages/terms/draft')[0])).toMatchObject({ title_en: 'Terms of use', change_note: 'Refund window', title_hi: null })

    await userEvent.click(screen.getByRole('button', { name: 'Copy version 1 to a new draft' }))
    expect(await screen.findByText('This page already has a draft. Publish or discard it before copying another version.')).toBeInTheDocument()
  })

  it('publishing needs cms.approve; editing needs cms.edit', async () => {
    const detail: CmsPageDetail = { key: 'faq', is_policy: false, published: null, draft: cmsVersion({ key: 'faq', status: 'draft' }), versions: [] }
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/cms/pages/faq' ? ok(detail) : undefined))
    renderRoute('/admin/pages/faq', admin(['cms.view', 'cms.edit']))
    await screen.findByRole('heading', { level: 1, name: 'FAQ' })
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Discard draft' })).toBeInTheDocument()
    expect(screen.getByTestId('page-draft-form')).toBeInTheDocument()
  })
})
