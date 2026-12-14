import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { ReminderSettingsData } from '@/features/hearings/types'
import type { NotificationPreferences } from '@/features/notifications/types'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

const channels = (available: { push?: boolean; email?: boolean; sms?: boolean; whatsapp?: boolean } = {}) => [
  { channel: 'in_app' as const, enabled: true, available: true, locked: true },
  { channel: 'email' as const, enabled: true, available: available.email ?? true, locked: false },
  { channel: 'push' as const, enabled: true, available: available.push ?? true, locked: false },
  { channel: 'sms' as const, enabled: false, available: available.sms ?? false, locked: false },
  { channel: 'whatsapp' as const, enabled: false, available: available.whatsapp ?? false, locked: false },
]

const preferences = (keys: Array<'hearing_reminders' | 'hearing_updates'> = ['hearing_reminders']): NotificationPreferences => ({
  categories: keys.map((key) => ({ key, channels: channels() })),
})

const reminderSettings = (overrides: Partial<ReminderSettingsData> = {}, settings: Partial<ReminderSettingsData['settings']> = {}): ReminderSettingsData => ({
  settings: {
    advocate_days: [4, 3],
    client_days: [2, 1],
    send_time: '09:00',
    client_reminders: true,
    customized: false,
    timezone: 'Asia/Kolkata',
    ...settings,
  },
  defaults: { advocate_days: [4, 3], client_days: [2, 1], send_time: '09:00', client_reminders: true },
  limits: { max_offsets: 5, max_days_before: 30 },
  can_edit: true,
  ...overrides,
})

const delivery = (overrides = {}) => ({
  uuid: 'delivery-1',
  category: 'hearing_reminders',
  kind: 'hearings.reminder',
  title: 'Hearing in 3 days: Sharma v. State of UP',
  channel: 'email',
  provider: 'log',
  status: 'logged',
  error_code: null,
  created_at: '2026-12-08T03:30:00+00:00',
  sent_at: '2026-12-08T03:30:00+00:00',
  delivered_at: null,
  failed_at: null,
  ...overrides,
})

/** Settings page mocks; `extra` answers anything else first. */
function settingsApi(extra: ApiHandler = () => undefined, prefs = preferences(), reminders = reminderSettings()) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    const { method, path } = request
    if (method === 'GET' && path === '/account/devices') return ok([])
    if (method === 'GET' && path === '/account/notification-preferences') return ok(prefs)
    if (method === 'GET' && path === '/account/notification-deliveries') return ok(paged([]))
    if (method === 'GET' && path === '/reminder-settings') return ok(reminders)
  })
}

describe('settings: notification preferences', () => {
  it('locks in-app, disables channels that are not set up and saves a toggle at once', async () => {
    const fetchMock = settingsApi(({ method, path, body }) => {
      if (method === 'PUT' && path === '/account/notification-preferences') {
        expect(body).toEqual({ categories: { hearing_reminders: { email: false } } })
        const next = preferences()
        next.categories[0].channels[1].enabled = false
        return ok(next)
      }
    })
    renderRoute('/advocate/settings', advocateUser())

    const card = await screen.findByRole('region', { name: 'Notifications' })
    const group = await within(card).findByRole('group', { name: 'Hearing reminders' })
    const inApp = within(group).getByRole('checkbox', { name: 'In the app' })
    expect(inApp).toBeChecked()
    expect(inApp).toBeDisabled()
    expect(within(group).getByText('Always on')).toBeInTheDocument()

    const sms = within(group).getByRole('checkbox', { name: 'SMS' })
    expect(sms).toBeDisabled()
    expect(sms).not.toBeChecked()
    expect(within(group).getAllByText('Not set up yet')).toHaveLength(2)
    expect(within(card).getByText(/not set up on this server yet/)).toBeInTheDocument()

    const email = within(group).getByRole('checkbox', { name: 'Email' })
    expect(email).toBeEnabled()
    await userEvent.click(email)
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/account/notification-preferences')).toHaveLength(1))
    await waitFor(() => expect(within(group).getByRole('checkbox', { name: 'Email' })).not.toBeChecked())
    expect(within(card).getByText('Your changes have been saved.')).toBeInTheDocument()
  })

})

describe('settings: delivery history', () => {
  it('explains test-mode entries, shows skip codes and filters by channel', async () => {
    const fetchMock = settingsApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/account/notification-deliveries') {
        if (search.get('channel') === 'sms') return ok(paged([]))
        return ok(
          paged([
            delivery(),
            delivery({ uuid: 'delivery-2', channel: 'sms', provider: null, status: 'skipped', error_code: 'no_phone', sent_at: null }),
          ]),
        )
      }
    })
    renderRoute('/advocate/settings', advocateUser())

    const card = await screen.findByRole('region', { name: 'Delivery history' })
    const [logged, skipped] = await within(card).findAllByTestId('delivery')
    expect(logged).toHaveTextContent('Hearing in 3 days: Sharma v. State of UP')
    expect(within(logged).getByText('Test mode')).toBeInTheDocument()
    expect(within(logged).getByText('Test mode: not actually sent.')).toBeInTheDocument()
    expect(within(card).getByText(/recorded by a development adapter/)).toBeInTheDocument()
    expect(within(skipped).getByText('Skipped')).toBeInTheDocument()
    expect(within(skipped).getByText(/No mobile number on the account/i)).toBeInTheDocument()

    await userEvent.selectOptions(within(card).getByLabelText('Channel'), 'sms')
    expect(await within(card).findByRole('heading', { name: 'Nothing has been sent to you yet.' })).toBeInTheDocument()
    expect(calls(fetchMock, 'GET', '/account/notification-deliveries').at(-1)!.url.searchParams.get('channel')).toBe('sms')
  })
})

