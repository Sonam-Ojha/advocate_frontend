import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type {
  BackupRun,
  BackupsPayload,
  ErrorGroupDetail,
  HealthPayload,
  StoragePayload,
  SystemSettingField,
  SystemSettingsPayload,
} from '@/features/admin/system/types'
import { bodyOf, calls, invalid, mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const owner = makeUser(['super_admin'], [], { name: 'Owner Admin' })
const viewer = makeUser(['super_admin'], [], {
  admin: { level: 'admin', role: 'custom', role_name: 'Viewer', permissions: ['dashboard.view', 'system.view'], session_active: true, reauth_fresh: true },
})
const reauthRequired = { status: 403, body: { success: false, code: 'reauth_required', message: 'Enter your password again to continue.' } }

const health = (): HealthPayload => ({
  latest: {
    uuid: 'h-1',
    status: 'warning',
    trigger: 'schedule',
    checks: {
      database: { status: 'ok', code: 'connected' },
      disk: { status: 'warning', code: 'low_space', value: 12 },
      redis: { status: 'not_configured', code: 'not_used' },
    },
    changes: { disk: { from: 'ok', to: 'warning' } },
    duration_ms: 42,
    created_at: '2026-12-14T10:00:00+00:00',
  },
  history: [
    { uuid: 'h-1', status: 'warning', trigger: 'schedule', created_at: '2026-12-14T10:00:00+00:00' },
    { uuid: 'h-0', status: 'ok', trigger: 'manual', created_at: '2026-12-14T09:55:00+00:00' },
  ],
  checks: ['database', 'disk', 'redis'],
  heartbeat_at: '2026-12-14T10:04:00+00:00',
})

const backup = (overrides: Partial<BackupRun> = {}): BackupRun => ({
  uuid: 'b-1',
  status: 'succeeded',
  type: 'database',
  driver: 'sqlite',
  trigger: 'manual',
  triggered_by: { uuid: 'u-1', name: 'Owner Admin' },
  size_bytes: 2 * 1024 * 1024,
  checksum_sha256: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
  error_code: null,
  started_at: '2026-12-14T02:00:00+00:00',
  finished_at: '2026-12-14T02:00:05+00:00',
  verified_at: null,
  verify_result: null,
  pruned_at: null,
  created_at: '2026-12-14T02:00:00+00:00',
  ...overrides,
})

const backups = (items: BackupRun[] = [backup(), backup({ uuid: 'b-2', status: 'failed', error_code: 'mysqldump_unavailable', size_bytes: null, checksum_sha256: null })]): BackupsPayload => ({
  ...paged(items),
  settings: { enabled: true, hour: 2, retention_days: 14, include_files: false },
  in_progress: false,
  last_success: items.find((item) => item.status === 'succeeded') ?? null,
  driver: 'sqlite',
})

const intField = (value: number, min: number, max: number, overrides: Partial<SystemSettingField> = {}): SystemSettingField => ({
  value,
  default: value,
  customized: false,
  type: 'int',
  updated_at: null,
  updated_by: null,
  critical: false,
  min,
  max,
  ...overrides,
})

const backupSettings = (): SystemSettingsPayload => ({
  group: 'backups',
  fields: {
    enabled: { value: true, default: true, customized: false, type: 'bool', updated_at: null, updated_by: null, critical: true },
    hour: intField(2, 0, 23),
    retention_days: intField(14, 1, 365),
    include_files: { value: false, default: false, customized: false, type: 'bool', updated_at: null, updated_by: null, critical: false },
  },
})

const uploadSettings = (): SystemSettingsPayload => ({
  group: 'uploads',
  fields: {
    documents: intField(25, 1, 100),
    chat: intField(20, 1, 100),
    photo: intField(5, 1, 100, { default: 2, customized: true }),
    verification: intField(10, 1, 100),
    support: intField(10, 1, 100),
  },
})

const rateLimits = (): SystemSettingsPayload => ({
  group: 'rate_limits',
  fields: {
    api_per_minute: intField(120, 10, 5000, { limiter: 'api', unit: 'minute', refusals_24h: 3 }),
    auth_login_per_minute: intField(5, 1, 100, { critical: true, limiter: 'auth-login', unit: 'minute', refusals_24h: 7 }),
    admin_2fa_per_hour: intField(20, 1, 500, { critical: true, limiter: 'admin-2fa', unit: 'hour', refusals_24h: 0 }),
  },
})

describe('console: system health', () => {
  it('shows each check with a plain-English meaning, the changes and the history; runs the checks', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/health') return ok(health())
      if (method === 'POST' && path === '/admin/system/health/run') return { status: 200, body: { success: true, data: health(), message: 'Health checks finished.' } }
      return undefined
    })
    renderRoute('/admin/system/health', owner)

    const disk = await screen.findByTestId('check-disk')
    expect(disk).toHaveTextContent('Disk space')
    expect(disk).toHaveTextContent('Only 12% of the storage disk is free.')
    expect(disk).toHaveTextContent('Changed from OK to Warning in this run')
    expect(screen.getByTestId('check-redis')).toHaveTextContent('Not configured')
    expect(screen.getByTestId('health-overall')).toHaveTextContent('Warning')
    expect(screen.getByRole('table', { name: 'Health check runs' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Run checks now' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/system/health/run')).toHaveLength(1))
    expect(await screen.findByText('Health checks finished.')).toBeInTheDocument()
  })

  it('hides the run button from an admin without system.edit, and lists the System group in the navigation', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/system/health' ? ok({ ...health(), latest: null, history: [] }) : undefined))
    renderRoute('/admin/system/health', viewer)
    expect(await screen.findByText(/No checks have run yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Run checks now' })).toBeNull()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    for (const name of ['Health', 'Backups', 'Errors', 'Storage', 'Rate limits', 'Security thresholds']) {
      expect(within(nav).getAllByRole('link', { name }).length).toBeGreaterThan(0)
    }
  })

  it('shows the permission state when the server refuses', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/admin/system/health' ? { status: 403, body: { success: false, code: 'forbidden', message: 'You may not open this.' } } : undefined,
    )
    renderRoute('/admin/system/health', owner)
    expect(await screen.findByTestId('permission-denied')).toBeInTheDocument()
  })
})

