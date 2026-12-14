import { Megaphone, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, ButtonLink, Card, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, Table, type TableColumn } from '@/components/ui'
import { audienceLabel, audienceOfRoles } from '@/features/admin/audience'
import { useAdminAccess } from '@/features/admin/access'
import { announcementPriorityTone, announcementStateTone } from '@/features/admin/content/format'
import { useAdminAnnouncements } from '@/features/admin/content/queries'
import { ANNOUNCEMENT_PRIORITIES, ANNOUNCEMENT_STATES, ANNOUNCEMENT_TYPES, type AdminAnnouncement } from '@/features/admin/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** Super Admin: announcements (Phase 16, group C) — drafts, scheduled, live, ended and archived, with filters. */
export function AdminAnnouncementsPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const [search, setSearch] = useState('')
  const [state, setState] = useState('')
  const [type, setType] = useState('')
  const [priority, setPriority] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAdminAnnouncements({ search: q, state, type, priority, page })
  const filtered = Boolean(q || state || type || priority)
  const language = i18n.resolvedLanguage
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setPage(1)
  }

  const columns: TableColumn<AdminAnnouncement>[] = [
    {
      key: 'title',
      header: t('adminContent.announcements.table.title'),
      cell: (item) => (
        <div className="min-w-48">
          <Link to={paths.admin.announcement(item.uuid)} className="font-medium break-words text-foreground hover:text-primary hover:underline">
            {item.title_en}
          </Link>
          <p className="text-xs text-muted">{t(`adminContent.announcements.types.${item.type}`)}</p>
        </div>
      ),
    },
    {
      key: 'audience',
      header: t('adminContent.announcements.table.audience'),
      hideBelow: 'md',
      cell: (item) => (
        <span className="text-muted-strong">
          {audienceLabel(t, audienceOfRoles(item.audience.roles))}
          {item.audience.plans.length > 0 ? ` · ${t('adminContent.announcements.plansCount', { count: item.audience.plans.length })}` : ''}
          {item.audience.verified_only ? ` · ${t('adminContent.announcements.verifiedOnlyShort')}` : ''}
        </span>
      ),
    },
    {
      key: 'priority',
      header: t('adminContent.announcements.table.priority'),
      hideBelow: 'sm',
      cell: (item) => <Badge tone={announcementPriorityTone[item.priority]}>{t(`adminContent.announcements.priorities.${item.priority}`)}</Badge>,
    },
    {
      key: 'dates',
      header: t('adminContent.announcements.table.window'),
      hideBelow: 'lg',
      className: 'whitespace-nowrap',
      cell: (item) => (
        <span className="text-xs text-muted">
          {formatDateTime(item.starts_at ?? item.published_at, language) || t('adminContent.announcements.onPublish')}
          {' → '}
          {formatDateTime(item.ends_at, language) || t('adminContent.announcements.noEnd')}
        </span>
      ),
    },
    {
      key: 'state',
      header: t('adminContent.announcements.table.state'),
      cell: (item) => <Badge tone={announcementStateTone[item.state]}>{t(`adminContent.announcements.states.${item.state}`)}</Badge>,
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-announcements">
      <PageHeader
        title={t('adminContent.announcements.title')}
        description={t('adminContent.announcements.description')}
        actions={
          can('announcements.create') ? (
            <ButtonLink to={paths.admin.announcement('new')} icon={Plus}>
              {t('adminContent.announcements.create')}
            </ButtonLink>
          ) : null
        }
      />
      <FilterBar label={t('adminContent.filters')}>
        <SearchField
          label={t('adminContent.announcements.search')}
          showLabel
          value={search}
          onChange={reset(setSearch)}
          className="sm:col-span-2 lg:w-72"
        />
        <Select label={t('adminContent.announcements.table.state')} value={state} onChange={(e) => reset(setState)(e.target.value)}>
          <option value="">{t('adminContent.any')}</option>
          {ANNOUNCEMENT_STATES.map((value) => (
            <option key={value} value={value}>
              {t(`adminContent.announcements.states.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('adminContent.announcements.type')} value={type} onChange={(e) => reset(setType)(e.target.value)}>
          <option value="">{t('adminContent.any')}</option>
          {ANNOUNCEMENT_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`adminContent.announcements.types.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('adminContent.announcements.table.priority')} value={priority} onChange={(e) => reset(setPriority)(e.target.value)}>
          <option value="">{t('adminContent.any')}</option>
          {ANNOUNCEMENT_PRIORITIES.map((value) => (
            <option key={value} value={value}>
              {t(`adminContent.announcements.priorities.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : Megaphone}
            title={t(filtered ? 'adminContent.noMatchTitle' : 'adminContent.announcements.emptyTitle')}
            description={t(filtered ? 'adminContent.noMatch' : 'adminContent.announcements.empty')}
          />
        </Card>
      ) : (
        <Table<AdminAnnouncement>
          caption={t('adminContent.announcements.title')}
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
