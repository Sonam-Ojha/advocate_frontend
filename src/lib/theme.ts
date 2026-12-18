import { useSyncExternalStore } from 'react'

/**
 * Colour theme (Phase 15, D1): light, dark or follow the system. The choice is kept on this device
 * (`lw.theme`, applied before the first paint by the inline script in `index.html`) and in the server
 * preference `theme` (synchronised by `AppearanceSync`). The resolved theme is `<html data-theme>`;
 * the dark values live under `html[data-theme='dark']` in `styles/index.css`.
 */
export const THEMES = ['system', 'light', 'dark'] as const
export type ThemePreference = (typeof THEMES)[number]
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'lw.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'
/** Light until someone picks another theme ("same as device" is a choice, not the default). */
export const DEFAULT_THEME: ThemePreference = 'light'

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
}

export function readTheme(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(value) ? value : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark() ? 'dark' : 'light'
  return preference
}

const listeners = new Set<() => void>()
let current: ThemePreference | null = null

function notify() {
  listeners.forEach((listener) => listener())
}

/** Sets `<html data-theme>` (and the native `color-scheme`) for a preference. */
export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference)
  const root = document.documentElement
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
  return resolved
}

/** Changes the theme on this device (stored, applied and announced to subscribers). */
export function setTheme(preference: ThemePreference): void {
  try {
    if (preference === DEFAULT_THEME) window.localStorage.removeItem(THEME_STORAGE_KEY)
    else window.localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Storage may be blocked (private mode): the theme still applies for this visit.
  }
  current = preference
  applyTheme(preference)
  notify()
}

let systemListening = false

/** Applies the stored theme and follows system changes while the preference is `system`. Call once at start-up. */
export function initTheme(): void {
  current = readTheme()
  applyTheme(current)
  if (systemListening || typeof window.matchMedia !== 'function') return
  systemListening = true
  const list = window.matchMedia(DARK_QUERY)
  const onChange = () => {
    if (getTheme() === 'system') {
      applyTheme('system')
      notify()
    }
  }
  list.addEventListener?.('change', onChange)
}

export function getTheme(): ThemePreference {
  return current ?? readTheme()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The theme preference of this device and the theme it resolves to (re-renders on change). */
export function useThemePreference(): { preference: ThemePreference; resolved: ResolvedTheme } {
  const preference = useSyncExternalStore(subscribe, getTheme, () => DEFAULT_THEME)
  const resolved = useSyncExternalStore(
    subscribe,
    () => resolveTheme(getTheme()),
    () => 'light' as ResolvedTheme,
  )
  return { preference, resolved }
}

/** Test helper: forget the in-memory value so the next read comes from storage. */
export function resetThemeForTests(): void {
  current = null
  delete document.documentElement.dataset.theme
  document.documentElement.style.colorScheme = ''
}
