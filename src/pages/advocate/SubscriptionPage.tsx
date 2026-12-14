import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { PageHeader, TabPanel, Tabs } from '@/components/ui'
import { InvoiceList, PaymentHistory } from '@/features/billing/History'
import { PlanComparison } from '@/features/billing/PlanComparison'
import { usePlanInvitations, usePlans, useSubscription } from '@/features/billing/queries'
import { StatusPanel } from '@/features/billing/StatusPanel'
import { UsagePanel } from '@/features/billing/Usage'
import { QueryState } from '@/features/practice/components'

const TABS = ['overview', 'usage', 'plans', 'payments', 'invoices'] as const
type SubscriptionTab = (typeof TABS)[number]

/**
 * Advocate: subscription (Phase 11, Phase 17) — current status, usage against the limits, plans with checkout,
 * payment history with refunds, and invoices. The tab lives in `?tab=` (overview when missing). These screens work
 * in read-only mode too (the billing endpoints are never blocked by the subscription check).
 */
export function SubscriptionPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab') as SubscriptionTab | null
  const tab: SubscriptionTab = wanted && TABS.includes(wanted) ? wanted : 'overview'
  const label = t('billing.tabs.label')

  return (
    <div className="flex flex-col gap-6" data-testid="subscription-page">
      <PageHeader title={t('billing.title')} description={t('billing.description')} />
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: t(`billing.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'overview' ? {} : { tab: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'overview' ? <Overview /> : tab === 'usage' ? <Usage /> : tab === 'plans' ? <Plans /> : tab === 'payments' ? <PaymentHistory /> : <InvoiceList />}
      </TabPanel>
    </div>
  )
}

function Overview() {
  const subscription = useSubscription()
  const plans = usePlans()
  if (!subscription.data) {
    return <QueryState isPending={subscription.isPending} isError={subscription.isError} error={subscription.error} onRetry={() => void subscription.refetch()} skeleton="cards" />
  }
  return <StatusPanel data={subscription.data} plans={plans.data} />
}

function Usage() {
  const subscription = useSubscription()
  const plans = usePlans()
  const access = subscription.data?.access
  const lifetime = access?.status === 'complimentary' && access.complimentary?.type === 'lifetime'
  const canUpgrade = !!plans.data && plans.data.purchases_enabled !== false && plans.data.free_launch !== true && !lifetime && plans.data.plans.length > 0
  return <UsagePanel canUpgrade={canUpgrade} />
}

function Plans() {
  const plans = usePlans()
  const subscription = useSubscription()
  const invitations = usePlanInvitations()
  if (!plans.data) return <QueryState isPending={plans.isPending} isError={plans.isError} error={plans.error} onRetry={() => void plans.refetch()} skeleton="cards" />
  return <PlanComparison data={plans.data} access={subscription.data?.access ?? null} invitations={invitations.data?.items} />
}
