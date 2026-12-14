import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { CourtOverview, CourtProvider, CourtReporterRow } from '@/features/courts/admin/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeCourtStatus, makeUpdate, roomRef } from '@/test/courtFixtures'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const admin = () => makeUser(['super_admin'], ['portal.admin.access', 'admin.courts.manage'], { name: 'Platform Admin' })

const overview: CourtOverview = {
  feature_enabled: true,
  today: '2026-12-10',
  provider: null,
  directory: { courts: 4, courtrooms: 9, inactive_courts: 1 },
  board: { reports_today: 12, rooms_today: 3, reporters_today: 2, reports_30_days: 80 },
  reporters: { approved: 1, blocked: 1 },
  tracking: { cases_with_court_record: 6, cause_list_entries_today: 5 },
  provider_requests_30_days: { succeeded: 0, failed: 0 },
  official: makeCourtStatus().official,
}

const provider = (overrides: Partial<CourtProvider> = {}): CourtProvider => ({
  key: 'authorized_api',
  label: 'Authorized court data API',
  source: 'official',
  sandbox: false,
  enabled: false,
  configured: false,
  usable: false,
  has_base_url: true,
  base_url: null,
  effective_base_url: null,
  default_base_url: null,
  needs_api_key: true,
  has_api_key: false,
  api_key_source: null,
  timeout_seconds: null,
  effective_timeout_seconds: 15,
  last_tested_at: null,
  last_test_status: null,
  last_test_error: null,
  updated_at: null,
  ...overrides,
})

const sandbox = () =>
  provider({ key: 'mock', label: 'Development sandbox', source: 'sandbox', sandbox: true, has_base_url: false, needs_api_key: false, configured: true })

