import { useCallback, useSyncExternalStore } from 'react'

/**
 * Whether a CSS media query matches, updated when it changes. For layouts
 * that differ in structure, not only in styling (where Tailwind breakpoints
 * suffice). Without `matchMedia` (tests, old browsers) it reports `fallback`.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!supported) return () => undefined
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query, supported],
  )
  const snapshot = () => (supported ? window.matchMedia(query).matches : fallback)
  return useSyncExternalStore(subscribe, snapshot, () => fallback)
}
