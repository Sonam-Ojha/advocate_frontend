import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { audienceLabel, audienceOfRoles } from '@/features/admin/audience'
import type { OwnNetworkProfile } from '@/features/network/types'
import { notificationHref } from '@/features/notifications/links'
import { exceedsUploadLimit, uploadSizeProblem } from '@/features/system/uploads'
import i18n from '@/lib/i18n'
import { calls, mockApi, ok, paged } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const t = i18n.t.bind(i18n) as unknown as TFunction
const MB = 1024 * 1024

const profile = (): OwnNetworkProfile => ({
  uuid: 'adv-1',
  name: 'Asha Verma',
  headline: null,
  city: null,
  state: null,
  practice_areas: [],
  courts: [],
  practicing_since: null,
  experience_years: null,
  availability: 'available',
  verification: { status: 'unverified', verified: false },
  has_photo: false,
  photo_version: null,
  connection: { state: 'self', uuid: null },
  is_listed: false,
  complete: false,
  about: null,
  availability_note: null,
  qualifications: [],
  languages: [],
  office_address: null,
  contact_phone: null,
  contact_email: null,
  phone_visibility: 'hidden',
  email_visibility: 'hidden',
  account_phone: null,
  account_email: null,
})

const practices = { items: [{ uuid: 'p-own', name: 'Asha Verma', type: 'individual_practice', role: 'owner', permissions: [], is_default: true, members: 1 }], default: 'p-own' }

function profileApi(photoMb: number) {
  return mockApi(({ method, path }) => {
    if (method === 'GET' && path === '/config') return ok({ app: { uploads: { documents: 25, chat: 20, photo: photoMb, verification: 10, support: 10 } } })
    if (method === 'GET' && path === '/practices') return ok(practices)
    if (method === 'GET' && path === '/network/profile') return ok(profile())
    if (method === 'POST' && path === '/network/profile/photo') return ok({ ...profile(), has_photo: true })
    return undefined
  })
}

describe('upload limits shown to advocates (Phase 19, D6)', () => {
  it('shows the photo limit from the config and checks the size before sending', async () => {
    const fetchMock = profileApi(3)
    renderRoute('/advocate/network/profile', advocateUser())
    expect(await screen.findByTestId('photo-limit')).toHaveTextContent('Up to 3 MB per file')

    const input = screen.getByTestId('photo-input')
    const big = new File(['x'], 'portrait.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 4 * MB })
    fireEvent.change(input, { target: { files: [big] } })
    expect(await screen.findByText('portrait.jpg is larger than 3 MB. Choose a smaller file.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/network/profile/photo')).toHaveLength(0)

    const small = new File(['x'], 'small.jpg', { type: 'image/jpeg' })
    Object.defineProperty(small, 'size', { value: 1 * MB })
    fireEvent.change(input, { target: { files: [small] } })
    await waitFor(() => expect(calls(fetchMock, 'POST', '/network/profile/photo')).toHaveLength(1))
  })

  it('shows the hint in Hindi', async () => {
    await i18n.changeLanguage('hi')
    profileApi(2)
    renderRoute('/advocate/network/profile', { ...advocateUser(), locale: 'hi' })
    expect(await screen.findByTestId('photo-limit')).toHaveTextContent('प्रति फ़ाइल अधिकतम 2 MB')
  })

  it('compares sizes in megabytes', () => {
    expect(exceedsUploadLimit({ size: 2 * MB }, 2)).toBe(false)
    expect(exceedsUploadLimit({ size: 2 * MB + 1 }, 2)).toBe(true)
    expect(uploadSizeProblem(t, { size: 1, name: 'a.pdf' }, 1)).toBeNull()
  })
})

describe('audience labels (Phase 19, D11)', () => {
  it('names announcement role lists the same way as campaign audiences', () => {
    expect(audienceOfRoles(['advocate', 'client'])).toBe('all')
    expect(audienceOfRoles(['advocate'])).toBe('advocates')
    expect(audienceOfRoles(['client'])).toBe('clients')
    expect(audienceOfRoles([])).toBeNull()
    expect(audienceLabel(t, 'all')).toBe('Advocates and clients')
    expect(audienceLabel(t, 'advocates')).toBe('Advocates only')
    expect(audienceLabel(t, 'clients')).toBe('Clients only')
    expect(audienceLabel(t, 'selected')).toBe('Selected people')
    expect(t('adminControl.campaigns.audiences.all')).toBe('Advocates and clients')
    expect(t('adminControl.campaigns.audiences.advocates')).toBe('Advocates only')
    expect(t('adminControl.campaigns.audiences.clients')).toBe('Clients only')
    expect(t('adminControl.campaigns.audiences.selected')).toBe('Selected people')
  })

  it('offers the four campaign audiences by their labels', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/campaigns') return ok({ ...paged([]), summary: {}, available_channels: { in_app: true, push: false, email: false } })
      if (method === 'GET' && path === '/admin/notification-templates') return ok({ items: [] })
      if (method === 'POST' && path === '/admin/campaigns/audience') return ok({ advocates: 1, clients: 2, total: 3 })
      return undefined
    })
    renderRoute('/admin/campaigns/new', makeUser(['super_admin']))
    const select = await screen.findByLabelText('Who receives it')
    const options = within(select as HTMLElement)
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(options).toEqual(['Advocates and clients', 'Advocates only', 'Clients only', 'Selected people'])
  })

  it('shows the announcement audience and asks for at least one role', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/announcements/plans') return ok({ items: [] })
      return undefined
    })
    renderRoute('/admin/announcements/new', makeUser(['super_admin']))
    const summary = await screen.findByTestId('announcement-audience')
    expect(summary).toHaveTextContent('Audience: Advocates and clients')
    await userEvent.click(screen.getByLabelText('Clients'))
    expect(summary).toHaveTextContent('Audience: Advocates only')
    await userEvent.click(screen.getByLabelText('Advocates'))
    expect(summary).toHaveTextContent('Nobody yet: choose advocates, clients or both.')
  })
})

describe('system notice links (Phase 19)', () => {
  it('opens the console page of each system notice', () => {
    expect(notificationHref({ type: 'system_health', check: 'disk' }, 'admin')).toBe('/admin/system/health')
    expect(notificationHref({ type: 'system_error', error: 'e-1' }, 'admin')).toBe('/admin/system/errors/e-1')
    expect(notificationHref({ type: 'system_error' }, 'admin')).toBe('/admin/system/errors')
    expect(notificationHref({ type: 'system_backup', backup: 'b-1' }, 'admin')).toBe('/admin/system/backups')
    // Never on the advocate website.
    expect(notificationHref({ type: 'system_health' }, 'advocate')).toBeNull()
  })
})