describe('console: backups', () => {
  it('lists backups with the short checksum and failure reason, says restore is a server procedure, and verifies one', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/backups') return ok(backups())
      if (method === 'GET' && path === '/admin/system/settings/backups') return ok(backupSettings())
      if (method === 'POST' && path === '/admin/system/backups/b-1/verify')
        return { status: 200, body: { success: true, data: backup({ verify_result: 'ok', verified_at: '2026-12-14T11:00:00+00:00' }), message: 'Backup verified.' } }
      return undefined
    })
    renderRoute('/admin/system/backups', owner)

    expect(await screen.findByText('abcdef012345')).toBeInTheDocument()
    expect(screen.getByText('mysqldump is not available on the server.')).toBeInTheDocument()
    expect(screen.getByText(/Restoring a backup is a server procedure/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /download|restore/i })).toBeNull()
    expect(screen.getByText(/Daily at 02:00/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Verify' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/system/backups/b-1/verify')).toHaveLength(1))
    expect(await screen.findByText('Backup verified.')).toBeInTheDocument()
  })

  it('backs up now with a reason after asking for the password again', async () => {
    let reauthed = false
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/backups') return ok(backups([]))
      if (method === 'GET' && path === '/admin/system/settings/backups') return ok(backupSettings())
      if (method === 'POST' && path === '/admin/session/reauth') {
        reauthed = true
        return ok({ reauth_fresh: true })
      }
      if (method === 'POST' && path === '/admin/system/backups')
        return reauthed ? { status: 202, body: { success: true, data: backup({ status: 'queued' }), message: 'Backup started.' } } : reauthRequired
      return undefined
    })
    renderRoute('/admin/system/backups', owner)

    expect(await screen.findByText('No backups yet.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back up now' }))
    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Before the upgrade')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start backup' }))

    const reauth = await screen.findByTestId('admin-reauth')
    await userEvent.type(within(reauth).getByLabelText('Password'), 'not-a-real-secret')
    await userEvent.click(within(reauth).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/system/backups')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/system/backups')[1])).toEqual({ reason: 'Before the upgrade' })
    expect(await screen.findByText('Backup started.')).toBeInTheDocument()
  })

  it('shows no write controls to an admin without system.edit', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/backups') return ok(backups())
      if (method === 'GET' && path === '/admin/system/settings/backups') return ok(backupSettings())
      return undefined
    })
    renderRoute('/admin/system/backups', viewer)
    expect(await screen.findByText('abcdef012345')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Verify' })).toBeNull()
    expect(await screen.findByText('You can view this page but not change anything.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
  })
})

