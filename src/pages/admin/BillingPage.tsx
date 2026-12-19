import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { PageHeader, TabPanel, Tabs } from '@/components/ui'
import { AdminPayments, BillingAuditLog, Subscribers } from '@/features/billing/admin/Lists'
import { BillingOverview } from '@/features/billing/admin/Overview'
import { AdminPlans } from '@/features/billing/admin/Plans'
import { BillingSettings } from '@/features/billing/admin/Settings'

const TABS = ['overview', 'subscribers', 'plans', 'payments', 'audit', 'settings'] as const
type BillingTab = (typeof TABS)[number]

/**
 * Super Admin: subscriptions and billing (Phase 11) — dashboard, advocates
 * and their access, plans, payment history, audit log and enforcement
 * settings. The section lives in `?view=`. Account-level data only.
 */
export function BillingPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  // `view`, not `tab`: this page is itself the Subscriptions → billing tab (`?tab=billing`).
  const wanted = params.get('view') as BillingTab | null
  const tab: BillingTab = wanted && TABS.includes(wanted) ? wanted : 'overview'
  const label = t('adminBilling.tabs.label')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-billing">
      <PageHeader title={t('adminBilling.title')} />
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: t(`adminBilling.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'overview' ? { tab: 'billing' } : { tab: 'billing', view: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'overview' ? (
          <BillingOverview />
        ) : tab === 'subscribers' ? (
          <Subscribers />
        ) : tab === 'plans' ? (
          <AdminPlans />
        ) : tab === 'payments' ? (
          <AdminPayments />
        ) : tab === 'audit' ? (
          <BillingAuditLog />
        ) : (
          <BillingSettings />
        )}
      </TabPanel>
    </div>
  )
}
