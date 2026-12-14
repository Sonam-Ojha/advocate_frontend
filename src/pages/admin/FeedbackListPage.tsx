import { Copy, Lightbulb, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Card, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, Table, type TableColumn } from '@/components/ui'
import { feedbackStatusTone, supportPriorityTone } from '@/features/admin/content/format'
import { useAdminFeedbackList } from '@/features/admin/content/queries'
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES, FEEDBACK_TYPES, SUPPORT_PRIORITIES, type AdminFeedbackItem } from '@/features/admin/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** Super Admin: feedback and feature requests (Phase 16, group C) with filters and search. */
export function FeedbackListPage() {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [category, setCategory] = useState('')
  const [priority, setPriority] = useState('')
  const [duplicates, setDuplicates] = useState('exclude')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAdminFeedbackList({ search: q, status, type, category, priority, duplicates, page })
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || status || type || category || priority || duplicates)
  const change = (set: (value: string) => void) => (value: string) => {
    set(value)
    setPage(1)
  }

  const columns: TableColumn<AdminFeedbackItem>[] = [
    {
      key: 'title',
      header: t('adminContent.feedback.table.item'),
      cell: (item) => (
        <div className="min-w-48">
          <Link to={paths.admin.feedbackItem(item.uuid)} className="font-medium break-words text-foreground hover:text-primary hover:underline">
            {item.title}
          </Link>
          <p className="text-xs text-muted">
            {t(`feedbackCenter.types.${item.type}`)} · {t(`feedbackCenter.categories.${item.category}`)}
          </p>
          {item.duplicate_of ? (
            <p className="mt-1">
              <Badge icon={Copy}>{t('adminContent.feedback.duplicateOf', { title: item.duplicate_of.title })}</Badge>
            </p>
          ) : item.duplicates_count > 0 ? (
            <p className="mt-1">
              <Badge tone="accent">{t('adminContent.feedback.duplicatesCount', { count: item.duplicates_count })}</Badge>
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'requester',
      header: t('adminContent.support.table.requester'),
      hideBelow: 'md',
      cell: (item) => <span className="text-muted-strong">{item.requester?.name ?? '—'}</span>,
    },
    {
      key: 'priority',
      header: t('adminContent.support.table.priority'),
      hideBelow: 'sm',
      cell: (item) => <Badge tone={supportPriorityTone[item.priority]}>{t(`supportCenter.priorities.${item.priority}`)}</Badge>,
    },
    {
      key: 'created',
      header: t('adminContent.feedback.table.received'),
      hideBelow: 'lg',
      className: 'whitespace-nowrap',
      cell: (item) => <span className="text-xs text-muted">{formatDateTime(item.created_at, language)}</span>,
    },
    {
      key: 'status',
      header: t('adminContent.support.table.status'),
      cell: (item) => <Badge tone={feedbackStatusTone[item.status]}>{t(`feedbackCenter.statuses.${item.status}`)}</Badge>,
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-feedback">
      <PageHeader title={t('adminContent.feedback.title')} description={t('adminContent.feedback.description')} />
      <FilterBar label={t('adminContent.filters')}>
        <SearchField label={t('adminContent.feedback.search')} showLabel value={search} onChange={change(setSearch)} className="sm:col-span-2 lg:w-72" />
        <Select label={t('adminContent.support.table.status')} value={status} onChange={(e) => change(setStatus)(e.target.value)}>
          <option value="">{t('adminContent.any')}</option>
          {FEEDBACK_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`feedbackCenter.statuses.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('feedbackCenter.type')} value={type} onChange={(e) => change(setType)(e.target.value)}>
          <option value="">{t('adminContent.any')}</option>
          {FEEDBACK_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`feedbackCenter.types.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('feedbackCenter.category')} value={category} onChange={(e) => change(setCategory)(e.target.value)}>
          <option value="">{t('adminContent.any')}</option>
          {FEEDBACK_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(`feedbackCenter.categories.${value}`)}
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
        <Select label={t('adminContent.feedback.duplicates')} value={duplicates} onChange={(e) => change(setDuplicates)(e.target.value)}>
          <option value="">{t('adminContent.feedback.duplicatesAll')}</option>
          <option value="exclude">{t('adminContent.feedback.duplicatesExclude')}</option>
          <option value="only">{t('adminContent.feedback.duplicatesOnly')}</option>
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : Lightbulb}
            title={t(filtered ? 'adminContent.noMatchTitle' : 'adminContent.feedback.emptyTitle')}
            description={t(filtered ? 'adminContent.noMatch' : 'adminContent.feedback.empty')}
          />
        </Card>
      ) : (
        <Table<AdminFeedbackItem>
          caption={t('adminContent.feedback.title')}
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
