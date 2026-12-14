import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { Button } from './Button'

interface PaginationProps {
  page: number
  lastPage: number
  total: number
  perPage: number
  onChange: (page: number) => void
  className?: string
}

/** "Showing 16–30 of 42" with previous/next buttons. Hidden when everything fits on one page. */
export function Pagination({ page, lastPage, total, perPage, onChange, className }: PaginationProps) {
  const { t } = useTranslation()
  if (lastPage <= 1) return null
  const from = (page - 1) * perPage + 1
  const to = Math.min(total, page * perPage)

  return (
    <nav aria-label={t('ui.pagination.label')} className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <p className="text-sm text-muted" aria-live="polite">
        {t('ui.pagination.summary', { from, to, total })}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          {t('ui.pagination.previous')}
        </Button>
        <span className="text-sm text-muted">{t('ui.pagination.page', { page, last: lastPage })}</span>
        <Button variant="secondary" size="sm" iconRight={ChevronRight} disabled={page >= lastPage} onClick={() => onChange(page + 1)}>
          {t('ui.pagination.next')}
        </Button>
      </div>
    </nav>
  )
}
