import { Clock, Inbox, LifeBuoy, Search, Timer, UserX } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Card, Checkbox, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, StatCard, Table, type TableColumn, useFilterPanel } from '@/components/ui'
import { adminTicketStatus, formatDuration, supportPriorityTone, ticketStatusTone } from '@/features/admin/content/format'
import { useAdminTickets, useSupportStatistics } from '@/features/admin/content/queries'
import { SUPPORT_CATEGORIES, SUPPORT_PRIORITIES, SUPPORT_STATUSES, type AdminTicketSummary } from '@/features/admin/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** Super Admin: the support queue (Phase 16, group C) — response-time figures for the last 30 days and the filtered list. */
export function SupportTicketsPage() {
  const filterPanel = useFilterPanel('support-tickets-page-filters')
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('unfinished')
  const [priority, setPriority] = useState('')
  const [category, setCategory] = useState('')
  const [assignee, setAssignee] = useState('')
  const [unassigned, setUnassigned] = useState(false)
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAdminTickets({ search: q, status, priority, category, assignee, unassigned: unassigned ? 1 : undefined, page })
  const statistics = useSupportStatistics()
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || status || priority || category || assignee || unassigned)
  const change = (set: (value: string) => void) => (value: string) => {
    set(value)
    setPage(1)
  }

  const columns: TableColumn<AdminTicketSummary>[] = [
    {
      key: 'ticket',
      header: t('adminContent.support.table.ticket'),
      cell: (ticket) => (
        <div className="min-w-48">
          <Link to={paths.admin.supportTicket(ticket.uuid)} className="font-medium break-words text-foreground hover:text-primary hover:underline">
            {ticket.subject}
          </Link>
          <p className="text-xs text-muted">
            {ticket.number} · {t(`supportCenter.categories.${ticket.category}`)}
          </p>
        </div>
      ),
    },
    {
      key: 'requester',
      header: t('adminContent.support.table.requester'),
      hideBelow: 'md',
      cell: (ticket) =>
        ticket.requester ? (
          <div className="min-w-36">
            <p className="text-foreground">{ticket.requester.name}</p>
            <p className="text-xs break-words text-muted">
              {ticket.requester.role ? t(`adminFeatures.roles.${ticket.requester.role}`, { defaultValue: ticket.requester.role }) : ''}
            </p>
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'priority',
      header: t('adminContent.support.table.priority'),
      hideBelow: 'sm',
      cell: (ticket) => <Badge tone={supportPriorityTone[ticket.priority]}>{t(`supportCenter.priorities.${ticket.priority}`)}</Badge>,
    },
    {
      key: 'assignee',
      header: t('adminContent.support.table.assignee'),
      hideBelow: 'lg',
      cell: (ticket) => <span className="text-muted-strong">{ticket.assignee?.name ?? t('adminContent.support.unassigned')}</span>,
    },
    {
      key: 'activity',
      header: t('adminContent.support.table.activity'),
      hideBelow: 'lg',
      className: 'whitespace-nowrap',
      cell: (ticket) => <span className="text-xs text-muted">{formatDateTime(ticket.last_activity_at ?? ticket.created_at, language)}</span>,
    },
    {
      key: 'status',
      header: t('adminContent.support.table.status'),
      cell: (ticket) => <Badge tone={ticketStatusTone[ticket.status]}>{adminTicketStatus(t, ticket.status)}</Badge>,
    },
  ]

  const stats = statistics.data
  return (
    <div className="flex flex-col gap-6" data-testid="admin-support">
      <PageHeader actions={filterPanel.button} title={t('adminContent.support.title')} />
      {stats ? (
        <section aria-label={t('adminContent.support.statistics', { from: stats.from, to: stats.to })} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="support-statistics">
          <StatCard icon={Inbox} label={t('adminContent.support.stats.openNow')} value={stats.open_now} />
          <StatCard icon={UserX} tone="warning" label={t('adminContent.support.stats.unassignedNow')} value={stats.unassigned_now} />
          <StatCard
            icon={Timer}
            tone="accent"
            label={t('adminContent.support.stats.firstResponse')}
            value={formatDuration(stats.totals.average_first_response_seconds, t)}
            footer={t('adminContent.support.stats.last30', { created: stats.totals.created })}
          />
          <StatCard
            icon={Clock}
            tone="success"
            label={t('adminContent.support.stats.resolution')}
            value={formatDuration(stats.totals.average_resolution_seconds, t)}
            footer={t('adminContent.support.stats.resolvedCount', { count: stats.totals.resolved })}
          />
        </section>
      ) : null}
      {filterPanel.wrap(
        <FilterBar label={t('adminContent.filters')}>
          <SearchField
            label={t('adminContent.support.search')}
            showLabel
            value={search}
            placeholder={t('adminContent.support.searchPlaceholder')}
            onChange={change(setSearch)}
            className="sm:col-span-2 lg:w-72"
          />
          <Select label={t('adminContent.support.table.status')} value={status} onChange={(e) => change(setStatus)(e.target.value)}>
            <option value="">{t('adminContent.any')}</option>
            <option value="unfinished">{t('adminContent.support.unfinished')}</option>
            {SUPPORT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {adminTicketStatus(t, value)}
              </option>
            ))}
          </Select>
          <Select label={t('adminContent.support.table.priority')} value={priority} onChange={(e) => change(setPriority)(e.target.value)}>
            <option value="">{t('adminContent.any')}</option>
            {SUPPORT_PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {t(`supportCenter.priorities.${value}`)}
              </option>
            ))}
          </Select>
          <Select label={t('supportCenter.category')} value={category} onChange={(e) => change(setCategory)(e.target.value)}>
            <option value="">{t('adminContent.any')}</option>
            {SUPPORT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(`supportCenter.categories.${value}`)}
              </option>
            ))}
          </Select>
          {query.data && query.data.options.assignees.length > 0 ? (
            <Select label={t('adminContent.support.table.assignee')} value={assignee} disabled={unassigned} onChange={(e) => change(setAssignee)(e.target.value)}>
              <option value="">{t('adminContent.anyone')}</option>
              {query.data.options.assignees.map((admin) => (
                <option key={admin.uuid} value={admin.uuid}>
                  {admin.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Checkbox
            label={t('adminContent.support.onlyUnassigned')}
            checked={unassigned}
            onChange={(e) => {
              setUnassigned(e.target.checked)
              if (e.target.checked) setAssignee('')
              setPage(1)
            }}
            className="lg:h-11"
          />
        </FilterBar>
      )}
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : LifeBuoy}
            title={t(filtered ? 'adminContent.noMatchTitle' : 'adminContent.support.emptyTitle')}
            description={t(filtered ? 'adminContent.noMatch' : 'adminContent.support.empty')}
          />
        </Card>
      ) : (
        <Table<AdminTicketSummary>
          caption={t('adminContent.support.title')}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            query.data.pagination.last_page > 1 ? (
              <Pagination
                page={query.data.pagination.page}
                lastPage={query.data.pagination.last_page}
                total={query.data.pagination.total}
                perPage={query.data.pagination.per_page}
                onChange={setPage}
              />
            ) : undefined
          }
        />
      )}
    </div>
  )
}
