import { BellRing, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Badge, ButtonLink, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, TabPanel, Table, Tabs, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { CampaignStatusBadge, EmergencyBadge, TemplatesPanel } from '@/features/admin/control/Campaigns'
import { CAMPAIGN_STATUSES } from '@/features/admin/control/constants'
import { useCampaigns } from '@/features/admin/control/queries'
import type { Campaign, CampaignStatus } from '@/features/admin/control/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

const TABS = ['campaigns', 'templates'] as const
type Tab = (typeof TABS)[number]

/**
 * Super Admin: notification campaigns (Phase 18, D9–D10, docs/NOTIFICATION_CAMPAIGNS.md) — the campaign list with status counts and the
 * saved templates. `notifications.view`; creating needs `notifications.create`, sending `notifications.send` (and the password again).
 */
export function CampaignsPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const [params, setParams] = useSearchParams()
  // `view`, not `tab`: this page is itself the Content → campaigns tab.
  const wanted = params.get('view') as Tab | null
  const tab: Tab = wanted && TABS.includes(wanted) ? wanted : 'campaigns'
  const label = t('adminControl.campaigns.tabs.label')

  return (
    <div className="flex flex-col gap-6" data-testid="campaigns">
      <PageHeader
        title={t('adminControl.campaigns.title')}
        actions={
          can('notifications.create') ? (
            <ButtonLink to={paths.admin.campaignNew} icon={Plus}>
              {t('adminControl.campaigns.new')}
            </ButtonLink>
          ) : undefined
        }
      />
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: t(`adminControl.campaigns.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'campaigns' ? { tab: 'campaigns' } : { tab: 'campaigns', view: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'campaigns' ? <CampaignList /> : <TemplatesPanel />}
      </TabPanel>
    </div>
  )
}

function CampaignList() {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState<CampaignStatus | ''>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const term = useDebouncedValue(search.trim(), 300)
  const query = useCampaigns({ status, search: term, page })
  const c = 'adminControl.campaigns'
  const date = (iso: string | null) => formatDateTime(iso, i18n.resolvedLanguage)

  const columns: TableColumn<Campaign>[] = [
    {
      key: 'title',
      header: t(`${c}.columns.title`),
      cell: (row) => (
        <div className="flex min-w-48 flex-col gap-1">
          <Link to={paths.admin.campaign(row.uuid)} className="font-medium break-words text-primary hover:underline">
            {row.title_en}
          </Link>
          {row.emergency ? <EmergencyBadge /> : null}
        </div>
      ),
    },
    { key: 'audience', header: t(`${c}.columns.audience`), cell: (row) => t(`${c}.audiences.${row.audience}`), hideBelow: 'md' },
    {
      key: 'channels',
      header: t(`${c}.columns.channels`),
      hideBelow: 'lg',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.channels.map((channel) => (
            <Badge key={channel} tone="neutral">
              {t(`${c}.channels.${channel}`)}
            </Badge>
          ))}
        </div>
      ),
    },
    { key: 'status', header: t(`${c}.columns.status`), cell: (row) => <CampaignStatusBadge status={row.status} /> },
    {
      key: 'when',
      header: t(`${c}.columns.when`),
      hideBelow: 'sm',
      cell: (row) => (
        <span className="text-sm text-muted">
          {row.status === 'scheduled' && row.scheduled_at
            ? t(`${c}.scheduledFor`, { date: date(row.scheduled_at) })
            : row.finished_at
              ? t(`${c}.sentAt`, { date: date(row.finished_at) })
              : t(`${c}.createdAt`, { date: date(row.created_at) })}
        </span>
      ),
    },
    { key: 'recipients', header: t(`${c}.columns.recipients`), align: 'right', cell: (row) => <span className="tabular-nums">{row.recipients_count}</span> },
  ]

  return (
    <div className="flex flex-col gap-4">
      {query.data ? (
        <ul className="flex flex-wrap gap-2" aria-label={t(`${c}.columns.status`)} data-testid="campaign-summary">
          {CAMPAIGN_STATUSES.map((value) => (
            <li key={value}>
              <Badge tone="neutral">{`${t(`${c}.statuses.${value}`)}: ${query.data.summary[value] ?? 0}`}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <FilterBar label={t(`${c}.title`)}>
        <SearchField
          label={t(`${c}.searchLabel`)}
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
        />
        <Select
          label={t(`${c}.columns.status`)}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as CampaignStatus | '')
            setPage(1)
          }}
        >
          <option value="">{t('adminControl.common.all')}</option>
          {CAMPAIGN_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`${c}.statuses.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.data ? (
        <>
          <Table<Campaign>
            caption={t(`${c}.tableCaption`)}
            columns={columns}
            rows={query.data.items}
            rowKey={(row) => row.uuid}
            loading={query.isFetching && query.isPlaceholderData}
            empty={{ icon: BellRing, title: t(`${c}.empty`), description: t(`${c}.emptyHelp`) }}
          />
          <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
        </>
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}
