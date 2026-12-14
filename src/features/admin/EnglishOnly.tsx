import { useEffect, useMemo, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { setRequestLocale } from '@/lib/api/client'
import i18n from '@/lib/i18n'

/**
 * Phase 18 (D1, docs/PHASE_18_PLAN.md): the Super Admin console is English-only. The console renders with its own English copy of
 * the translation instance (same strings, separate language), so the language a person chose for the rest of the site, and its
 * saved preference, stay as they are; while it is open, API requests ask for English messages and the page language is English.
 */
export function AdminEnglishOnly({ children }: { children: ReactNode }) {
  const english = useMemo(() => i18n.cloneInstance({ lng: 'en', initAsync: false }), [])

  useEffect(() => {
    setRequestLocale('en')
    const previous = document.documentElement.lang
    document.documentElement.lang = 'en'
    document.documentElement.dir = 'ltr'
    return () => {
      setRequestLocale(null)
      document.documentElement.lang = previous || 'en'
    }
  }, [])

  return <I18nextProvider i18n={english}>{children}</I18nextProvider>
}
