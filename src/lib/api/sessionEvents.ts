/**
 * Phase 19 (docs/SECURITY_CENTER.md): refusals that concern the whole session rather than one request.
 *
 * - 401 `session_ended`: this website session was ended elsewhere (sign out everywhere, the devices list, a password change,
 *   an admin). The auth provider forgets the user and the sign-in page explains why.
 *
 * The API client reports them here after the failing request has settled; the request itself still fails normally.
 */
export type SessionRefusal = 'session_ended'

const listeners = new Set<(refusal: SessionRefusal) => void>()

export function sessionRefusal(status: number, code: string): SessionRefusal | null {
  return status === 401 && code === 'session_ended' ? 'session_ended' : null
}

export function reportSessionRefusal(refusal: SessionRefusal): void {
  setTimeout(() => listeners.forEach((listener) => listener(refusal)), 0)
}

export function onSessionRefusal(listener: (refusal: SessionRefusal) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** "Your session was ended" notice for the next sign-in page (kept until the person signs in again or dismisses it). */
let ended = false
const noticeListeners = new Set<() => void>()

export function setSessionEndedNotice(value: boolean): void {
  if (ended === value) return
  ended = value
  noticeListeners.forEach((listener) => listener())
}

export function sessionEndedNotice(): boolean {
  return ended
}

export function subscribeSessionEndedNotice(listener: () => void): () => void {
  noticeListeners.add(listener)
  return () => {
    noticeListeners.delete(listener)
  }
}
