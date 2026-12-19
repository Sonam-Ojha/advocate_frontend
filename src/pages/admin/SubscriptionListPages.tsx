import { CalendarClock, Hourglass, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { SubscriptionsTable } from '@/features/admin/subscriptions/components'
import { useSubscriptionLabel } from '@/features/admin/subscriptions/format'
import { useSubscriptionList, useSubscriptionPlans, type SubscriptionListKind } from '@/features/admin/subscriptions/queries'
import { SUBSCRIPTION_SOURCES, SUBSCRIPTION_STATUSES } from '@/features/admin/subscriptions/types'
import { planName } from '@/features/billing/admin/names'
import { useDebouncedValue } from '@/features/practice/hooks'

const WINDOWS = ['7', '15', '30', '60', '90'] as const

const PAGE: Record<SubscriptionListKind, { key: string; icon: typeof Users; status: string; days: string }> = {
  all: { key: 'active', icon: Users, status: 'active', days: '' },
  trials: { key: 'trials', icon: Hourglass, status: '', days: '' },
  expiring: { key: 'expiring', icon: CalendarClock, status: '', days: '30' },
}

/** Super Admin: active subscriptions (all rows, "active" first chosen). `subscriptions.view`. */
export function ActiveSubscriptionsPage() {
  return <SubscriptionListPage kind="all" />
}

/** Super Admin: free trials (running and ended). */
export function TrialSubscriptionsPage() {
  return <SubscriptionListPage kind="trials" />
}

/** Super Admin: trials and paid periods that end within the chosen days, soonest first. */
export function ExpiringSubscriptionsPage() {
  return <SubscriptionListPage kind="expiring" />
}

/**
 * One list page (Phase 17 D6, D7): filters by status, plan, source, a date window and a search on name / email / phone;
 * rows open the subscription. Account-level data only.
 */
function SubscriptionListPage({ kind }: { kind: SubscriptionListKind }) {
  const filterPanel = useFilterPanel('subscription-list-page-filters')
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = useSubscriptionLabel()
  const page0 = PAGE[kind]
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState(page0.status)
  const [plan, setPlan] = useState('')
  const [source, setSource] = useState('')
  const [range, setRange] = useState(page0.days)
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const plans = useSubscriptionPlans({}, can('plans.view'))
  const filters =
    kind === 'expiring'
      ? { search: q, status, plan, source, days: range || '30', page }
      : { search: q, status, plan, source, expiring_within: range, page }
  const query = useSubscriptionList(kind, filters)
  const filtered = Boolean(q || plan || source || (status && status !== page0.status) || (kind !== 'expiring' && range))
  const reset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setPage(1)
    }
  const title = t(`adminSubscriptions.lists.${page0.key}.title`)

  return (
    <div className="flex flex-col gap-6" data-testid={`subscriptions-${page0.key}`}>
      <PageHeader actions={filterPanel.button} title={title} />
      {filterPanel.wrap(
        <FilterBar label={t('adminSubscriptions.filters')}>
          <SearchField
            label={t('adminSubscriptions.lists.search')}
            showLabel
            value={search}
            placeholder={t('adminSubscriptions.lists.searchPlaceholder')}
            onChange={reset(setSearch)}
            className="sm:col-span-2 lg:w-72"
          />
          <Select label={t('adminSubscriptions.table.status')} value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
            <option value="">{t('adminSubscriptions.anyStatus')}</option>
            {SUBSCRIPTION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {label('statuses', value)}
              </option>
            ))}
          </Select>
          {can('plans.view') ? (
            <Select label={t('adminSubscriptions.table.plan')} value={plan} onChange={(e) => reset(setPlan)(e.target.value)}>
              <option value="">{t('adminSubscriptions.lists.anyPlan')}</option>
              {(plans.data?.plans ?? []).map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {planName(item, i18n.resolvedLanguage)}
                </option>
              ))}
            </Select>
          ) : null}
          {kind === 'all' ? (
            <Select label={t('adminSubscriptions.lists.source')} value={source} onChange={(e) => reset(setSource)(e.target.value)}>
              <option value="">{t('adminSubscriptions.lists.anySource')}</option>
              {SUBSCRIPTION_SOURCES.map((value) => (
                <option key={value} value={value}>
                  {label('sources', value)}
                </option>
              ))}
            </Select>
          ) : null}
          <Select label={t('adminSubscriptions.lists.window')} value={range} onChange={(e) => reset(setRange)(e.target.value)}>
            {kind === 'expiring' ? null : <option value="">{t('adminSubscriptions.lists.anyWindow')}</option>}
            {WINDOWS.map((value) => (
              <option key={value} value={value}>
                {t('adminSubscriptions.lists.endsWithin', { count: Number(value) })}
              </option>
            ))}
          </Select>
        </FilterBar>
      )}
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : page0.icon}
            title={t(filtered ? 'adminSubscriptions.noMatchTitle' : `adminSubscriptions.lists.${page0.key}.emptyTitle`)}
            description={t(filtered ? 'adminSubscriptions.noMatch' : `adminSubscriptions.lists.${page0.key}.empty`)}
          />
        </Card>
      ) : (
        <SubscriptionsTable
          caption={title}
          rows={query.data.items}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}
    </div>
  )
}