describe('super admin: court tracker console', () => {
  it('shows counts and says plainly that no provider is connected', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/courts/overview' ? ok(overview) : undefined))
    renderRoute('/admin/courts', admin())

    expect(await screen.findByRole('heading', { level: 1, name: 'Court tracker' })).toBeInTheDocument()
    const page = within(await screen.findByTestId('courts-overview'))
    expect(page.getByText('No court data provider is connected')).toBeInTheDocument()
    expect(page.getByText('12')).toBeInTheDocument()
    expect(page.getByText('80 reports in 30 days')).toBeInTheDocument()
    expect(page.getByText('9 court rooms · 1 courts switched off')).toBeInTheDocument()
    expect(page.getByText('SMS: ECOURTS <CNR> to 9766899899')).toBeInTheDocument()
  })

  it('keeps the overview in English when the person reads the site in Hindi', async () => {
    // Phase 18 (D1): the console is English-only, whatever language the person chose for the rest of the site.
    await i18n.changeLanguage('hi')
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/courts/overview' ? ok(overview) : undefined))
    renderRoute('/admin/courts', makeUser(['super_admin'], ['portal.admin.access', 'admin.courts.manage'], { locale: 'hi' }))

    const page = within(await screen.findByTestId('courts-overview'))
    expect(page.getByText('No court data provider is connected')).toBeInTheDocument()
    expect(page.getByText('80 reports in 30 days')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Data providers' })).toBeInTheDocument()
  })

  it('saves a provider with a write-only key and tests the connection', async () => {
    let current = provider()
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/courts/providers') return ok({ active: current.usable ? current.key : null, providers: [current, sandbox()] })
      if (method === 'PATCH' && path === '/admin/courts/providers/authorized_api') {
        const sent = body as { base_url: string }
        current = provider({
          enabled: true,
          configured: true,
          usable: true,
          base_url: sent.base_url,
          effective_base_url: sent.base_url,
          has_api_key: true,
          api_key_source: 'database',
        })
        return ok(current)
      }
      if (method === 'POST' && path === '/admin/courts/providers/authorized_api/test') {
        return ok({ ok: false, error_code: 'unauthorized', latency_ms: 120, provider: current })
      }
    })
    renderRoute('/admin/courts?tab=providers', admin())

    expect(await screen.findByText('No provider is in use: advocates enter court data by hand.')).toBeInTheDocument()
    expect(screen.getByText(/Do not connect a service that scrapes court websites or works around a CAPTCHA/)).toBeInTheDocument()
    const card = within(await screen.findByTestId('provider-authorized_api'))
    expect(card.getByRole('button', { name: 'Test connection' })).toBeDisabled()
    const key = card.getByLabelText('Access key')
    expect(key).toHaveAttribute('type', 'password')
    expect(key).toHaveValue('')

    await userEvent.click(card.getByLabelText('Use this provider'))
    await userEvent.type(card.getByLabelText('Service address'), 'https://courts.example.test/v1')
    await userEvent.type(key, 'test-key-123')
    await userEvent.click(card.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/courts/providers/authorized_api')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/courts/providers/authorized_api')[0])).toEqual({
      enabled: true,
      timeout_seconds: null,
      base_url: 'https://courts.example.test/v1',
      api_key: 'test-key-123',
    })
    expect(await card.findByText('Provider saved.')).toBeInTheDocument()
    // The key is never shown again.
    expect(await card.findByLabelText('Replace access key')).toHaveValue('')
    expect(card.getByText('A key is saved (hidden). Type a new one to replace it.')).toBeInTheDocument()
    expect(await card.findByText('In use')).toBeInTheDocument()

    await userEvent.click(card.getByRole('button', { name: 'Test connection' }))
    expect(await card.findByText('Connection failed: The court data service refused the access key.')).toBeInTheDocument()

    expect(within(screen.getByTestId('provider-mock')).getByText(/every record it returns is invented/)).toBeInTheDocument()
  })

  it('blocks a reporter with a reason and removes a board report', async () => {
    const row = (overrides: Partial<CourtReporterRow> = {}): CourtReporterRow => ({
      uuid: 'user-2',
      name: 'Meera Nair',
      email: 'meera@example.test',
      phone: '+910000000002',
      decision: null,
      state: 'allowed',
      reports: 7,
      last_report_at: '2026-12-10T05:25:00+00:00',
      ...overrides,
    })
    let current = row()
    let updates = [{ ...makeUpdate(), board_date: '2026-12-10', courtroom: roomRef }]
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/courts/reporters') return ok({ ...paged([current]), reporting_mode: 'all' })
      if (method === 'PUT' && path === '/admin/courts/reporters/user-2') {
        const sent = body as { reason: string }
        current = row({
          state: 'blocked',
          decision: { status: 'blocked', reason: sent.reason, decided_by: { uuid: 'admin', name: 'Platform Admin' }, decided_at: '2026-12-10T06:00:00+00:00' },
        })
        return ok(current)
      }
      if (method === 'GET' && path === '/admin/courts/updates') return ok(paged(updates))
      if (method === 'DELETE' && path === '/admin/courts/updates/update-1') {
        updates = []
        return ok(null)
      }
    })
    const { router } = renderRoute('/admin/courts?tab=reporters', admin())

    expect(await screen.findByText('Every advocate may report on the live board unless blocked here.')).toBeInTheDocument()
    const reporter = within(await screen.findByTestId('reporter-row'))
    expect(reporter.getByText(/7 reports/)).toBeInTheDocument()
    await userEvent.click(reporter.getByRole('button', { name: 'Block' }))
    expect(reporter.getByRole('button', { name: 'Block' })).toBeDisabled()
    await userEvent.type(reporter.getByLabelText('Reason for blocking'), 'Repeated wrong item numbers')
    await userEvent.click(reporter.getByRole('button', { name: 'Block' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/courts/reporters/user-2')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/courts/reporters/user-2')[0])).toEqual({ status: 'blocked', reason: 'Repeated wrong item numbers' })
    expect(await screen.findByText('Cannot report')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Board reports' }))
    expect(router.state.location.search).toBe('?tab=reports')
    const report = within(await screen.findByTestId('report-row'))
    expect(report.getByText('Item 12')).toBeInTheDocument()
    expect(report.getByTestId('source-community')).toBeInTheDocument()
    await userEvent.click(report.getByRole('button', { name: 'Remove' }))
    await userEvent.click(await report.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/admin/courts/updates/update-1')).toHaveLength(1))
    expect(await screen.findByText('No advocate has reported on the live board yet.')).toBeInTheDocument()
  })

  it('saves the live board rules', async () => {
    const settings = { saved: false, reporting_mode: 'all', approaching_items: 5, stale_minutes: 30, timezone: 'Asia/Kolkata', updated_at: null }
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/admin/courts/settings') return ok(settings)
      if (method === 'PATCH' && path === '/admin/courts/settings') return ok({ ...settings, ...(body as object), saved: true })
    })
    renderRoute('/admin/courts?tab=settings', admin())

    const form = within(await screen.findByTestId('courts-settings'))
    await userEvent.selectOptions(form.getByLabelText('Who may report'), 'approved')
    expect(form.getByText('Advocates must be approved under Reporters before they can report.')).toBeInTheDocument()
    await userEvent.clear(form.getByLabelText('Alert when this many items ahead'))
    await userEvent.type(form.getByLabelText('Alert when this many items ahead'), '3')
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/admin/courts/settings')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/courts/settings')[0])).toEqual({ reporting_mode: 'approved', approaching_items: 3, stale_minutes: 30 })
    expect(await form.findByText('Settings saved.')).toBeInTheDocument()
  })
})
