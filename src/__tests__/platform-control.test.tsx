import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { UserAnnouncement } from '@/features/content/types'
import type { BoardItem } from '@/features/featureBoard/types'
import i18n from '@/lib/i18n'
import { calls, mockApi, ok } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const advocate = makeUser(['advocate'], ['portal.advocate.access'])
const hindiAdvocate = makeUser(['advocate'], ['portal.advocate.access'], { locale: 'hi' })

const config = (app: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
  ok({
    branding: { app_name: 'Workspace', company_name: 'Company', support_email: null, website_url: null, logo_url: null },
    auth: { email_password_enabled: true, mobile_otp_enabled: true, advocate_self_registration: true },
    app: {
      maintenance: { enabled: false, message: { en: null, hi: null }, ends_at: null },
      versions: {},
      registration: { advocates: true, clients: true },
      support: { email: null, phone: null, whatsapp: null, hours: { en: null, hi: null } },
      ...app,
    },
    ...extra,
  })

const item = (overrides: Partial<BoardItem> = {}): BoardItem => ({
  uuid: 'fr-1',
  title: 'Hearing reminders on WhatsApp',
  description: 'Get your hearing reminders as WhatsApp messages.',
  status: 'open',
  coming_soon: false,
  expected: null,
  votes: 4,
  voted: false,
  votable: true,
  released_at: null,
  ...overrides,
})

describe('advocate feature board', () => {
  it('lists coming-soon items and requests, and votes and takes a vote back', async () => {
    let voted = false
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/feature-board') {
        return ok({
          items: [item({ voted, votes: voted ? 5 : 4 })],
          pagination: { page: Number(search.get('page') ?? 1), per_page: 20, total: 1, last_page: 1 },
          coming_soon: [item({ uuid: 'fr-2', title: 'Case diary export', status: 'planned', coming_soon: true, expected: '2027-03', votable: false })],
          feature_labels: {},
        })
      }
      if (method === 'POST' && path === '/feature-board/fr-1/vote') {
        voted = true
        return ok(item({ voted: true, votes: 5 }))
      }
      if (method === 'DELETE' && path === '/feature-board/fr-1/vote') {
        voted = false
        return ok(item())
      }
      return undefined
    })
    renderRoute('/advocate/feature-board', advocate)
    const soon = await screen.findByTestId('coming-soon')
    expect(soon).toHaveTextContent('Case diary export')
    expect(soon).toHaveTextContent('Expected March 2027')

    const list = screen.getByRole('list', { name: 'Feature requests' })
    const request = within(list).getByTestId('board-item')
    expect(within(request).getByTestId('votes')).toHaveTextContent('4 votes')
    await userEvent.click(within(request).getByRole('button', { name: 'Vote for Hearing reminders on WhatsApp' }))
    await waitFor(() => expect(within(request).getByTestId('votes')).toHaveTextContent('5 votes'))
    expect(calls(fetchMock, 'POST', '/feature-board/fr-1/vote')).toHaveLength(1)

    const undo = within(request).getByRole('button', { name: 'Remove your vote for Hearing reminders on WhatsApp' })
    expect(undo).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(undo)
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/feature-board/fr-1/vote')).toHaveLength(1))
  })

  it('asks for sorted, filtered pages and reads in Hindi', async () => {
    await i18n.changeLanguage('hi')
    const fetchMock = mockApi(({ method, path }) =>
      method === 'GET' && path === '/feature-board' ? ok({ items: [], pagination: { page: 1, per_page: 20, total: 0, last_page: 1 }, coming_soon: [], feature_labels: {} }) : undefined,
    )
    renderRoute('/advocate/feature-board', hindiAdvocate)
    expect(await screen.findByText('अभी यहाँ कुछ नहीं है')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('स्थिति'), 'planned')
    await userEvent.selectOptions(screen.getByLabelText('क्रम'), 'new')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/feature-board').at(-1)
      expect(last?.url.searchParams.get('status')).toBe('planned')
      expect(last?.url.searchParams.get('sort')).toBe('new')
    })
  })
})

describe('maintenance mode on the website', () => {
  it('replaces portal pages with the maintenance notice from the configuration, in the reader’s language', async () => {
    await i18n.changeLanguage('hi')
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/config') {
        return config({ maintenance: { enabled: true, message: { en: 'Upgrading the servers.', hi: 'सर्वर अपग्रेड हो रहे हैं।' }, ends_at: null } })
      }
      return undefined
    })
    renderRoute('/advocate/feature-board', hindiAdvocate)
    const notice = await screen.findByTestId('maintenance-notice')
    await waitFor(() => expect(notice).toHaveTextContent('सर्वर अपग्रेड हो रहे हैं।'))
    expect(screen.queryByTestId('feature-board')).toBeNull()
  })

  it('shows the notice when a request is refused for maintenance while the page is open', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/config') return config()
      if (method === 'GET' && path === '/feature-board') {
        return { status: 503, body: { success: false, code: 'maintenance', message: 'Back at 6 pm.', meta: { ends_at: null } } }
      }
      return undefined
    })
    renderRoute('/advocate/feature-board', advocate)
    const notice = await screen.findByTestId('maintenance-notice')
    expect(notice).toHaveTextContent('Back at 6 pm.')
    expect(notice).toHaveTextContent('Your data is safe.')
  })

  it('never blocks the Super Admin console', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/config') return config({ maintenance: { enabled: true, message: { en: 'Down', hi: null }, ends_at: null } })
      return undefined
    })
    renderRoute('/admin', makeUser(['super_admin']))
    await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(screen.queryByTestId('maintenance-notice')).toBeNull()
  })
})

