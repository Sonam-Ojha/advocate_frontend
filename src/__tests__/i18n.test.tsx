import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { SUPPORTED_LOCALES } from '@/config/locales'
import i18n, { LOCALE_STORAGE_KEY, loadLocaleBundle } from '@/lib/i18n'
import { renderRoute } from '@/test/utils'

function keysOf(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object' ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

describe('localization', () => {
  it('ships a bundle for every supported locale with identical keys', async () => {
    // Phase 15: languages other than English are loaded on demand; each loader must exist and match.
    const english = keysOf(await loadLocaleBundle('en')).sort()
    for (const locale of SUPPORTED_LOCALES) {
      const bundle = await loadLocaleBundle(locale.code)
      expect(bundle, `missing bundle for ${locale.code}`).toBeDefined()
      expect(keysOf(bundle).sort()).toEqual(english)
    }
  })

  it('keeps the dev-only design-system strings in parity too', async () => {
    const en = (await import('@/locales/en/designSystem.json')).default
    const hi = (await import('@/locales/hi/designSystem.json')).default
    expect(keysOf(hi).sort()).toEqual(keysOf(en).sort())
  })

  it('switches the UI to Hindi from the language switcher and remembers it', async () => {
    // A public page (the site itself opens on sign-in).
    renderRoute('/403')
    await screen.findByRole('heading', { level: 1 })

    await userEvent.selectOptions(screen.getByLabelText('Language'), 'hi')

    expect(await screen.findByRole('link', { name: 'होम' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('hi')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('hi')
    expect(i18n.resolvedLanguage).toBe('hi')
  })
})
