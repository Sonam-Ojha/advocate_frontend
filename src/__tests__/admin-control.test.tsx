import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { AppSettingField, AppSettingsPayload, CampaignDetail, Integration } from '@/features/admin/control/types'
import i18n from '@/lib/i18n'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const owner = makeUser(['super_admin'], [], { name: 'Owner Admin' })
const viewer = makeUser(['super_admin'], [], {
  admin: { level: 'admin', role: 'custom', role_name: 'Viewer', permissions: ['dashboard.view', 'app_control.view', 'integrations.view'], session_active: true, reauth_fresh: true },
})

const field = (value: unknown, type: AppSettingField['type'] = 'text'): AppSettingField => ({ value, default: value, customized: false, type, updated_at: null, updated_by: null })

const appSettings = (): AppSettingsPayload => ({
  groups: {
    maintenance: { enabled: field(false, 'bool'), message_en: field(''), message_hi: field(''), ends_at: field(null, 'datetime') },
    versions: {
      android_minimum: field(null, 'version'),
      android_latest: field(null, 'version'),
      android_store_url: field(null, 'url'),
      ios_minimum: field(null, 'version'),
      ios_latest: field(null, 'version'),
      ios_store_url: field(null, 'url'),
      message_en: field(''),
      message_hi: field(''),
    },
    registration: { advocates: field(true, 'bool'), clients: field(true, 'bool') },
    support: { email: field(null, 'email'), phone: field(null, 'phone'), whatsapp: field(null, 'phone'), hours_en: field(null), hours_hi: field(null) },
  },
  public: {
    maintenance: { enabled: false, message: { en: '', hi: '' }, ends_at: null },
    versions: { android: { minimum: null, latest: null, store_url: null }, ios: { minimum: null, latest: null, store_url: null }, message: { en: null, hi: null } },
    registration: { advocates: true, clients: true },
    support: { email: null, phone: null, whatsapp: null, hours: { en: null, hi: null } },
  },
})

describe('console: app control', () => {
  it('turns maintenance on only after a danger confirmation with a reason, sending just the changed field', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/app-settings') return ok(appSettings())
      if (method === 'PUT' && path === '/admin/app-settings/maintenance') return { status: 200, body: { success: true, data: appSettings(), message: 'Settings saved.' } }
      return undefined
    })
    renderRoute('/admin/app-control', owner)
    const card = await screen.findByTestId('app-maintenance')
    expect(within(card).getByText('Running normally')).toBeInTheDocument()

    await userEvent.click(within(card).getByLabelText('Maintenance mode is on'))
    await userEvent.click(within(card).getByRole('button', { name: 'Save changes' }))

    const dialog = await screen.findByRole('dialog', { name: 'Turn maintenance mode on' })
    expect(dialog).toHaveTextContent('will not be able to use the website or the apps')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Database upgrade')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/app-settings/maintenance')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/app-settings/maintenance')[0])).toEqual({ values: { enabled: true }, reason: 'Database upgrade' })
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument()
  })

  it('shows the settings read-only to an admin without the edit permission', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/app-settings' ? ok(appSettings()) : undefined))
    renderRoute('/admin/app-control', viewer)
    await screen.findByTestId('app-maintenance')
    expect(screen.getByText('You can view these settings but not change them.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
    // The console's Phase 18 pages appear in the navigation only with their permissions.
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getAllByRole('link', { name: 'App control' }).length).toBeGreaterThan(0)
    expect(within(nav).queryByRole('link', { name: 'Notification campaigns' })).toBeNull()
  })

  it('keeps app versions in Settings, not on the app control page', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/app-settings' ? ok(appSettings()) : undefined))
    renderRoute('/admin/app-control', owner)
    await screen.findByTestId('app-maintenance')
    expect(screen.queryByTestId('app-versions')).toBeNull()
  })

  it('shows app versions as a Settings tab', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/app-settings' ? ok(appSettings()) : undefined))
    renderRoute('/admin/settings?tab=versions', owner)
    expect(await screen.findByRole('tab', { name: 'App versions' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByLabelText('Android: Minimum version')).toBeInTheDocument()
    expect(screen.queryByTestId('app-maintenance')).toBeNull()
  })
})

const campaign = (overrides: Partial<CampaignDetail> = {}): CampaignDetail => ({
  uuid: 'cm-1',
  title_en: 'Court holidays',
  title_hi: null,
  body_en: 'Courts are closed next week.',
  body_hi: null,
  audience: 'advocates',
  filters: {},
  channels: ['in_app'],
  emergency: false,
  status: 'draft',
  scheduled_at: null,
  started_at: null,
  finished_at: null,
  recipients_count: 0,
  created_at: '2026-12-12T10:00:00+00:00',
  created_by: { uuid: 'u-1', name: 'Owner Admin' },
  sent_by: null,
  cancel_reason: null,
  template: null,
  selected: [],
  audience_counts: { advocates: 12, clients: 0, total: 12 },
  report: null,
  available_channels: { in_app: true, push: false, email: false },
  ...overrides,
})

