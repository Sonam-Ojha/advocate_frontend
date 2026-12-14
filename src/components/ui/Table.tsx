import { ArrowDown, ArrowUp, ArrowUpDown, Inbox, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { Skeleton } from './Skeleton'

export type SortDirection = 'asc' | 'desc'
export interface SortState {
  key: string
  direction: SortDirection
}

export interface TableColumn<T> {
  key: string
  header: ReactNode
  /** Plain-text name for the sort button's label (defaults to `header` when it is a string). */
  label?: string
  cell: (row: T) => ReactNode
  sortable?: boolean
  align?: 'left' | 'right' | 'center'
  /** Hide the column below a width (phones keep the essentials). */
  hideBelow?: 'sm' | 'md' | 'lg'
  className?: string
}

interface TableProps<T> {
  /** Accessible name of the table (visually hidden caption). */
  caption: string
  columns: TableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  /** Placeholder rows while loading. */
  skeletonRows?: number
  /** Current sort (the server sorts; the table only reports clicks). */
  sort?: SortState | null
  onSortChange?: (sort: SortState) => void
  empty?: { icon?: LucideIcon; title: ReactNode; description?: ReactNode; action?: ReactNode }
  /** Content under the table inside the card (e.g. Pagination). */
  footer?: ReactNode
  className?: string
}

const hide = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' }
const alignment = { left: 'text-left', right: 'text-right', center: 'text-center' }

/**
 * Data table inside a card (Phase 15). Wide tables scroll sideways inside the card, never the page;
 * sortable headers are buttons with `aria-sort`; loading shows skeleton rows; no rows shows an honest
 * empty state.
 */
export function Table<T>({ caption, columns, rows, rowKey, loading = false, skeletonRows = 5, sort, onSortChange, empty, footer, className }: TableProps<T>) {
  const { t } = useTranslation()

  const headerCell = (column: TableColumn<T>) => {
    const active = sort?.key === column.key
    const ariaSort = active ? (sort?.direction === 'asc' ? 'ascending' : 'descending') : column.sortable ? 'none' : undefined
    const name = column.label ?? (typeof column.header === 'string' ? column.header : column.key)
    const Icon = active ? (sort?.direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
    return (
      <th
        key={column.key}
        scope="col"
        aria-sort={ariaSort}
        className={cn(
          'px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-muted-strong uppercase',
          alignment[column.align ?? 'left'],
          column.hideBelow && hide[column.hideBelow],
          column.className,
        )}
      >
        {column.sortable && onSortChange ? (
          <button
            type="button"
            onClick={() => onSortChange({ key: column.key, direction: active && sort?.direction === 'asc' ? 'desc' : 'asc' })}
            className="inline-flex items-center gap-1 rounded-sm uppercase hover:text-foreground"
            aria-label={t('ui.table.sortBy', { column: name })}
          >
            {column.header}
            <Icon size={14} aria-hidden className={active ? 'text-primary' : 'text-muted'} />
          </button>
        ) : (
          column.header
        )}
      </th>
    )
  }

  const showEmpty = !loading && rows.length === 0
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="overflow-x-auto" data-testid="table-scroll">
        <table className="w-full min-w-full border-collapse text-sm" aria-busy={loading || undefined}>
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-border bg-surface-muted">
            <tr>{columns.map(headerCell)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading
              ? Array.from({ length: skeletonRows }, (_, index) => (
                  <tr key={`skeleton-${index}`} aria-hidden data-testid="table-skeleton-row">
                    {columns.map((column) => (
                      <td key={column.key} className={cn('px-4 py-3.5', column.hideBelow && hide[column.hideBelow])}>
                        <Skeleton className="h-3.5 w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={rowKey(row)} className="transition-colors hover:bg-surface-muted">
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn('px-4 py-3 align-middle text-foreground', alignment[column.align ?? 'left'], column.hideBelow && hide[column.hideBelow], column.className)}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {loading ? <span className="sr-only" role="status">{t('ui.table.loading')}</span> : null}
      {showEmpty ? (
        <EmptyState icon={empty?.icon ?? Inbox} title={empty?.title ?? t('ui.table.empty')} description={empty?.description} action={empty?.action} as="h3" className="py-10" />
      ) : null}
      {footer ? <div className="border-t border-border px-4 py-3">{footer}</div> : null}
    </Card>
  )
}
