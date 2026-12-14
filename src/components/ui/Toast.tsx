import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { ToastContext, type ToastItem, type ToastOptions, type ToastTone } from './toastContext'

const tones: Record<ToastTone, { icon: LucideIcon; className: string }> = {
  info: { icon: Info, className: '[&_svg.toast-icon]:text-primary' },
  success: { icon: CircleCheck, className: '[&_svg.toast-icon]:text-success-strong' },
  warning: { icon: TriangleAlert, className: '[&_svg.toast-icon]:text-warning-strong' },
  danger: { icon: CircleAlert, className: '[&_svg.toast-icon]:text-danger-strong' },
}

const MAX_VISIBLE = 4

/**
 * Toast region (Phase 15). Polite toasts are announced through a polite live region, danger toasts
 * through an assertive one (plain `aria-live` containers that are always present, so the first toast is
 * announced too). They pause while hovered or focused, can be dismissed, and sit above the phone
 * bottom navigation. Never put secrets or message text from other people in a toast.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), [])
  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++
    setItems((current) => [...current, { ...options, id }].slice(-MAX_VISIBLE))
    return id
  }, [])
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss])

  const polite = items.filter((item) => item.tone !== 'danger')
  const assertive = items.filter((item) => item.tone === 'danger')

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 bottom-20 z-[60] flex flex-col items-stretch gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
      >
        <div aria-live="polite" className="flex flex-col gap-2">
          {polite.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </div>
        <div aria-live="assertive" className="flex flex-col gap-2">
          {assertive.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const { t } = useTranslation()
  const tone = tones[item.tone ?? 'info']
  const Icon = tone.icon
  const [paused, setPaused] = useState(false)
  const duration = item.duration ?? (item.tone === 'danger' ? 8000 : 5000)

  useEffect(() => {
    if (paused || duration <= 0) return
    const timer = window.setTimeout(() => onDismiss(item.id), duration)
    return () => window.clearTimeout(timer)
  }, [paused, duration, item.id, onDismiss])

  return (
    <div
      className={cn('pointer-events-auto flex animate-pop-in gap-3 rounded-card border border-border bg-surface p-4 shadow-raised', tone.className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      data-testid="toast"
    >
      <Icon size={20} aria-hidden className="toast-icon mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{item.title}</p>
        {item.description ? <p className="mt-0.5 text-sm text-muted">{item.description}</p> : null}
        {item.action ? (
          <button
            type="button"
            onClick={() => {
              item.action?.onClick()
              onDismiss(item.id)
            }}
            className="mt-2 text-sm font-semibold text-primary hover:underline"
          >
            {item.action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={t('ui.toast.dismiss')}
        title={t('ui.toast.dismiss')}
        onClick={() => onDismiss(item.id)}
        className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface-muted hover:text-foreground"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  )
}
