/**
 * The practice (independent practice or chamber) the advocate works in.
 * Stored in localStorage (`lw.practice`) and sent as the `X-Practice` header
 * by `apiRequest` / `apiBlob` (see docs/CHAMBERS.md). No value = the user's
 * default practice on the server.
 */
export const PRACTICE_STORAGE_KEY = 'lw.practice'

type Listener = () => void

const listeners = new Set<Listener>()
const unavailableListeners = new Set<(uuid: string) => void>()

export function getSelectedPractice(): string | null {
  try {
    return localStorage.getItem(PRACTICE_STORAGE_KEY) || null
  } catch {
    return null
  }
}

/** Stores (or with `null` forgets) the selected practice and notifies subscribers. */
export function setSelectedPractice(uuid: string | null): void {
  try {
    if (uuid) localStorage.setItem(PRACTICE_STORAGE_KEY, uuid)
    else localStorage.removeItem(PRACTICE_STORAGE_KEY)
  } catch {
    // Storage unavailable (private mode): the default practice is used.
  }
  listeners.forEach((listener) => listener())
}

/** For `useSyncExternalStore`: changes in this tab and in other tabs. */
export function subscribeSelectedPractice(listener: Listener): () => void {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === PRACTICE_STORAGE_KEY || event.key === null) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/**
 * Called by the API client when the server answers 403 `practice_unavailable`
 * for the practice we sent (the user was removed, left, or it was suspended):
 * the selection is forgotten and listeners refresh the practice list.
 */
export function reportPracticeUnavailable(uuid: string): void {
  if (getSelectedPractice() !== uuid) return
  setSelectedPractice(null)
  // After the failing request has settled, so listeners can safely reload data.
  setTimeout(() => unavailableListeners.forEach((listener) => listener(uuid)), 0)
}

export function onPracticeUnavailable(listener: (uuid: string) => void): () => void {
  unavailableListeners.add(listener)
  return () => {
    unavailableListeners.delete(listener)
  }
}
