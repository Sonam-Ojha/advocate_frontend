import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'
import { IconButton } from './IconButton'
import { trapTab } from './modal'

interface DialogProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  /** Accessible name of the close button. */
  closeLabel: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** `drawer` slides in from the right on wide screens (full screen on phones). */
  variant?: 'dialog' | 'drawer'
}

const sizes = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' }

/**
 * Modal dialog: a solid surface over a dimmed page, Escape and the close button
 * close it, focus moves inside on open and returns to the opener on close; Tab stays inside (Phase 15).
 */
export function Dialog({ open, title, description, closeLabel, onClose, children, footer, size = 'md', variant = 'dialog' }: DialogProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const focusable = panel.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-dialog-close])')
    ;(focusable ?? panel.current)?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        closeRef.current()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [open])

  if (!open) return null
  const drawer = variant === 'drawer'
  return createPortal(
    <div className={cn('fixed inset-0 z-50 flex bg-overlay', drawer ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-4')}>
      <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => trapTab(event, panel.current)}
        className={cn(
          'relative flex max-h-dvh w-full flex-col bg-surface shadow-raised focus:outline-none',
          drawer ? 'h-dvh animate-slide-in-right sm:max-w-md' : cn('max-h-[90dvh] animate-pop-in rounded-t-card sm:rounded-card', sizes[size]),
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-foreground">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
          </div>
          <IconButton icon={X} label={closeLabel} onClick={onClose} className="-mt-2 -mr-2 shrink-0" data-dialog-close />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
