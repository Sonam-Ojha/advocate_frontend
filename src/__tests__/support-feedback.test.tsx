import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { UserAnnouncement, UserTicketDetail } from '@/features/content/types'
import { notificationHref } from '@/features/notifications/links'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const advocate = makeUser(['advocate'], ['portal.advocate.access'])

const news = (overrides: Partial<UserAnnouncement> = {}): UserAnnouncement => ({
  uuid: 'an-1',
  type: 'maintenance',
  type_label: 'Maintenance',
  priority: 'critical',
  title: 'Planned maintenance',
  body: 'Down on Sunday from 2 to 4.',
  content_locale: 'en',
  starts_at: null,
  ends_at: null,
  published_at: '2026-12-10T10:00:00+00:00',
  requires_acknowledgement: true,
  dismissible: true,
  seen_at: null,
  acknowledged_at: null,
  ...overrides,
})

describe('announcements in the portal', () => {
  it('shows the most important live announcements, marks them seen and records the acknowledgement', async () => {
    const items = [news(), news({ uuid: 'an-2', title: 'New court board', priority: 'normal', requires_acknowledgement: false, seen_at: '2026-12-11T10:00:00+00:00' }), news({ uuid: 'an-3', title: 'Third one', priority: 'low', requires_acknowledgement: false })]
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/announcements') return ok({ items })
      if (method === 'POST' && /^\/announcements\/an-\d\/seen$/.test(path)) return ok(null)
      if (method === 'POST' && path === '/announcements/an-1/acknowledge') return { status: 200, body: { success: true, data: news({ acknowledged_at: 'now' }), message: 'Thank you for confirming.' } }
      if (method === 'POST' && path === '/announcements/an-2/dismiss') return ok(null)
      return undefined
    })
    renderRoute('/advocate/help', advocate)
    const banner = await screen.findByTestId('announcements-banner')
    expect(within(banner).getByText('Planned maintenance')).toBeInTheDocument()
    expect(within(banner).getByText('New court board')).toBeInTheDocument()
    expect(within(banner).queryByText('Third one')).toBeNull()
    expect(within(banner).getByRole('link', { name: 'See all 3 announcements' })).toHaveAttribute('href', '/advocate/announcements')
    // Seen once, only for the one not seen before; it must be acknowledged before it can be dismissed.
    await waitFor(() => expect(calls(fetchMock, 'POST', '/announcements/an-1/seen')).toHaveLength(1))
    expect(calls(fetchMock, 'POST', '/announcements/an-2/seen')).toHaveLength(0)
    const first = within(banner).getAllByTestId('announcement')[0]
    expect(within(first).queryByRole('button', { name: 'Dismiss' })).toBeNull()

    await userEvent.click(within(first).getByRole('button', { name: 'I have read this' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/announcements/an-1/acknowledge')).toHaveLength(1))
    expect(await screen.findByText('Thank you for confirming.')).toBeInTheDocument()

    const second = within(banner).getAllByTestId('announcement')[1]
    await userEvent.click(within(second).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/announcements/an-2/dismiss')).toHaveLength(1))
  })

  it('the help page links to support, feedback, announcements and the published pages', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/announcements') return ok({ items: [] })
      if (method === 'GET' && path === '/pages') return ok({ items: [{ key: 'terms', title: 'Terms of use', content_locale: 'en', requested_locale: 'en', version: 2, published_at: null }] })
      return undefined
    })
    renderRoute('/advocate/help', advocate)
    const card = await screen.findByTestId('support-links')
    expect(within(card).getByRole('link', { name: 'Support' })).toHaveAttribute('href', '/advocate/support')
    expect(within(card).getByRole('link', { name: 'Feedback' })).toHaveAttribute('href', '/advocate/feedback')
    expect(within(card).getByRole('link', { name: 'Announcements' })).toHaveAttribute('href', '/advocate/announcements')
    expect(await within(card).findByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', '/pages/terms')
    expect(screen.queryByTestId('announcements-banner')).toBeNull()
  })
})

const myTicket = (overrides: Partial<UserTicketDetail> = {}): UserTicketDetail => ({
  uuid: 't-1',
  number: 'T-000123',
  category: 'billing',
  subject: 'Invoice is missing',
  status: 'waiting_for_user',
  created_at: '2026-12-11T10:00:00+00:00',
  last_activity_at: '2026-12-11T12:00:00+00:00',
  resolved_at: null,
  closed_at: null,
  can_reply: true,
  can_reopen: false,
  reopen_until: null,
  can_rate: false,
  rating: null,
  messages: [
    { uuid: 'm-1', author: 'you', body: 'I paid but see no invoice.', created_at: '2026-12-11T10:00:00+00:00', attachments: [] },
    { uuid: 'm-2', author: 'support', body: 'Which payment?\n\nPlease send the receipt.', created_at: '2026-12-11T12:00:00+00:00', attachments: [] },
  ],
  ...overrides,
})

