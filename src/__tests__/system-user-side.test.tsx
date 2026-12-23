import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { exceedsUploadLimit, uploadSizeProblem } from '@/features/system/uploads'
import i18n from '@/lib/i18n'
import { mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(async () => {
  await i18n.changeLanguage('en')
})

const t = i18n.t.bind(i18n) as unknown as TFunction
const MB = 1024 * 1024

describe('upload limits (Phase 19, D6)', () => {
  it('compares sizes in megabytes', () => {
    expect(exceedsUploadLimit({ size: 2 * MB }, 2)).toBe(false)
    expect(exceedsUploadLimit({ size: 2 * MB + 1 }, 2)).toBe(true)
    expect(uploadSizeProblem(t, { size: 1, name: 'a.pdf' }, 1)).toBeNull()
  })
})

describe('audience labels (Phase 19, D11)', () => {
  it('names the campaign audiences', () => {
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
})

