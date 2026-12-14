import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'

interface FabProps {
  icon: LucideIcon
  /** Accessible name; shown as text from `md` when `extended`. */
  label: string
  to?: string
  onClick?: () => void
  /** Show the label next to the icon on wider screens. */
  extended?: boolean
  className?: string
  /** Onboarding anchor (`data-tour`). */
  tour?: string
}

/**
 * Floating action button (Phase 15). Sits above the phone bottom navigation (and its safe area) and in
 * the bottom-right corner from 768px. One per screen; never covers the toast region (toasts stack above).
 */
export function FloatingActionButton({ icon: Icon, label, to, onClick, extended = false, className, tour }: FabProps) {
  const classes = cn(
    'fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 inline-flex h-14 min-w-14 items-center justify-center gap-2 rounded-pill bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-raised transition-colors',
    'hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none md:right-6 md:bottom-6',
    className,
  )
  const content = (
    <>
      <Icon size={22} aria-hidden />
      {extended ? <span className="hidden md:inline">{label}</span> : null}
    </>
  )
  if (to) {
    return (
      <Link to={to} aria-label={label} title={label} className={classes} data-tour={tour} data-testid="fab">
        {content}
      </Link>
    )
  }
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={classes} data-tour={tour} data-testid="fab">
      {content}
    </button>
  )
}