const supportOptions = { categories: ['account', 'billing', 'other'], statuses: [], max_files: 3, max_upload_mb: 10, file_types: ['jpg', 'png', 'pdf'], reopen_days: 7 }

describe('support tickets (advocates; clients use the mobile app)', () => {
  it('creates a ticket with an attachment and opens it', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/support/tickets') return ok({ ...paged([]), options: supportOptions })
      if (method === 'GET' && path === '/support/options') return ok(supportOptions)
      if (method === 'POST' && path === '/support/tickets') return { status: 201, body: { success: true, data: myTicket({ status: 'open' }), message: 'Your ticket has been created.' } }
      return undefined
    })
    const { router } = renderRoute('/advocate/support', advocate)
    expect(await screen.findByText('No tickets yet')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('link', { name: 'New ticket' })[0])

    const form = await screen.findByTestId('new-ticket-form')
    await userEvent.selectOptions(within(form).getByLabelText('Topic'), 'billing')
    await userEvent.type(within(form).getByLabelText('Subject'), 'Invoice is missing')
    await userEvent.type(within(form).getByLabelText('Message'), 'I paid but see no invoice.')
    const file = new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' })
    await userEvent.upload(await within(form).findByTestId('file-upload-input'), file)
    expect(within(form).getByText('receipt.pdf')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Create ticket' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/support/tickets')).toHaveLength(1))
    const sent = calls(fetchMock, 'POST', '/support/tickets')[0].init?.body as FormData
    expect(sent).toBeInstanceOf(FormData)
    expect(sent.get('category')).toBe('billing')
    expect(sent.get('subject')).toBe('Invoice is missing')
    expect((sent.getAll('files[]')[0] as File).name).toBe('receipt.pdf')
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/support/t-1'))
  })

  it('shows the conversation as plain text and sends a reply', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/support/tickets/t-1') return ok(myTicket())
      if (method === 'GET' && path === '/support/options') return ok(supportOptions)
      if (method === 'POST' && path === '/support/tickets/t-1/replies') return { status: 201, body: { success: true, data: myTicket(), message: 'Reply sent.' } }
      return undefined
    })
    renderRoute('/advocate/support/t-1', advocate)
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice is missing' })).toBeInTheDocument()
    const messages = screen.getAllByTestId('ticket-message')
    expect(within(messages[1]).getByText('Support team')).toBeInTheDocument()
    // Two paragraphs, text only.
    expect(within(messages[1]).getByText('Which payment?')).toBeInTheDocument()
    expect(within(messages[1]).getByText('Please send the receipt.')).toBeInTheDocument()

    const form = screen.getByTestId('ticket-reply-form')
    await userEvent.type(within(form).getByLabelText('Message'), 'The one from Monday.')
    await userEvent.click(within(form).getByRole('button', { name: 'Send reply' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/support/tickets/t-1/replies')).toHaveLength(1))
    expect((calls(fetchMock, 'POST', '/support/tickets/t-1/replies')[0].init?.body as FormData).get('message')).toBe('The one from Monday.')
  })

  it('reopens a finished ticket and shows a refused reopen in the UI language', async () => {
    const finished = myTicket({ status: 'resolved', can_reply: false, can_reopen: true, reopen_until: '2026-12-18T10:00:00+00:00', can_rate: true })
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/support/tickets/t-1') return ok(finished)
      if (method === 'POST' && path === '/support/tickets/t-1/reopen') return { status: 409, body: { success: false, code: 'ticket_reopen_expired', message: 'raw server text' } }
      return undefined
    })
    renderRoute('/advocate/support/t-1', advocate)
    await screen.findByRole('heading', { level: 1, name: 'Invoice is missing' })
    expect(screen.queryByTestId('ticket-reply-form')).toBeNull()
    expect(screen.getByText(/You can reopen it until/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reopen ticket' }))
    expect(await screen.findByText('The time to reopen this ticket has passed. Please create a new ticket.')).toBeInTheDocument()
  })

  it('rates a finished ticket once', async () => {
    const finished = myTicket({ status: 'closed', can_reply: false, can_rate: true })
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/support/tickets/t-1') return ok(finished)
      if (method === 'POST' && path === '/support/tickets/t-1/rating') {
        return ok({ ...finished, can_rate: false, rating: { score: 4, comment: 'Quick help', rated_at: '2026-12-12T10:00:00+00:00' } })
      }
      return undefined
    })
    renderRoute('/advocate/support/t-1', advocate)
    const form = await screen.findByTestId('ticket-rating-form')
    expect(screen.getByText('It can no longer be reopened. Create a new ticket if you still need help.')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('radio', { name: '4 ★' }))
    await userEvent.type(within(form).getByLabelText('Comment (optional)'), 'Quick help')
    await userEvent.click(within(form).getByRole('button', { name: 'Send rating' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/support/tickets/t-1/rating')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/support/tickets/t-1/rating')[0])).toEqual({ score: 4, comment: 'Quick help' })
    expect(await screen.findByText('Your rating')).toBeInTheDocument()
    expect(screen.queryByTestId('ticket-rating-form')).toBeNull()
  })

  it('renders the support page in Hindi', async () => {
    await i18n.changeLanguage('hi')
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/support/tickets') {
        return ok({ ...paged([{ uuid: 't-1', number: 'T-000123', category: 'billing', subject: 'Invoice', status: 'in_progress', created_at: null, last_activity_at: null, resolved_at: null, closed_at: null }]), options: supportOptions })
      }
      return undefined
    })
    renderRoute('/advocate/support', makeUser(['advocate'], ['portal.advocate.access'], { locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'सहायता' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'नया टिकट' })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'सहायता' })
    expect(within(list).getByText('प्रगति में')).toBeInTheDocument()
  })
})

