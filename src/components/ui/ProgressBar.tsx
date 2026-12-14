import { cn } from '@/lib/cn'

/** Horizontal progress (`role="progressbar"`) with token colours. */
export function ProgressBar({ value, max, label, tone = 'primary', className }: { value: number; max: number; label: string; tone?: 'primary' | 'success'; className?: string }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-2 w-full overflow-hidden rounded-pill bg-surface-muted ring-1 ring-border ring-inset', className)}
    >
      <div className={cn('h-full rounded-pill transition-[width]', tone === 'success' ? 'bg-success' : 'bg-primary')} style={{ width: `${percent}%` }} />
    </div>
  )
}
