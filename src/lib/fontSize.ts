import { useSyncExternalStore } from 'react'

/**
 * Reading size (Phase 14): Small / Default / Large / Extra large. Stored on this device
 * (`lw.fontSize`) and applied as `<html data-font-size>`; the sizes are in `styles/index.css`.
 * Phase 15: also synchronised with the server preference `font_size` (`AppearanceSync`).
 */
export const FONT_SIZES = ['small', 'default', 'large', 'xlarge'] as const
export type FontSize = (typeof FONT_SIZES)[number]

const KEY = 'lw.fontSize'

export function isFontSize(value: unknown): value is FontSize {
  return typeof value === 'string' && (FONT_SIZES as readonly string[]).includes(value)
}

export function readFontSize(): FontSize {
  try {
    const value = window.localStorage.getItem(KEY)
    return isFontSize(value) ? value : 'default'
  } catch {
    return 'default'
  }
}

export function applyFontSize(size: FontSize): void {
  const root = document.documentElement
  if (size === 'default') delete root.dataset.fontSize
  else root.dataset.fontSize = size
}

const listeners = new Set<() => void>()

export function setFontSize(size: FontSize): void {
  try {
    if (size === 'default') window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, size)
  } catch {
    // Storage may be blocked (private mode): the size still applies for this visit.
  }
  applyFontSize(size)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The reading size of this device (re-renders when it changes anywhere in the app). */
export function useFontSizeValue(): FontSize {
  return useSyncExternalStore(subscribe, readFontSize, () => 'default' as FontSize)
}
