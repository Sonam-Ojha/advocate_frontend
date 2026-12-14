import { CalendarClock, CircleCheck, Gift, Hourglass, Rocket, Tag, TimerOff, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, PermissionDenied, QueryStates, StatCard } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { Facts } from '@/features/admin/people/components'
import { SubscriptionStatusBadge } from '@/features/admin/subscriptions/components'
import { useSubscriptionLabel } from '@/features/admin/subscriptions/format'
import { useSubscriptionList, useSubscriptionPlans, useSubscriptionSettings } from '@/features/admin/subscriptions/queries'
import { PLAN_STATUSES, type AdminSubscriptionRow } from '@/features/admin/subscriptions/types'
import { useAdminBillingOverview } from '@/features/billing/adminQueries'
import { formatDay } from '@/features/billing/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: Subscription Dashboard (Phase 17) — counts by access status (Phase 11 overview), free launch state,
 * running trials, subscriptions ending soon, plans by status and the newest subscription records. Each card is shown
 * only with its module permission and only from real rows; nothing is estimated.
 */
export function SubscriptionDashboardPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const billing = can('billing.view')
  const subscriptions = can('subscriptions.view')
  const plans = can('plans.view')

  if (!billing && !subscriptions && !plans) return <PermissionDenied />

  return (
    <div className="flex flex-col gap-6" data-testid="subscription-dashboard">
      <PageHeader
        title={t('adminSubscriptions.dashboard.title')}
        description={t('adminSubscriptions.dashboard.description')}
        actions={
          <div className="flex flex-wrap gap-2">
            {plans ? (
              <ButtonLink to={paths.admin.plans} variant="secondary" icon={Tag}>
                {t('adminSubscriptions.nav.plans')}
              </ButtonLink>
            ) : null}
            {billing ? (
              <ButtonLink to={paths.admin.freeLaunch} variant="secondary" icon={Rocket}>
                {t('adminSubscriptions.nav.freeLaunch')}
              </ButtonLink>
            ) : null}
          </div>
        }
      />
      {billing ? <AccessCounts /> : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {billing ? <FreeLaunchCard /> : null}
        {plans ? <PlansCard /> : null}
        {subscriptions ? <TrialsCard /> : null}
        {subscriptions ? <ExpiringCard /> : null}
      </div>
      {subscriptions ? <NewestCard /> : null}
    </div>
  )
}

function AccessCounts() {
  const { t } = useTranslation()
  const overview = useAdminBillingOverview()
  if (!overview.data) return <QueryStates skeleton="cards" isPending={overview.isPending} isError={overview.isError} error={overview.error} onRetry={() => void overview.refetch()} />
  const counts = overview.data.counts
  return (
    <section aria-labelledby="dashboard-access-heading" className="flex flex-col gap-3">
      <h2 id="dashboard-access-heading" className="text-lg font-semibold text-foreground">
        {t('adminSubscriptions.dashboard.byAccess')}
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="dashboard-access-counts">
        <StatCard icon={CircleCheck} tone="success" label={t('adminSubscriptions.accessStatuses.active')} value={counts.active} footer={t('adminSubscriptions.dashboard.ofAdvocates', { count: counts.advocates })} />
        <StatCard icon={Hourglass} tone="primary" label={t('adminSubscriptions.accessStatuses.trial')} value={counts.trial} />
        <StatCard icon={TimerOff} tone="warning" label={t('adminSubscriptions.accessStatuses.grace')} value={counts.grace} footer={t('adminSubscriptions.dashboard.expired', { count: counts.expired })} />
        <StatCard
          icon={Gift}
          tone="accent"
          label={t('adminSubscriptions.accessStatuses.complimentary')}
          value={counts.complimentary_lifetime + counts.complimentary_temporary}
          footer={t('adminSubscriptions.dashboard.complimentarySplit', { lifetime: counts.complimentary_lifetime, temporary: counts.complimentary_temporary })}
        />
      </div>
      <p className="text-xs text-muted" data-testid="dashboard-none-count">
        {t('adminSubscriptions.dashboard.none', { count: counts.none })}
      </p>
    </section>
  )
}

function DashboardCard({ id, title, description, action, children }: { id: string; title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card role="region" aria-labelledby={id}>
      <CardHeader id={id} title={title} description={description} action={action} />
      <CardBody>{children}</CardBody>
    </Card>
  )
}

function FreeLaunchCard() {
  const { t, i18n } = useTranslation()
  const settings = useSubscriptionSettings()
  const data = settings.data
  return (
    <DashboardCard
      id="dashboard-free-launch"
      title={t('adminSubscriptions.freeLaunch.title')}
      action={
        <ButtonLink to={paths.admin.freeLaunch} variant="ghost" size="sm">
          {t('adminSubscriptions.dashboard.open')}
        </ButtonLink>
      }
    >
      {!data ? (
        <QueryStates skeleton="list" inline isPending={settings.isPending} isError={settings.isError} error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <Facts
          testId="dashboard-free-launch-facts"
          items={[
            [
              t('adminSubscriptions.freeLaunch.state'),
              <Badge key="state" tone={data.free_launch_active ? 'success' : 'neutral'}>
                {t(data.free_launch_enabled ? (data.free_launch_active ? 'adminSubscriptions.freeLaunch.on' : 'adminSubscriptions.freeLaunch.onInactive') : 'adminSubscriptions.freeLaunch.off')}
              </Badge>,
            ],
            [t('adminSubscriptions.freeLaunch.paidModeDate'), data.paid_mode_starts_at ? formatDay(data.paid_mode_starts_at, i18n.resolvedLanguage) : t('adminSubscriptions.freeLaunch.notScheduled')],
            [t('adminSubscriptions.freeLaunch.plansVisible'), t(data.plans_visible ? 'adminSubscriptions.yes' : 'adminSubscriptions.no')],
            [t('adminSubscriptions.freeLaunch.purchasesEnabled'), t(data.purchases_enabled ? 'adminSubscriptions.yes' : 'adminSubscriptions.no')],
          ]}
        />
      )}
    </DashboardCard>
  )
}

