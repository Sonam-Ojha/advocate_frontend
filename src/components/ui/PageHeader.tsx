import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { InTabContext } from './inTab'
import { cn } from '@/lib/cn'
import { Breadcrumbs, type Crumb } from './Breadcrumbs'

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Trail of the pages above a detail page (Phase 15, D8); the title is the current page. */
  breadcrumbs?: Crumb[]
  /** Badges / short facts shown under the title (status, number, …). */
  meta?: ReactNode
  className?: string
  testId?: string
}

/**
 * Page title block (Phase 15): optional breadcrumbs, the page's only `h1`, a short description in
 * `muted-strong` (it sits on the page background), an optional meta row and the primary actions on the
 * right. Titles wrap (never clip) at every text size and in Hindi.
 */
export function PageHeader({ title, description, actions, breadcrumbs, meta, className, testId }: PageHeaderProps) {
  const tab = useContext(InTabContext)
  if (tab) {
    return (
      <>
        {meta ? <div className="flex flex-wrap items-center gap-2 text-sm text-muted-strong">{meta}</div> : null}
        {actions && tab.actions ? createPortal(<div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>, tab.actions) : null}
      </>
    )
  }
  return (
    <div className={cn('flex flex-col gap-4', className)} data-testid={testId}>
      {breadcrumbs && breadcrumbs.length > 0 ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight break-words text-foreground sm:text-[28px] sm:leading-9">{title}</h1>
          {description ? <p className="mt-1 max-w-3xl text-sm text-muted-strong">{description}</p> : null}
          {meta ? <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-muted-strong">{meta}</div> : null}
        </div>
        {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2 lg:max-w-[60%] lg:justify-end">{actions}</div> : null}
      </div>
    </div>
  )
}
