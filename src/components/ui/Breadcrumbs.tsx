import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

export interface Crumb {
  label: string
  to: string
}

/**
 * Trail of the pages above a detail page (Phase 15, D8), e.g. Dashboard › Cases. The current page is
 * the `h1` right below, so it is not repeated here.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const { t } = useTranslation()
  if (items.length === 0) return null
  return (
    <nav aria-label={t('ui.breadcrumb')} className={cn('-mb-2 min-w-0', className)} data-testid="breadcrumbs">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {items.map((item, index) => (
          <li key={item.to} className="flex min-w-0 items-center gap-1">
            {index > 0 ? <ChevronRight size={14} aria-hidden className="shrink-0 text-muted" /> : null}
            <Link to={item.to} className="truncate rounded-sm font-medium text-muted-strong hover:text-primary hover:underline">
              {item.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
