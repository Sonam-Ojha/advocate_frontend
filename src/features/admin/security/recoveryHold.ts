import { useSyncExternalStore } from 'react'

/**
 * Phase 19 (D1): after the first two-factor setup the console is already open on the server, but the admin must see (and
 * confirm saving) the recovery codes before entering it. While this hold is on, the admin sign-in page is not left.
 */
let held = false
const listeners = new Set<() => void>()

export function setRecoveryHold(value: boolean): void {
  if (held === value) return
  held = value
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const read = () => held

export function useRecoveryHold(): boolean {
  return useSyncExternalStore(subscribe, read, read)
}