describe('console: notification campaigns', () => {
  it('saves a new campaign as a draft with the counted audience', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/campaigns') {
        return ok({ ...paged([]), summary: { draft: 0, scheduled: 0, sending: 0, sent: 0, cancelled: 0 }, available_channels: { in_app: true, push: false, email: false } })
      }
      if (method === 'GET' && path === '/admin/notification-templates') return ok({ items: [] })
      if (method === 'POST' && path === '/admin/campaigns/audience') return ok({ advocates: 12, clients: 30, total: 42 })
      if (method === 'POST' && path === '/admin/campaigns') return ok(campaign(), 201)
      if (method === 'GET' && path === '/admin/campaigns/cm-1') return ok(campaign())
      return undefined
    })
    const { router } = renderRoute('/admin/campaigns/new', owner)
    const form = await screen.findByTestId('campaign-new')
    await userEvent.type(within(form).getByLabelText(/Title \(English\)/), 'Court holidays')
    await userEvent.type(within(form).getByLabelText(/Message \(English\)/), 'Courts are closed next week.')
    expect(await within(form).findByText('42 recipients · 12 advocates · 30 clients')).toBeInTheDocument()
    // Push and email are not configured on this server: the form says nothing would be delivered on them.
    expect(within(form).getAllByText('Not configured on this server: nothing is delivered on this channel.')).toHaveLength(2)

    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/campaigns')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/campaigns')[0])).toMatchObject({
      title_en: 'Court holidays',
      body_en: 'Courts are closed next week.',
      audience: 'advocates',
      channels: ['in_app'],
      emergency: false,
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/campaigns/cm-1'))
  })

  it('sends a draft now after a confirmation with a reason', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/campaigns/cm-1') return ok(campaign())
      if (method === 'GET' && path === '/admin/notification-templates') return ok({ items: [] })
      if (method === 'POST' && path === '/admin/campaigns/audience') return ok({ advocates: 12, clients: 0, total: 12 })
      if (method === 'POST' && path === '/admin/campaigns/cm-1/send') return ok(campaign({ status: 'sending', recipients_count: 12 }))
      return undefined
    })
    renderRoute('/admin/campaigns/cm-1', owner)
    const send = await screen.findByTestId('campaign-send')
    await userEvent.click(within(send).getByRole('button', { name: 'Send now' }))
    const dialog = await screen.findByRole('dialog', { name: 'Send this campaign now' })
    expect(dialog).toHaveTextContent('12 people will receive this notification')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Holiday notice')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send now' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/campaigns/cm-1/send')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/campaigns/cm-1/send')[0])).toEqual({ reason: 'Holiday notice' })
  })
})

const sms = (): Integration => ({
  category: 'sms',
  has_switch: false,
  enabled: null,
  enabled_source: 'env',
  provider: 'msg91',
  provider_source: 'console',
  common: [],
  providers: [
    {
      key: 'msg91',
      implemented: true,
      selected: true,
      credentials: [{ key: 'auth_key', set: true, hint: '…7a3f', source: 'console' }],
      settings: [{ key: 'sender_id', value: 'LWSPCE', source: 'console' }],
      required: ['auth_key', 'sender_id'],
    },
  ],
  channel_active: true,
  last_checked_at: null,
  last_check_result: null,
  updated_at: null,
})

describe('console: integrations', () => {
  it('never shows a stored credential and sends only the values typed', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/integrations') return ok({ items: [sms()] })
      if (method === 'PUT' && path === '/admin/integrations/sms/msg91') return ok(sms())
      return undefined
    })
    renderRoute('/admin/integrations', owner)
    const card = await screen.findByTestId('integration-sms')
    expect(within(card).getByTestId('channel-state')).toHaveTextContent('Delivering')
    await userEvent.click(within(card).getByRole('button', { name: /Configure MSG91/ }))
    const form = within(card).getByTestId('provider-form-msg91')
    const key = within(form).getByLabelText(/Auth key/)
    expect(key).toHaveValue('')
    expect(key).toHaveAttribute('type', 'password')
    expect(form).toHaveTextContent('Set (…7a3f), set in the console')

    await userEvent.type(key, 'new-provider-key')
    await userEvent.click(within(form).getByRole('button', { name: 'Save MSG91 settings' }))
    const dialog = await screen.findByRole('dialog', { name: 'Save MSG91 settings' })
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Rotated key')
    await userEvent.click(within(dialog).getByRole('button', { name: /Save/ }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/integrations/sms/msg91')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/integrations/sms/msg91')[0])).toEqual({ credentials: { auth_key: 'new-provider-key' }, settings: {}, reason: 'Rotated key' })
  })
})

describe('console: integrations development adapters', () => {
  it('never calls a log adapter "delivering"', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/admin/integrations' ? ok({ items: [{ ...sms(), provider: 'log', development_only: true }] }) : undefined,
    )
    renderRoute('/admin/integrations', owner)
    const state = within(await screen.findByTestId('integration-sms')).getByTestId('channel-state')
    expect(state).toHaveTextContent('Development only (sends nothing real)')
    expect(state).not.toHaveTextContent(/^Delivering$/)
  })
})
