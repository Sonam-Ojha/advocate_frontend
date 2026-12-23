import i18n, { type BackendModule, type ResourceKey } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import { env } from '@/config/env'
import { FALLBACK_LOCALE, SUPPORTED_LOCALES, getLocale } from '@/config/locales'
import enCommonBase from '@/locales/en/common.json'

/**
 * Phase 16: strings of newer modules live in `locales/<lang>/modules/*.json` (one file per module group, so parallel work
 * never edits the same file) and are merged into the `common` namespace. Each file holds its own top-level sections.
 */
const enModules = import.meta.glob<Record<string, unknown>>('../../locales/en/modules/*.json', { eager: true, import: 'default' })
const hiModules = import.meta.glob<Record<string, unknown>>('../../locales/hi/modules/*.json', { import: 'default' })
/**
 * Phase 18 (D1): the Super Admin console is English-only. Its newer strings live once in `locales/en/console/*.json` and are
 * part of every language's bundle (the console always renders in English; see `AdminEnglishOnly`).
 */
const consoleModules = import.meta.glob<Record<string, unknown>>('../../locales/en/console/*.json', { eager: true, import: 'default' })

function merge(base: Record<string, unknown>, parts: Record<string, unknown>[]): Record<string, unknown> {
  return parts.reduce<Record<string, unknown>>((all, part) => ({ ...all, ...part }), { ...base })
}

const enCommon = merge(enCommonBase as Record<string, unknown>, [...Object.values(enModules), ...Object.values(consoleModules)])

/** Hindi with its module files (used by the lazy loader and the test setup). */
export async function loadHindi(): Promise<Record<string, unknown>> {
  const [base, ...parts] = await Promise.all([
    import('@/locales/hi/common.json').then((m) => m.default as Record<string, unknown>),
    ...Object.values(hiModules).map((load) => load()),
  ])
  return merge(base, [...parts, ...Object.values(consoleModules)])
}

export const LOCALE_STORAGE_KEY = 'lw.locale'

type Bundle = Record<string, unknown>

/**
 * Phase 15 (D11): English is bundled (it is also the fallback); every other language is a separate chunk
 * that is fetched only when it is chosen. To add a language, add its loader here (see `config/locales.ts`).
 */
const loaders: Record<string, () => Promise<{ default: Bundle }>> = {
  en: () => Promise.resolve({ default: enCommon as Bundle }),
  hi: () => loadHindi().then((bundle) => ({ default: bundle as Bundle })),
}

/** Loads the `common` bundle of a language (used by the parity test and the lazy backend). */
export async function loadLocaleBundle(code: string): Promise<Bundle> {
  const load = loaders[code]
  if (!load) throw new Error(`No locale bundle for ${code}`)
  return (await load()).default
}

/** Extra top-level sections added at run time (the dev-only design-system strings). */
const extras: Record<string, Bundle> = {}

/** Adds strings to a language now if it is loaded, and to its bundle whenever it loads later. */
export function addLocaleExtras(code: string, data: Bundle): void {
  extras[code] = { ...extras[code], ...data }
  if (i18n.hasResourceBundle(code, 'common')) i18n.addResourceBundle(code, 'common', data, true, false)
}

const lazyBackend: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read(language, namespace, callback) {
    if (namespace !== 'common' || !loaders[language]) {
      callback(null, {})
      return
    }
    loadLocaleBundle(language).then(
      (bundle) => callback(null, { ...bundle, ...extras[language] } as ResourceKey),
      (error: unknown) => callback(error instanceof Error ? error : new Error(String(error)), null),
    )
  },
}

function applyDocumentLanguage(code: string): void {
  if (typeof document === 'undefined') return
  const locale = getLocale(code)
  document.documentElement.lang = locale.code
  document.documentElement.dir = locale.dir
}

/** Resolves once the detected language is loaded (main.tsx waits for it before the first render). */
export const i18nReady = i18n
  .use(lazyBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { common: enCommon } },
    partialBundledLanguages: true,
    defaultNS: 'common',
    ns: ['common'],
    fallbackLng: env.defaultLocale || FALLBACK_LOCALE,
    supportedLngs: SUPPORTED_LOCALES.map((l) => l.code),
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    interpolation: { escapeValue: false },
    detection: {
      // English unless the user picked another language: the browser's language is not used.
      order: ['localStorage'],
      lookupLocalStorage: LOCALE_STORAGE_KEY,
      caches: ['localStorage'],
    },
    returnNull: false,
  })

applyDocumentLanguage(i18n.resolvedLanguage ?? FALLBACK_LOCALE)
i18n.on('languageChanged', applyDocumentLanguage)

export default i18n
