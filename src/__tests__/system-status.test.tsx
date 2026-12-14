import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockFetchRoutes, renderRoute } from '@/test/utils'

const config = {
  success: true,
  data: {
    branding: { app_name: 'Acme Legal', company_name: 'Acme Corp', support_email: null, website_url: null, logo_url: null },
    localization: { default_locale: 'en', fallback_locale: 'en', supported_locales: [] },
    auth: { email_password_enabled: true, mobile_otp_enabled: true, advocate_self_registration: true, advocate_verification_required: false },
    features: {},
    api: { version: 'v1', supported_versions: ['v1'] },
  },
}

describe('home page system status and runtime branding', () => {
  it('shows live check results and API-provided branding', async () => {
    mockFetchRoutes({
      '/config': { body: config },
      '/health': {
        status: 503,
        body: {
          success: true,
          data: {
            status: 'degraded',
            version: 'v1',
            checks: { database: { status: 'error' }, cache: { status: 'ok' }, redis: { status: 'not_configured' } },
            timestamp: '2026-12-08T00:00:00Z',
          },
        },
      },
    })

    renderRoute('/')

    expect(await screen.findByTestId('status-database')).toHaveTextContent('Error')
    expect(screen.getByTestId('status-cache')).toHaveTextContent('OK')
    expect(screen.getByTestId('status-redis')).toHaveTextContent('Not configured')
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Legal' })).toBeInTheDocument()
    expect(document.title).toBe('Acme Legal')
  })

  it('says so when the API cannot be reached', async () => {
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached')
  })
})