const errorGroup = (overrides: Partial<ErrorGroupDetail> = {}): ErrorGroupDetail => ({
  uuid: 'e-1',
  source: 'web',
  exception_class: 'TypeError',
  message: '<b>x is undefined</b>',
  file: null,
  line: null,
  route_name: '/advocate/cases/{id}',
  method: null,
  status_code: null,
  release: null,
  count: 4,
  status: 'open',
  first_seen_at: '2026-12-13T10:00:00+00:00',
  last_seen_at: '2026-12-14T10:00:00+00:00',
  regressed_at: null,
  status_changed_at: null,
  status_changed_by: null,
  status_note: null,
  occurrences: [{ occurred_at: '2026-12-14T10:00:00+00:00', route_name: '/advocate/cases/{id}', method: null, role: 'advocate', platform: 'web', app_version: null }],
  occurrences_24h: 1,
  ...overrides,
})

describe('console: errors', () => {
  it('lists error groups with the summary and filters by source', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/errors') return ok({ ...paged([errorGroup()]), summary: { open: 1, new_24h: 1, occurrences_24h: 4 } })
      return undefined
    })
    renderRoute('/admin/system/errors', owner)

    expect(await screen.findByRole('link', { name: '<b>x is undefined</b>' })).toHaveAttribute('href', '/admin/system/errors/e-1')
    expect(screen.getByTestId('error-summary')).toHaveTextContent('Open groups')
    // The first request asks for open groups.
    expect(calls(fetchMock, 'GET', '/admin/system/errors')[0].url.searchParams.get('status')).toBe('open')

    await userEvent.selectOptions(screen.getByLabelText('Source'), 'web')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/admin/system/errors').some(({ url }) => url.searchParams.get('source') === 'web')).toBe(true))
  })

  it('shows a group as plain text and resolves it with a note', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/errors/e-1') return ok(errorGroup())
      if (method === 'POST' && path === '/admin/system/errors/e-1/status')
        return { status: 200, body: { success: true, data: errorGroup({ status: 'resolved' }), message: 'Error status changed.' } }
      return undefined
    })
    renderRoute('/admin/system/errors/e-1', owner)

    const message = await screen.findByTestId('error-message')
    expect(message.textContent).toBe('<b>x is undefined</b>')
    expect(message.querySelector('b')).toBeNull()
    expect(screen.getByRole('table', { name: 'Latest occurrences' })).toHaveTextContent('advocate')
    expect(screen.queryByRole('button', { name: 'Reopen' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Mark resolved' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText(/Note/), 'Fixed in the release')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark resolved' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/system/errors/e-1/status')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/system/errors/e-1/status')[0])).toEqual({ status: 'resolved', note: 'Fixed in the release' })
    expect(await screen.findByText('Error status changed.')).toBeInTheDocument()
  })

  it('hides the status actions from an admin without system.edit', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/system/errors/e-1' ? ok(errorGroup()) : undefined))
    renderRoute('/admin/system/errors/e-1', viewer)
    await screen.findByTestId('error-message')
    expect(screen.queryByRole('button', { name: 'Mark resolved' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ignore' })).toBeNull()
  })
})

