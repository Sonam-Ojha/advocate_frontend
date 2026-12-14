import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Card, CardBody, CardHeader } from './Card'

/**
 * Filter bar above a list or table (Phase 15): one solid surface holding the search field and the
 * filters. One column on phones, two on small tablets, a wrapping row on desktop; every control keeps
 * its visible label.
 */
export function FilterBar({ children, className, label, ...props }: HTMLAttributes<HTMLDivElement> & { label?: string }) {
  return (
    <div
      role={label ? 'search' : undefined}
      aria-label={label}
      className={cn(
        'grid grid-cols-1 gap-3 rounded-card border border-border bg-surface p-3 shadow-card sm:grid-cols-2 sm:p-4 lg:flex lg:flex-wrap lg:items-end',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * A titled section of a form (Phase 15): a card with a heading, optional description and a responsive
 * field grid (`columns` from `sm` / `xl`). Field spacing is the same on every form.
 */
export function FormSection({
  title,
  description,
  action,
  columns = 2,
  children,
  className,
  bodyClassName,
  id,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  columns?: 1 | 2 | 3
  children: ReactNode
  className?: string
  bodyClassName?: string
  id?: string
}) {
  const grid = columns === 1 ? 'grid-cols-1' : columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
  return (
    <Card role="group" aria-labelledby={id} className={className}>
      <CardHeader id={id} title={title} description={description} action={action} />
      <CardBody className={cn('grid gap-4', grid, bodyClassName)}>{children}</CardBody>
    </Card>
  )
}

/**
 * The action row at the end of a form (Phase 15). `sticky` keeps it in view while a long form scrolls:
 * above the phone bottom navigation, at the bottom edge on larger screens. Cancel first, the primary
 * action last (on phones the primary action is on top).
 */
export function FormActions({ children, sticky = false, className, note }: { children: ReactNode; sticky?: boolean; className?: string; note?: ReactNode }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end',
        sticky && 'sticky bottom-20 z-10 rounded-card border border-border bg-surface p-3 shadow-raised md:bottom-4',
        className,
      )}
      data-testid="form-actions"
    >
      {note ? <p className="min-w-0 text-sm text-muted sm:mr-auto">{note}</p> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-end">{children}</div>
    </div>
  )
}

/** Section heading inside a page (between cards): a small title and an optional action. */
export function SectionHeader({ title, description, action, id, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; id?: string; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0 basis-full sm:flex-1">
        <h2 id={id} className="text-lg font-semibold text-foreground">
          {title}
        </h2>
        {description ? <p className="mt-0.5 text-sm text-muted-strong">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  )
}