describe('registration switches and coming-soon labels', () => {
  it('closes the register page when the console closed advocate sign-up', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/config' ? config({ registration: { advocates: false, clients: true } }) : undefined))
    renderRoute('/register')
    expect(await screen.findByTestId('registration-closed')).toHaveTextContent('New advocate accounts cannot be created right now.')
    expect(screen.queryByRole('button', { name: /Create account/ })).toBeNull()
    // The website registers advocates only (KNOWN_ISSUES #190); clients are pointed to the app.
    expect(screen.getByTestId('register-client-hint')).toBeInTheDocument()
  })

  it('keeps advocate sign-up open when only client registration is closed (that switch is for the mobile app)', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/config' ? config({ registration: { advocates: true, clients: false } }) : undefined))
    renderRoute('/register')
    expect(await screen.findByLabelText('Full name')).toBeInTheDocument()
    expect(screen.queryByTestId('registration-closed')).toBeNull()
    expect(screen.queryByRole('radio', { name: /A client/ })).toBeNull()
  })

  it('sends an invited client from the register page to the mobile app, whatever the switches', async () => {
    const fetchMock = mockApi(({ method, path }) => (method === 'GET' && path === '/config' ? config({ registration: { advocates: false, clients: false } }) : undefined))
    renderRoute('/register?role=client&invitation=Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56Qr78St90Uv12Wx34&redirect=%2Fclient%2Fcases')
    const notice = await screen.findByTestId('client-register-notice')
    expect(notice).toHaveTextContent('Clients register in the mobile app')
    expect(notice).toHaveTextContent('paste it in the "Invitation link" field')
    expect(screen.queryByLabelText('Full name')).toBeNull()
    expect(screen.queryByTestId('registration-closed')).toBeNull()
    expect(calls(fetchMock, 'POST', '/auth/register/email')).toHaveLength(0)
  })

  it('adds the console’s coming-soon label to a switched-off feature', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/config' ? config({}, { feature_labels: { en: { community: 'Coming in January' }, hi: {} } }) : undefined,
    )
    renderRoute('/advocate/community', makeUser(['advocate'], ['portal.advocate.access'], { features: { community: { enabled: false, reason: 'disabled' } } }))
    const notice = await screen.findByTestId('feature-unavailable')
    expect(await within(notice).findByTestId('coming-soon')).toHaveTextContent('Coming soon: Coming in January')
  })
})

describe('announcement placements', () => {
  const news = (overrides: Partial<UserAnnouncement> = {}): UserAnnouncement => ({
    uuid: 'an-1',
    type: 'promotion',
    type_label: 'Promotion',
    priority: 'normal',
    title: 'Try the court tracker',
    body: 'Follow your court board live.',
    content_locale: 'en',
    starts_at: null,
    ends_at: null,
    published_at: '2026-12-10T10:00:00+00:00',
    requires_acknowledgement: false,
    dismissible: true,
    seen_at: null,
    acknowledged_at: null,
    placement: 'popup',
    link: { url: 'https://example.test/court-tracker', label: 'Learn more' },
    ...overrides,
  })

  it('opens an unseen popup once, with a safe outside link, and marks it seen when closed', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/announcements') return ok({ items: [news()] })
      if (method === 'POST' && path === '/announcements/an-1/seen') return ok(null)
      return undefined
    })
    renderRoute('/advocate/feature-board', advocate)
    const popup = await screen.findByTestId('announcement-popup')
    const link = within(popup).getByTestId('announcement-link')
    expect(link).toHaveAttribute('href', 'https://example.test/court-tracker')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByTestId('announcements-banner')).toBeNull()
    await userEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Close' })[0])
    await waitFor(() => expect(calls(fetchMock, 'POST', '/announcements/an-1/seen')).toHaveLength(1))
  })

  it('drops a link that is not https', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/announcements') return ok({ items: [news({ placement: 'card', link: { url: 'javascript:alert(1)', label: 'Open' } })] })
      if (method === 'POST' && path === '/announcements/an-1/seen') return ok(null)
      return undefined
    })
    renderRoute('/advocate/feature-board', advocate)
    const banner = await screen.findByTestId('announcements-banner')
    expect(banner).toHaveTextContent('Try the court tracker')
    expect(within(banner).queryByTestId('announcement-link')).toBeNull()
  })
})
