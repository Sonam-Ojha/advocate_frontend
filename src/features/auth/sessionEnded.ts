import { useSyncExternalStore } from 'react'
import { sessionEndedNotice, subscribeSessionEndedNotice } from '@/lib/api/sessionEvents'

/** True after this website session was ended elsewhere (401 `session_ended`), until the person signs in again. */
export function useSessionEnded(): boolean {
  return useSyncExternalStore(subscribeSessionEndedNotice, sessionEndedNotice, sessionEndedNotice)
}
