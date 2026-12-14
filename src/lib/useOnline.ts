import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

const snapshot = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)

/** Whether the browser reports a network connection (`navigator.onLine` + online / offline events). */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => true)
}
