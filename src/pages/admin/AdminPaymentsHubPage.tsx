import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { TabPanel, Tabs } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AdminInvoicesPage } from '@/pages/admin/AdminInvoicesPage'
import { BillingSettingsAdminPage } from '@/pages/admin/BillingSettingsAdminPage'
import { PaymentProvidersPage } from '@/pages/admin/PaymentProvidersPage'
import { PaymentRefundsPage } from '@/pages/admin/PaymentRefundsPage'
import { FailedPaymentsPage, TransactionsPage } from '@/pages/admin/PaymentTransactionsPage'

const TABS = ['transactions', 'failed', 'refunds', 'invoices', 'providers', 'billing-settings'] as const
type PaymentsTab = (typeof TABS)[number]

const LABEL_KEYS: Record<PaymentsTab, string> = {
  transactions: 'adminPayments.nav.transactions',
  failed: 'adminPayments.nav.failed',
  refunds: 'adminPayments.nav.refunds',
  invoices: 'adminPayments.nav.invoices',
  providers: 'adminPayments.nav.providers',
  'billing-settings': 'adminPayments.nav.billingSettings',
}

/**
 * Super Admin: Payments and billing on one page with tabs (the tab lives in `?section=`, because the refunds
 * tab keeps its own `?tab=`): transactions, failed payments, refunds, invoices, payment providers and billing
 * settings. A tab is listed only when the admin may open it (the server still decides). A payment's or an
 * invoice's detail page stays its own route.
 */
export function AdminPaymentsHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const [params, setParams] = useSearchParams()

  const allowed: Record<PaymentsTab, boolean> = {
    transactions: can('payments.view'),
    failed: can('payments.view'),
    refunds: can('payments.view'),
    invoices: can('invoices.view'),
    providers: can('payments.view'),
    'billing-settings': can('billing.view'),
  }
  const visible = TABS.filter((tab) => allowed[tab])
  const wanted = params.get('section') as PaymentsTab | null
  const tab: PaymentsTab | undefined = wanted && visible.includes(wanted) ? wanted : visible[0]
  const label = t('adminNav.groups.payments')

  if (!tab) return null

  return (
    <div className="flex flex-col gap-6" data-testid="admin-payments-hub">
      <Tabs
        label={label}
        value={tab}
        items={visible.map((value) => ({ value, label: t(LABEL_KEYS[value]) }))}
        onChange={(value) => setParams(value === visible[0] ? {} : { section: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'transactions' ? (
          <TransactionsPage />
        ) : tab === 'failed' ? (
          <FailedPaymentsPage />
        ) : tab === 'refunds' ? (
          <PaymentRefundsPage />
        ) : tab === 'invoices' ? (
          <AdminInvoicesPage />
        ) : tab === 'providers' ? (
          <PaymentProvidersPage />
        ) : (
          <BillingSettingsAdminPage />
        )}
      </TabPanel>
    </div>
  )
}
