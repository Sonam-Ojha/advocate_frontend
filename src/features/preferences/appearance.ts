import { useEffect, useRef } from 'react'
import { useAuth } from '@/features/auth/context'
import { isFontSize, readFontSize, setFontSize, useFontSizeValue, type FontSize } from '@/lib/fontSize'
import { getTheme, isThemePreference, setTheme, useThemePreference, type ThemePreference } from '@/lib/theme'
import { useSavePreferences } from './queries'

/**
 * Theme and text size (Phase 15, D1/D2): applied on this device at once (and stored locally for a
 * flash-free start) and, when signed in, saved to the server preference so other devices follow.
 * A failed save keeps the local choice.
 */
export function useAppearance() {
  const { user } = useAuth()
  const save = useSavePreferences()
  const { preference: theme, resolved } = useThemePreference()
  const fontSize = useFontSizeValue()

  return {
    theme,
    resolvedTheme: resolved,
    fontSize,
    setTheme: (next: ThemePreference) => {
      setTheme(next)
      if (user) save.mutate({ theme: next })
    },
    setFontSize: (next: FontSize) => {
      setFontSize(next)
      if (user) save.mutate({ font_size: next })
    },
  }
}

/**
 * Applies the signed-in user's saved theme and text size (`auth/me` → `preferences`) once per account,
 * so a choice made on another device follows the user. Renders nothing.
 */
export function AppearanceSync() {
  const { user } = useAuth()
  const applied = useRef<string | null>(null)
  const saved = user?.preferences
  const uuid = user?.uuid ?? null

  useEffect(() => {
    if (!uuid || !saved || applied.current === uuid) return
    applied.current = uuid
    if (isThemePreference(saved.theme) && saved.theme !== getTheme()) setTheme(saved.theme)
    if (isFontSize(saved.font_size) && saved.font_size !== readFontSize()) setFontSize(saved.font_size)
  }, [uuid, saved])

  return null
}
