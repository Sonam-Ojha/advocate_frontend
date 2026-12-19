import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import i18n from '@/lib/i18n'
import { mockApi, ok } from '@/test/api'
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

describe('maintenance mode on the website', () => {
  it('replaces portal pages with the maintenance notice from the configuration, in the reader’s language', async () => {
    await i18n.changeLanguage('hi')
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/config') {
        return config({ maintenance: { enabled: true, message: { en: 'Upgrading the servers.', hi: 'सर्वर अपग्रेड हो रहे हैं।' }, ends_at: null } })
      }
      return undefined
    })
    renderRoute('/advocate/support', hindiAdvocate)
    const notice = await screen.findByTestId('maintenance-notice')
    await waitFor(() => expect(notice).toHaveTextContent('सर्वर अपग्रेड हो रहे हैं।'))
  })

  it('shows the notice when a request is refused for maintenance while the page is open', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/config') return config()
      if (method === 'GET' && path === '/support/tickets') {
        return { status: 503, body: { success: false, code: 'maintenance', message: 'Back at 6 pm.', meta: { ends_at: null } } }
      }
      return undefined
    })
    renderRoute('/advocate/support', advocate)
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
    // The website registers advocates only and says nothing about clients.
    expect(screen.queryByTestId('register-client-hint')).toBeNull()
  })

  it('keeps advocate sign-up open when only client registration is closed (that switch is for the mobile app)', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/config' ? config({ registration: { advocates: true, clients: false } }) : undefined))
    renderRoute('/register')
    expect(await screen.findByLabelText('Full name')).toBeInTheDocument()
    expect(screen.queryByTestId('registration-closed')).toBeNull()
    expect(screen.queryByRole('radio', { name: /A client/ })).toBeNull()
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
