import { Activity, Bug, CircleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, StatCard, Table, type TableColumn } from '@/components/ui'
import { ERROR_SOURCES, ERROR_STATUSES, ERROR_STATUS_TONES, SINCE_HOURS, ERROR_SORTS } from '@/features/admin/system/errors'
import { useSystemErrors } from '@/features/admin/system/queries'
import type { ErrorGroup, ErrorSource, ErrorStatus } from '@/features/admin/system/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/**
 * Super Admin: error monitoring (Phase 19, D9, docs/SYSTEM_OPERATIONS.md). Error groups from the server, the website and the apps with
 * a summary and filters; a group opens its detail page. Messages are shown as plain text. `system.view`.
 */
export function SystemErrorsPage() {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState<ErrorStatus | ''>('open')
  const [source, setSource] = useState<ErrorSource | ''>('')
  const [since, setSince] = useState<number | ''>('')
  const [sort, setSort] = useState<string>('last_seen')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const term = useDebouncedValue(search.trim(), 300)
  const query = useSystemErrors({ status, source, since_hours: since, sort, search: term, page })
  const e = 'adminSystem.errors'
  const date = (iso: string | null) => formatDateTime(iso, i18n.resolvedLanguage)
  const reset = () => setPage(1)

  const columns: TableColumn<ErrorGroup>[] = [
    {
      key: 'message',
      header: t(`${e}.columns.message`),
      cell: (row) => (
        <div className="flex min-w-56 flex-col gap-1">
          <Link to={paths.admin.systemError(row.uuid)} className="font-medium break-words text-primary hover:underline">
            {row.message}
          </Link>
          <span className="text-xs break-all text-muted">{[row.exception_class, row.route_name].filter(Boolean).join(' · ')}</span>
          {row.regressed_at && row.status === 'open' ? <span className="text-xs text-warning-strong">{t(`${e}.regressed`, { date: date(row.regressed_at) })}</span> : null}
        </div>
      ),
    },
    { key: 'source', header: t(`${e}.columns.source`), hideBelow: 'md', cell: (row) => t(`${e}.sources.${row.source}`) },
    { key: 'count', header: t(`${e}.columns.count`), align: 'right', cell: (row) => <span className="tabular-nums">{row.count}</span> },
    { key: 'last', header: t(`${e}.columns.lastSeen`), hideBelow: 'sm', cell: (row) => <span className="text-sm text-muted">{date(row.last_seen_at)}</span> },
    { key: 'status', header: t(`${e}.columns.status`), hideBelow: 'sm', cell: (row) => <Badge tone={ERROR_STATUS_TONES[row.status]}>{t(`${e}.statuses.${row.status}`)}</Badge> },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="system-errors">
      <PageHeader title={t(`${e}.title`)} description={t(`${e}.description`)} />
      {query.data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" data-testid="error-summary">
          <StatCard icon={Bug} tone={query.data.summary.open > 0 ? 'warning' : 'success'} label={t(`${e}.summary.open`)} value={query.data.summary.open} />
          <StatCard icon={CircleAlert} tone="primary" label={t(`${e}.summary.new24h`)} value={query.data.summary.new_24h} />
          <StatCard icon={Activity} tone="neutral" label={t(`${e}.summary.occurrences24h`)} value={query.data.summary.occurrences_24h} />
        </div>
      ) : null}
      <FilterBar label={t(`${e}.title`)}>
        <SearchField
          label={t(`${e}.search`)}
          value={search}
          onChange={(value) => {
            setSearch(value)
            reset()
          }}
        />
        <Select
          label={t(`${e}.filters.status`)}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as ErrorStatus | '')
            reset()
          }}
        >
          <option value="">{t('adminSystem.common.all')}</option>
          {ERROR_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`${e}.statuses.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t(`${e}.filters.source`)}
          value={source}
          onChange={(event) => {
            setSource(event.target.value as ErrorSource | '')
            reset()
          }}
        >
          <option value="">{t('adminSystem.common.all')}</option>
          {ERROR_SOURCES.map((value) => (
            <option key={value} value={value}>
              {t(`${e}.sources.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t(`${e}.filters.since`)}
          value={String(since)}
          onChange={(event) => {
            setSince(event.target.value === '' ? '' : Number(event.target.value))
            reset()
          }}
        >
          <option value="">{t(`${e}.since.any`)}</option>
          {SINCE_HOURS.map((value) => (
            <option key={value} value={value}>
              {t(`${e}.since.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t(`${e}.filters.sort`)}
          value={sort}
          onChange={(event) => {
            setSort(event.target.value)
            reset()
          }}
        >
          {ERROR_SORTS.map((value) => (
            <option key={value} value={value}>
              {t(`${e}.sorts.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.data ? (
        <Table<ErrorGroup>
          caption={t(`${e}.caption`)}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          loading={query.isFetching && query.isPlaceholderData}
          empty={{ icon: Bug, title: t(`${e}.empty`) }}
          footer={
            query.data.pagination.last_page > 1 ? (
              <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
            ) : undefined
          }
        />
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}
