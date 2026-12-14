import { cn } from '@/lib/cn'

/** Grey placeholder block shown while content loads (decorative: hidden from assistive technology). */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block animate-pulse rounded-sm bg-surface-muted', className)} />
}

/** A list of placeholder rows with an avatar, a title line and a text line. */
export function SkeletonRows({ rows = 5, label, avatar = true, className }: { rows?: number; label: string; avatar?: boolean; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn('flex flex-col', className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-3">
          {avatar ? <Skeleton className="size-10 shrink-0 rounded-pill" /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Alias of `SkeletonRows` (Phase 15 preset name). */
export const SkeletonList = SkeletonRows

/** One card: icon tile, heading and a few lines. */
export function SkeletonCard({ label, lines = 3, className }: { label?: string; lines?: number; className?: string }) {
  return (
    <div role={label ? 'status' : undefined} aria-label={label} className={cn('rounded-card border border-border bg-surface p-5 shadow-card sm:p-6', className)}>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 shrink-0 rounded-control" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-2.5">
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton key={index} className={cn('h-3', index === lines - 1 ? 'w-3/5' : 'w-full')} />
        ))}
      </div>
    </div>
  )
}

/** A table-shaped placeholder inside a card. */
export function SkeletonTable({ label, rows = 5, columns = 4, className }: { label: string; rows?: number; columns?: number; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn('overflow-hidden rounded-card border border-border bg-surface shadow-card', className)}>
      <div className="flex gap-4 border-b border-border bg-surface-muted px-4 py-3">
        {Array.from({ length: columns }, (_, index) => (
          <Skeleton key={index} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex gap-4 border-b border-border px-4 py-3.5 last:border-b-0">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className={cn('h-3.5 flex-1', index === 0 && 'flex-[2]')} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Dashboard placeholder: a figures row and a grid of cards (same grid as the dashboards). */
export function SkeletonDashboard({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn('flex flex-col gap-4 lg:gap-6', className)}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-20 rounded-card" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <SkeletonCard key={index} className={index === 0 ? 'md:col-span-2' : undefined} />
        ))}
      </div>
    </div>
  )
}

/** Profile placeholder: avatar, name and detail rows. */
export function SkeletonProfile({ label, className }: { label?: string; className?: string }) {
  return (
    <div role={label ? 'status' : undefined} aria-label={label} className={cn('rounded-card border border-border bg-surface p-6 shadow-card', className)}>
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 shrink-0 rounded-pill" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-3.5 w-1/4" />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-1/4" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  )
}
