import { X } from 'lucide-react'
import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'
import { IconButton } from './IconButton'
import { trapTab, useModalSurface } from './modal'

interface SheetProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  /** Accessible name of the close button. */
  closeLabel: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** CSS selector of the element to focus on open (default: the panel itself). */
  initialFocus?: string
  className?: string
}

function SheetHeader({ titleId, title, description, closeLabel, onClose }: { titleId: string; title: ReactNode; description?: ReactNode; closeLabel: string; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
      <div className="min-w-0">
        <h2 id={titleId} className="text-base font-semibold text-foreground">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      <IconButton icon={X} label={closeLabel} onClick={onClose} className="-mt-2 -mr-2 shrink-0" />
    </div>
  )
}

/**
 * Side panel (filters, details, navigation) over a dimmed page. A modal dialog: focus moves in and is
 * kept inside (Tab cycles), Escape / the close button / a click on the dimmed page close it, focus
 * returns to the opener.
 */
export function Drawer({ side = 'right', width = 'md', ...props }: SheetProps & { side?: 'left' | 'right'; width?: 'sm' | 'md' | 'lg' }) {
  const { open, title, description, closeLabel, onClose, children, footer, initialFocus, className } = props
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  useModalSurface(open, panel, onClose, initialFocus)
  if (!open) return null
  return createPortal(
    <div className={cn('fixed inset-0 z-50 flex animate-fade-in bg-overlay', side === 'right' ? 'justify-end' : 'justify-start')}>
      <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => trapTab(event, panel.current)}
        className={cn(
          'relative flex h-dvh w-full flex-col bg-surface shadow-raised focus:outline-none',
          { sm: 'max-w-xs', md: 'max-w-md', lg: 'max-w-xl' }[width],
          side === 'right' ? 'animate-slide-in-right border-l' : 'animate-slide-in-left border-r',
          'border-border',
          className,
        )}
        data-testid="drawer"
      >
        <SheetHeader titleId={titleId} title={title} description={description} closeLabel={closeLabel} onClose={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

/**
 * Sheet that rises from the bottom edge (phones: actions, pickers, short forms). Same modal behaviour
 * as `Drawer`; at most 85% of the screen tall, the content scrolls, the safe area is respected.
 */
export function BottomSheet(props: SheetProps) {
  const { open, title, description, closeLabel, onClose, children, footer, initialFocus, className } = props
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  useModalSurface(open, panel, onClose, initialFocus)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-overlay">
      <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => trapTab(event, panel.current)}
        className={cn(
          'relative flex max-h-[85dvh] w-full animate-slide-in-up flex-col rounded-t-card border-t border-border bg-surface shadow-raised focus:outline-none sm:max-w-lg',
          className,
        )}
        data-testid="bottom-sheet"
      >
        <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-pill bg-border-strong" />
        <SheetHeader titleId={titleId} title={title} description={description} closeLabel={closeLabel} onClose={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