describe('feedback (advocates; clients send theirs from the mobile app)', () => {
  it('sends feedback and shows the team response', async () => {
    const item = {
      uuid: 'fb-1',
      type: 'feature_request',
      category: 'courts',
      title: 'Show board history',
      description: 'Yesterday’s board would help.',
      status: 'planned',
      is_duplicate: false,
      admin_response: 'Planned for next month.',
      responded_at: '2026-12-12T10:00:00+00:00',
      status_changed_at: null,
      created_at: '2026-12-10T10:00:00+00:00',
      updated_at: null,
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/feedback') return ok({ ...paged([]), options: {} })
      if (method === 'POST' && path === '/feedback') return { status: 201, body: { success: true, data: item, message: 'Thank you for your feedback.' } }
      if (method === 'GET' && path === '/feedback/fb-1') return ok(item)
      return undefined
    })
    const { router } = renderRoute('/advocate/feedback', advocate)
    expect(await screen.findByText('No feedback yet')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('link', { name: 'Send feedback' })[0])

    const form = await screen.findByTestId('feedback-form')
    await userEvent.selectOptions(within(form).getByLabelText('Type'), 'feature_request')
    await userEvent.selectOptions(within(form).getByLabelText('Area'), 'courts')
    await userEvent.type(within(form).getByLabelText('Title'), 'Show board history')
    await userEvent.type(within(form).getByLabelText('Details'), 'Yesterday’s board would help.')
    await userEvent.click(within(form).getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/feedback')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/feedback')[0])).toEqual({ type: 'feature_request', category: 'courts', title: 'Show board history', description: 'Yesterday’s board would help.' })

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/feedback/fb-1'))
    expect(await screen.findByText('Planned for next month.')).toBeInTheDocument()
    expect(screen.getByText('Planned')).toBeInTheDocument()
  })
})

describe('public content pages', () => {
  it('renders the published page as plain text paragraphs', async () => {
    mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/pages/terms' && search.get('locale') === 'en') {
        return ok({ key: 'terms', title: 'Terms of use', body: 'First rule.\n\n<b>Not bold</b>', content_locale: 'en', requested_locale: 'en', version: 2, published_at: '2026-12-01T10:00:00+00:00' })
      }
      return undefined
    })
    renderRoute('/pages/terms')
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of use' })).toBeInTheDocument()
    const page = screen.getByTestId('content-page')
    expect(within(page).getByText('First rule.')).toBeInTheDocument()
    expect(within(page).getByText('<b>Not bold</b>')).toBeInTheDocument()
    expect(page.querySelector('b')).toBeNull()
  })

  it('says so when a page is not published, and treats unknown keys as not found', async () => {
    mockApi(({ path }) => (path === '/pages/faq' ? { status: 404, body: { success: false, code: 'page_not_found', message: 'Not published' } } : undefined))
    renderRoute('/pages/faq')
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not available' })).toBeInTheDocument()
  })
})

describe('public footer', () => {
  it('links to the published information pages only', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/pages'
        ? ok({ items: [{ key: 'privacy', title: 'Privacy policy', content_locale: 'en', requested_locale: 'en', version: 1, published_at: null }] })
        : undefined,
    )
    renderRoute('/')
    const footer = await screen.findByRole('contentinfo')
    expect(await within(footer).findByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/pages/privacy')
    expect(within(footer).queryByRole('link', { name: 'Terms of use' })).toBeNull()
  })
})

describe('notification links (group C)', () => {
  it('maps announcements, tickets and feedback to the right portal', () => {
    expect(notificationHref({ type: 'announcement', announcement: 'a-1' }, 'advocate')).toBe('/advocate/announcements')
    expect(notificationHref({ type: 'support_ticket', ticket: 't-1' }, 'advocate')).toBe('/advocate/support/t-1')
    expect(notificationHref({ type: 'feedback', feedback: 'f-1' }, 'advocate')).toBe('/advocate/feedback/f-1')
    expect(notificationHref({ type: 'admin_support_ticket', ticket: 't-1' }, 'admin')).toBe('/admin/support/t-1')
    expect(notificationHref({ type: 'admin_support_ticket', ticket: 't-1' }, 'advocate')).toBeNull()
    expect(notificationHref({ type: 'support_ticket' }, 'advocate')).toBeNull()
  })
})
