import { Plus, Search, Star, Tag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, ButtonLink, Card, EmptyState, FilterBar, PageHeader, QueryStates, Select, Table, type TableColumn, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { PlanStatusBadge, VisibilityBadge } from '@/features/admin/subscriptions/components'
import { durationText, useSubscriptionLabel } from '@/features/admin/subscriptions/format'
import { useSubscriptionPlans } from '@/features/admin/subscriptions/queries'
import { PLAN_STATUSES, PLAN_VISIBILITIES, type AdminSubscriptionPlan } from '@/features/admin/subscriptions/types'
import { planName } from '@/features/billing/admin/names'
import { formatMoney } from '@/features/billing/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: subscription plans (Phase 17 D2) — status, visibility, recommended, price, duration and subscribers.
 * Nothing is pre-filled: plans are made in the builder. `plans.view`; the builder needs `plans.edit`.
 */
export function PlansPage() {
  const filterPanel = useFilterPanel('plans-page-filters')
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = useSubscriptionLabel()
  const [status, setStatus] = useState('')
  const [visibility, setVisibility] = useState('')
  const query = useSubscriptionPlans({ status, visibility })
  const language = i18n.resolvedLanguage
  const filtered = Boolean(status || visibility)

  const columns: TableColumn<AdminSubscriptionPlan>[] = [
    {
      key: 'plan',
      header: t('adminSubscriptions.plans.table.plan'),
      cell: (plan) => (
        <div className="min-w-44">
          <p className="flex flex-wrap items-center gap-2">
            <Link to={paths.admin.plan(plan.uuid)} className="font-medium break-words text-primary hover:underline">
              {planName(plan, language)}
            </Link>
            {plan.is_recommended ? (
              <Badge tone="accent">
                <Star size={12} aria-hidden className="mr-1 inline" />
                {t('adminSubscriptions.plans.recommended')}
              </Badge>
            ) : null}
            {plan.promo_label ? <Badge tone="primary">{plan.promo_label}</Badge> : null}
          </p>
          <p className="text-xs text-muted">{plan.code}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: t('adminSubscriptions.plans.table.status'),
      cell: (plan) => (
        <div className="flex flex-col items-start gap-1">
          <PlanStatusBadge status={plan.status} />
          <VisibilityBadge visibility={plan.visibility} />
        </div>
      ),
    },
    {
      key: 'price',
      header: t('adminSubscriptions.plans.table.price'),
      cell: (plan) => (
        <div className="text-sm whitespace-nowrap">
          <p className="font-medium text-foreground">{plan.is_free ? t('adminSubscriptions.plans.free') : formatMoney(plan.price_minor - plan.discount_minor, plan.currency, language)}</p>
          {plan.discount_minor > 0 ? <p className="text-xs text-muted">{t('adminSubscriptions.plans.listPrice', { amount: formatMoney(plan.price_minor, plan.currency, language) })}</p> : null}
        </div>
      ),
    },
    { key: 'duration', header: t('adminSubscriptions.plans.table.duration'), cell: (plan) => <span className="text-sm whitespace-nowrap">{durationText(t, plan)}</span> },
    {
      key: 'subscribers',
      header: t('adminSubscriptions.plans.table.subscribers'),
      align: 'right',
      cell: (plan) => <span className="text-sm tabular-nums">{plan.subscribers}</span>,
    },
    {
      key: 'trial',
      header: t('adminSubscriptions.plans.table.trial'),
      hideBelow: 'lg',
      cell: (plan) => (
        <span className="text-xs text-muted">
          {plan.trial_eligible
            ? plan.trial_days === null
              ? t('adminSubscriptions.plans.trialDefault')
              : t('adminSubscriptions.plans.trialDays', { count: plan.trial_days })
            : t('adminSubscriptions.plans.noTrial')}
        </span>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-plans">
      <PageHeader
        title={t('adminSubscriptions.plans.title')}
        actions={
          <>
            {filterPanel.button}
            {can('plans.edit') ? (
              <ButtonLink to={paths.admin.newPlan} icon={Plus}>
                {t('adminSubscriptions.plans.new')}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      {filterPanel.wrap(
        <FilterBar label={t('adminSubscriptions.filters')}>
          <Select label={t('adminSubscriptions.plans.table.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('adminSubscriptions.anyStatus')}</option>
            {PLAN_STATUSES.map((value) => (
              <option key={value} value={value}>
                {label('planStatuses', value)}
              </option>
            ))}
          </Select>
          <Select label={t('adminSubscriptions.plans.visibility')} value={visibility} onChange={(e) => setVisibility(e.target.value)}>
            <option value="">{t('adminSubscriptions.plans.anyVisibility')}</option>
            {PLAN_VISIBILITIES.map((value) => (
              <option key={value} value={value}>
                {label('visibilities', value)}
              </option>
            ))}
          </Select>
        </FilterBar>
      )}
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.plans.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : Tag}
            title={t(filtered ? 'adminSubscriptions.noMatchTitle' : 'adminSubscriptions.plans.emptyTitle')}
            description={t(filtered ? 'adminSubscriptions.noMatch' : 'adminSubscriptions.plans.empty')}
          />
        </Card>
      ) : (
        <Table<AdminSubscriptionPlan> caption={t('adminSubscriptions.plans.title')} columns={columns} rows={query.data.plans} rowKey={(plan) => plan.uuid} />
      )}
    </div>
  )
}