describe('settings: hearing reminder timings (advocate)', () => {
  it('edits the day lists, rejects invalid or duplicate days and saves', async () => {
    const fetchMock = settingsApi(({ method, path, body }) => {
      if (method === 'PUT' && path === '/reminder-settings') {
        const input = body as ReminderSettingsData['settings']
        return ok(reminderSettings({}, { ...input, customized: true }))
      }
    })
    renderRoute('/advocate/settings', advocateUser())

    const card = await screen.findByRole('region', { name: 'Hearing reminders' })
    expect(await within(card).findByText('Default settings')).toBeInTheDocument()
    const advocates = within(card).getByRole('group', { name: 'Remind advocates' })
    expect(within(advocates).getByRole('list', { name: 'Remind advocates' })).toHaveTextContent('4 days before3 days before')

    const input = within(advocates).getByLabelText('Days before (Remind advocates)')
    await userEvent.type(input, '45')
    await userEvent.click(within(advocates).getByRole('button', { name: 'Add' }))
    expect(within(advocates).getByText('Enter a whole number from 1 to 30.')).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, '3')
    await userEvent.click(within(advocates).getByRole('button', { name: 'Add' }))
    expect(within(advocates).getByText('That day is already in the list.')).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, '7{Enter}')
    await userEvent.click(within(advocates).getByRole('button', { name: 'Remove 3 days before' }))
    expect(within(advocates).getByRole('list', { name: 'Remind advocates' })).toHaveTextContent('7 days before4 days before')

    const clients = within(card).getByRole('group', { name: 'Remind clients' })
    await userEvent.click(within(clients).getByRole('button', { name: 'Remove 1 day before' }))
    await userEvent.clear(within(card).getByLabelText('Send at'))
    await userEvent.type(within(card).getByLabelText('Send at'), '08:30')
    await userEvent.click(within(card).getByRole('button', { name: 'Save changes' }))

    expect(await within(card).findByText(/Reminder settings saved/)).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'PUT', '/reminder-settings')[0])).toEqual({
      advocate_days: [7, 4],
      client_days: [2],
      send_time: '08:30',
      client_reminders: true,
    })
    expect(within(card).getByText('Customised')).toBeInTheDocument()
  })

  it('turns client reminders off and resets to the defaults after confirmation', async () => {
    const fetchMock = settingsApi(
      ({ method, path }) => {
        if (method === 'DELETE' && path === '/reminder-settings') return ok(reminderSettings())
        if (method === 'PUT' && path === '/reminder-settings') return ok(reminderSettings({}, { client_reminders: false, customized: true }))
      },
      preferences(),
      reminderSettings({}, { advocate_days: [5], customized: true }),
    )
    renderRoute('/advocate/settings', advocateUser())

    const card = await screen.findByRole('region', { name: 'Hearing reminders' })
    await userEvent.click(await within(card).findByRole('checkbox', { name: 'Send reminders to clients' }))
    expect(within(card).queryByRole('group', { name: 'Remind clients' })).toBeNull()
    expect(within(card).getByText('Clients get no hearing reminders.')).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls(fetchMock, 'PUT', '/reminder-settings')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PUT', '/reminder-settings')[0])).toMatchObject({ advocate_days: [5], client_reminders: false })

    await userEvent.click(await within(card).findByRole('button', { name: 'Reset to defaults' }))
    expect(calls(fetchMock, 'DELETE', '/reminder-settings')).toHaveLength(0)
    const confirm = within(card).getByRole('group', { name: 'Go back to the default reminder settings?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Reset to defaults' }))
    expect(await within(card).findByText('Default reminder settings restored.')).toBeInTheDocument()
    expect(calls(fetchMock, 'DELETE', '/reminder-settings')).toHaveLength(1)
    expect(within(card).getByText('Default settings')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Reset to defaults' })).toBeNull()
  })

  it('is read-only for members who cannot edit', async () => {
    settingsApi(undefined, preferences(), reminderSettings({ can_edit: false }, { client_reminders: false }))
    renderRoute('/advocate/settings', advocateUser())

    const card = await screen.findByRole('region', { name: 'Hearing reminders' })
    expect(await within(card).findByText('Only the practice owner or members with the “Reminder settings” permission can change these settings.')).toBeInTheDocument()
    expect(within(card).getByText('4 days before, 3 days before')).toBeInTheDocument()
    expect(within(card).getByText('Off')).toBeInTheDocument()
    expect(within(card).getByText('9:00 am')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Save changes' })).toBeNull()
  })
})