const storage = (): StoragePayload => ({
  volume: { total_bytes: 100 * 1024 ** 3, free_bytes: 40 * 1024 ** 3, used_bytes: 60 * 1024 ** 3, free_percent: 40 },
  areas: { documents: { files: 12, bytes: 5 * 1024 * 1024 }, chat_files: { files: 0, bytes: 0 } },
  total_bytes: 5 * 1024 * 1024,
  largest_practices: [{ name: 'Sharma Chambers', documents: 10, versions: 12, bytes: 5 * 1024 * 1024 }],
  logs_bytes: 1024,
  upload_limits: { documents: 25, chat: 20, photo: 5, verification: 10, support: 10 },
  last_scan: null,
})

describe('console: storage and upload limits', () => {
  it('shows the volume, areas and largest practices, and scans without deleting', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/storage') return ok(storage())
      if (method === 'GET' && path === '/admin/system/settings/uploads') return ok(uploadSettings())
      if (method === 'POST' && path === '/admin/system/storage/scan')
        return { status: 200, body: { success: true, data: { scanned_at: '2026-12-14T11:00:00+00:00', disks: {}, orphans: 0, orphan_bytes: 0, missing: 0 }, message: 'Storage scanned.' } }
      return undefined
    })
    renderRoute('/admin/system/storage', owner)

    expect(await screen.findByText('Sharma Chambers')).toBeInTheDocument()
    expect(screen.getByText('40 GB free of 100 GB')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Storage by area' })).toHaveTextContent('Documents')
    expect(screen.getByText(/No scan yet/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Scan now' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/system/storage/scan')).toHaveLength(1))
    expect(await screen.findByText('Storage scanned.')).toBeInTheDocument()
  })

  it('checks an upload limit against its bounds before saving, resets one to its default and saves only the changes with a reason', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/storage') return ok(storage())
      if (method === 'GET' && path === '/admin/system/settings/uploads') return ok(uploadSettings())
      if (method === 'PUT' && path === '/admin/system/settings/uploads') return { status: 200, body: { success: true, data: uploadSettings(), message: 'System settings saved.' } }
      return undefined
    })
    renderRoute('/admin/system/storage', owner)

    const form = await screen.findByTestId('system-settings-uploads')
    const documents = within(form).getByLabelText('Documents (MB)')
    expect(within(form).getAllByText('Between 1 and 100. Default 25.').length).toBeGreaterThan(0)
    await userEvent.clear(documents)
    await userEvent.type(documents, '500')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    expect(within(form).getByText('Enter a whole number between 1 and 100.')).toBeInTheDocument()
    expect(screen.queryByTestId('reason-dialog')).toBeNull()

    await userEvent.clear(documents)
    await userEvent.type(documents, '30')
    // The photo limit was changed in the console: reset it to the default (2).
    await userEvent.click(within(form).getByRole('button', { name: 'Reset to default: Profile photos' }))
    expect(within(form).getByLabelText('Profile photos (MB)')).toHaveValue(2)
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))

    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Bigger scans')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/system/settings/uploads')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/system/settings/uploads')[0])).toEqual({ values: { documents: 30, photo: 2 }, reason: 'Bigger scans' })
  })

  it('shows the server\'s field error when it refuses a value', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/storage') return ok(storage())
      if (method === 'GET' && path === '/admin/system/settings/uploads') return ok(uploadSettings())
      if (method === 'PUT' && path === '/admin/system/settings/uploads') return invalid({ chat: ['The chat must not be greater than 100.'] })
      return undefined
    })
    renderRoute('/admin/system/storage', owner)
    const form = await screen.findByTestId('system-settings-uploads')
    const chat = within(form).getByLabelText('Chat files (MB)')
    await userEvent.clear(chat)
    await userEvent.type(chat, '50')
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'More room')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await within(dialog).findByText('The chat must not be greater than 100.')).toBeInTheDocument()
  })
})