function PlansCard() {
  const { t } = useTranslation()
  const label = useSubscriptionLabel()
  const plans = useSubscriptionPlans({})
  return (
    <DashboardCard
      id="dashboard-plans"
      title={t('adminSubscriptions.dashboard.plans')}
      action={
        <ButtonLink to={paths.admin.plans} variant="ghost" size="sm">
          {t('adminSubscriptions.dashboard.open')}
        </ButtonLink>
      }
    >
      {!plans.data ? (
        <QueryStates skeleton="list" inline isPending={plans.isPending} isError={plans.isError} error={plans.error} onRetry={() => void plans.refetch()} />
      ) : plans.data.plans.length === 0 ? (
        <EmptyState icon={Tag} title={t('adminSubscriptions.plans.emptyTitle')} description={t('adminSubscriptions.plans.empty')} as="h3" className="py-4" />
      ) : (
        <Facts
          testId="dashboard-plan-counts"
          items={PLAN_STATUSES.map((status) => [label('planStatuses', status), String(plans.data.plans.filter((plan) => plan.status === status).length)])}
        />
      )}
    </DashboardCard>
  )
}

function TrialsCard() {
  const { t } = useTranslation()
  const running = useSubscriptionList('trials', { status: 'trial', per_page: 1 })
  const ended = useSubscriptionList('trials', { status: 'expired', per_page: 1 })
  return (
    <DashboardCard
      id="dashboard-trials"
      title={t('adminSubscriptions.lists.trials.title')}
      action={
        <ButtonLink to={paths.admin.subscriptionsTrials} variant="ghost" size="sm">
          {t('adminSubscriptions.dashboard.open')}
        </ButtonLink>
      }
    >
      {!running.data || !ended.data ? (
        <QueryStates skeleton="list" inline isPending={running.isPending || ended.isPending} isError={running.isError || ended.isError} error={running.error ?? ended.error} onRetry={() => void running.refetch()} />
      ) : (
        <Facts
          testId="dashboard-trial-counts"
          items={[
            [t('adminSubscriptions.dashboard.trialsRunning'), String(running.data.pagination.total)],
            [t('adminSubscriptions.dashboard.trialsEnded'), String(ended.data.pagination.total)],
          ]}
        />
      )}
    </DashboardCard>
  )
}

function RowList({ rows, testId, empty }: { rows: AdminSubscriptionRow[]; testId: string; empty: string }) {
  const { t, i18n } = useTranslation()
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ul className="flex flex-col divide-y divide-border" data-testid={testId}>
      {rows.map((row) => (
        <li key={row.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
          <Link to={paths.admin.subscription(row.uuid)} className="min-w-0 basis-full font-medium break-words text-primary hover:underline sm:flex-1">
            {row.user?.name ?? t('adminSubscriptions.accountGone')}
          </Link>
          <SubscriptionStatusBadge status={row.status} />
          <span className="text-xs text-muted">{row.plan?.name ?? t('adminSubscriptions.noPlan')}</span>
          {row.ends_at ? <span className="text-xs whitespace-nowrap text-muted">{t('adminSubscriptions.dashboard.ends', { date: formatDay(row.ends_at, i18n.resolvedLanguage) })}</span> : null}
        </li>
      ))}
    </ul>
  )
}

function ExpiringCard() {
  const { t } = useTranslation()
  const expiring = useSubscriptionList('expiring', { days: '30', per_page: 5 })
  return (
    <DashboardCard
      id="dashboard-expiring"
      title={t('adminSubscriptions.dashboard.expiring')}
      description={expiring.data ? t('adminSubscriptions.dashboard.expiringCount', { count: expiring.data.pagination.total }) : undefined}
      action={
        <ButtonLink to={paths.admin.subscriptionsExpiring} variant="ghost" size="sm" icon={CalendarClock}>
          {t('adminSubscriptions.dashboard.open')}
        </ButtonLink>
      }
    >
      {!expiring.data ? (
        <QueryStates skeleton="list" inline isPending={expiring.isPending} isError={expiring.isError} error={expiring.error} onRetry={() => void expiring.refetch()} />
      ) : (
        <RowList rows={expiring.data.items} testId="dashboard-expiring-list" empty={t('adminSubscriptions.lists.expiring.empty')} />
      )}
    </DashboardCard>
  )
}

function NewestCard() {
  const { t } = useTranslation()
  const newest = useSubscriptionList('all', { per_page: 5 })
  return (
    <DashboardCard
      id="dashboard-newest"
      title={t('adminSubscriptions.dashboard.newest')}
      description={t('adminSubscriptions.dashboard.newestHelp')}
      action={
        <ButtonLink to={paths.admin.subscriptionsActive} variant="ghost" size="sm" icon={Users}>
          {t('adminSubscriptions.dashboard.open')}
        </ButtonLink>
      }
    >
      {!newest.data ? (
        <QueryStates skeleton="list" inline isPending={newest.isPending} isError={newest.isError} error={newest.error} onRetry={() => void newest.refetch()} />
      ) : (
        <RowList rows={newest.data.items} testId="dashboard-newest-list" empty={t('adminSubscriptions.lists.active.empty')} />
      )}
    </DashboardCard>
  )
}

