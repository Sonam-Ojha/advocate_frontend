import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Surface container: 16px radius, hairline border and a subtle shadow. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-card border border-border bg-surface shadow-card', className)} {...props} />
}

interface CardHeaderProps {
  title: ReactNode
  /** Element rendered on the right (e.g. a button or menu). */
  action?: ReactNode
  /** Heading level for the title; defaults to h2. */
  as?: 'h2' | 'h3'
  id?: string
  className?: string
}

/** The card's header bar: one height on every card, the title only (no subtitle) and an optional action on the right. */
export function CardHeader({ title, action, as: Heading = 'h2', id, className }: CardHeaderProps) {
  return (
    <div className={cn('flex min-h-14 items-center justify-between gap-4 border-b border-border px-5 py-3 sm:px-6', className)}>
      <Heading id={id} className="min-w-0 text-base font-semibold text-foreground">
        {title}
      </Heading>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  )
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 sm:p-6', className)} {...props} />
}
