/**
 * Supported UI languages.
 *
 * To add a regional language (e.g. Marathi, Tamil, Bengali):
 *   1. Add an entry below.
 *   2. Add `src/locales/<code>/common.json` with the same keys as `en`.
 *   3. Register the resource in `src/lib/i18n/index.ts`.
 *   4. Add the matching `lang/<code>.json` on the backend.
 */
export interface LocaleDefinition {
  code: string
  /** Name shown in the language switcher, written in the language itself. */
  nativeName: string
  englishName: string
  dir: 'ltr' | 'rtl'
}

export const SUPPORTED_LOCALES: readonly LocaleDefinition[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr' },
] as const

export const FALLBACK_LOCALE = 'en'

export function isSupportedLocale(code: string | undefined | null): boolean {
  return !!code && SUPPORTED_LOCALES.some((l) => l.code === code)
}

export function getLocale(code: string): LocaleDefinition {
  return SUPPORTED_LOCALES.find((l) => l.code === code) ?? SUPPORTED_LOCALES[0]
}