describe('console: rate limits and thresholds', () => {
  it('lists the limits with defaults and refusals; a critical change asks for the password again', async () => {
    let reauthed = false
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/settings/rate_limits') return ok(rateLimits())
      if (method === 'POST' && path === '/admin/session/reauth') {
        reauthed = true
        return ok({ reauth_fresh: true })
      }
      if (method === 'PUT' && path === '/admin/system/settings/rate_limits')
        return reauthed ? { status: 200, body: { success: true, data: rateLimits(), message: 'System settings saved.' } } : reauthRequired
      return undefined
    })
    renderRoute('/admin/system/rate-limits', owner)

    const table = await screen.findByRole('table', { name: 'Rate limits' })
    expect(table).toHaveTextContent('Sign-in with password')
    expect(table).toHaveTextContent('20 an hour')
    expect(within(table).getAllByText('Needs your password')).toHaveLength(2)

    await userEvent.click(screen.getByLabelText('Only limits that need your password'))
    expect(within(table).queryByText('API requests (each person)')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Edit: Sign-in with password' }))
    const dialog = await screen.findByTestId('reason-dialog')
    const input = within(dialog).getByLabelText('Requests per minute')
    await userEvent.clear(input)
    await userEvent.type(input, '0')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Attack in progress')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(within(dialog).getByText('Enter a whole number between 1 and 100.')).toBeInTheDocument()
    expect(calls(fetchMock, 'PUT', '/admin/system/settings/rate_limits')).toHaveLength(0)

    await userEvent.clear(input)
    await userEvent.type(input, '3')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    const reauth = await screen.findByTestId('admin-reauth')
    await userEvent.type(within(reauth).getByLabelText('Password'), 'not-a-real-secret')
    await userEvent.click(within(reauth).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/system/settings/rate_limits')).toHaveLength(2))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/system/settings/rate_limits')[1])).toEqual({ values: { auth_login_per_minute: 3 }, reason: 'Attack in progress' })
    expect(await screen.findByText('System settings saved.')).toBeInTheDocument()
  })

  it('shows the limits read-only to an admin without system.edit', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/admin/system/settings/rate_limits' ? ok(rateLimits()) : undefined))
    renderRoute('/admin/system/rate-limits', viewer)
    await screen.findByRole('table', { name: 'Rate limits' })
    expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull()
  })

  it('edits the security thresholds within their bounds', async () => {
    const security: SystemSettingsPayload = {
      group: 'security',
      fields: {
        new_device_days: intField(90, 7, 365),
        failed_account_threshold: intField(10, 3, 100),
        failed_window_minutes: intField(15, 5, 1440),
        failed_network_threshold: intField(30, 5, 1000),
        two_factor_failure_threshold: intField(5, 3, 50),
      },
    }
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/system/settings/security') return ok(security)
      if (method === 'PUT' && path === '/admin/system/settings/security') return { status: 200, body: { success: true, data: security, message: 'System settings saved.' } }
      return undefined
    })
    renderRoute('/admin/system/security-thresholds', owner)
    const field = await screen.findByLabelText('New device after (days)')
    await userEvent.clear(field)
    await userEvent.type(field, '3')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('Enter a whole number between 7 and 365.')).toBeInTheDocument()
    await userEvent.clear(field)
    await userEvent.type(field, '30')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    const dialog = await screen.findByTestId('reason-dialog')
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Shorter memory')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/admin/system/settings/security')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/system/settings/security')[0])).toEqual({ values: { new_device_days: 30 }, reason: 'Shorter memory' })
  })
})
