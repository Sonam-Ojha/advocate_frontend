import { createContext, useContext } from 'react'

export type ToastTone = 'info' | 'success' | 'warning' | 'danger'

export interface ToastOptions {
  title: string
  description?: string
  tone?: ToastTone
  /** Milliseconds before it closes by itself; 0 keeps it until dismissed. Default 5 s (danger: 8 s). */
  duration?: number
  /** One optional action (e.g. "Undo", "View"). */
  action?: { label: string; onClick: () => void }
}

export interface ToastItem extends ToastOptions {
  id: number
}

export interface ToastApi {
  show: (options: ToastOptions) => number
  dismiss: (id: number) => void
}

const noop: ToastApi = { show: () => 0, dismiss: () => undefined }
export const ToastContext = createContext<ToastApi>(noop)

/** Shows short confirmations and errors (`show({ title, tone })`). Outside a provider it does nothing. */
export function useToast(): ToastApi {
  return useContext(ToastContext)
}
