import { useTranslation } from 'react-i18next'
import { useAdminAccess } from '@/features/admin/access'
import { TabHub } from '@/features/admin/TabHub'
import { AccountSettingsPage } from '@/pages/account/AccountSettingsPage'
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminInvoicesPage } from '@/pages/admin/AdminInvoicesPage'
import { AdminRolesPage } from '@/pages/admin/AdminRolesPage'
import { AdminsPage } from '@/pages/admin/AdminsPage'
import { AdvocatesPage } from '@/pages/admin/AdvocatesPage'
import { AiLibraryPage } from '@/pages/admin/AiLibraryPage'
import { AiProvidersPage } from '@/pages/admin/AiProvidersPage'
import { AiSettingsPage } from '@/pages/admin/AiSettingsPage'
import { AiUsagePage } from '@/pages/admin/AiUsagePage'
import { AppControlPage } from '@/pages/admin/AppControlPage'
import { BillingPage } from '@/pages/admin/BillingPage'
import { BillingSettingsAdminPage } from '@/pages/admin/BillingSettingsAdminPage'
import { CampaignsPage } from '@/pages/admin/CampaignsPage'
import { ClientsPage } from '@/pages/admin/ClientsPage'
import { ComplimentaryPage } from '@/pages/admin/ComplimentaryPage'
import { ContentPagesPage } from '@/pages/admin/ContentPagesPage'
import { EngagementAnalyticsPage } from '@/pages/admin/EngagementAnalyticsPage'
import { FeatureControlPage } from '@/pages/admin/FeatureControlPage'
import { FreeLaunchPage } from '@/pages/admin/FreeLaunchPage'
import { IntegrationsPage } from '@/pages/admin/IntegrationsPage'
import { PaymentProvidersPage } from '@/pages/admin/PaymentProvidersPage'
import { PaymentRefundsPage } from '@/pages/admin/PaymentRefundsPage'
import { FailedPaymentsPage, TransactionsPage } from '@/pages/admin/PaymentTransactionsPage'
import { PlansPage } from '@/pages/admin/PlansPage'
import { RevenueDashboardPage } from '@/pages/admin/RevenueDashboardPage'
import { SecurityAlertsPage } from '@/pages/admin/SecurityAlertsPage'
import { SecuritySessionsPage } from '@/pages/admin/SecuritySessionsPage'
import { SubscriptionDashboardPage } from '@/pages/admin/SubscriptionDashboardPage'
import { ActiveSubscriptionsPage, ExpiringSubscriptionsPage, TrialSubscriptionsPage } from '@/pages/admin/SubscriptionListPages'
import { UserGrowthPage } from '@/pages/admin/UserGrowthPage'

/** Super Admin sidebar pages that hold other pages as tabs (`?tab=`); a tab shows only with its module permission. */

export function UsersHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  return (
    <TabHub
      testId="admin-users-hub"
      label={t('adminNav.users')}
      tabs={[
        { value: 'advocates', label: t('adminNav.advocates'), show: can('advocates.view'), render: () => <AdvocatesPage /> },
        { value: 'clients', label: t('adminNav.clients'), show: can('clients.view'), render: () => <ClientsPage /> },
      ]}
    />
  )
}

export function ContentHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  return (
    <TabHub
      testId="admin-content-hub"
      label={t('adminNav.content')}
      tabs={[
        { value: 'campaigns', label: t('adminControlNav.campaigns'), show: can('notifications.view'), render: () => <CampaignsPage /> },
        { value: 'pages', label: t('adminNav.pages'), show: can('cms.view'), render: () => <ContentPagesPage /> },
      ]}
    />
  )
}

export function AnalyticsHubPage() {
  const { t } = useTranslation()
  return (
    <TabHub
      testId="admin-analytics-hub"
      label={t('adminNav.analytics')}
      tabs={[
        { value: 'growth', label: t('adminBusiness.nav.userGrowth'), render: () => <UserGrowthPage /> },
        { value: 'engagement', label: t('adminBusiness.nav.engagement'), render: () => <EngagementAnalyticsPage /> },
        { value: 'revenue', label: t('adminRevenue.nav.revenue'), render: () => <RevenueDashboardPage /> },
      ]}
    />
  )
}

export function AiHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const ai = can('ai.view')
  return (
    <TabHub
      testId="admin-ai-hub"
      label={t('adminNav.aiTitle')}
      tabs={[
        { value: 'providers', label: t('nav.aiProviders'), show: ai, render: () => <AiProvidersPage /> },
        { value: 'settings', label: t('nav.aiSettings'), show: ai, render: () => <AiSettingsPage /> },
        { value: 'usage', label: t('nav.aiUsage'), show: ai, render: () => <AiUsagePage /> },
        { value: 'library', label: t('adminNav.legalLibrary'), show: can('legal.view'), render: () => <AiLibraryPage /> },
      ]}
    />
  )
}

export function SecurityHubPage() {
  const { t } = useTranslation()
  return (
    <TabHub
      testId="admin-security-hub"
      label={t('adminSecurity.nav.security')}
      tabs={[
        { value: 'alerts', label: t('adminSecurity.nav.alerts'), render: () => <SecurityAlertsPage /> },
        { value: 'sessions', label: t('adminSecurity.nav.sessions'), render: () => <SecuritySessionsPage /> },
      ]}
    />
  )
}

export function SubscriptionsHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const subscriptions = can('subscriptions.view')
  const billing = can('billing.view')
  return (
    <TabHub
      testId="admin-subscriptions-hub"
      label={t('nav.billing')}
      tabs={[
        { value: 'dashboard', label: t('adminSubscriptions.nav.dashboard'), show: subscriptions || billing || can('plans.view'), render: () => <SubscriptionDashboardPage /> },
        { value: 'plans', label: t('adminSubscriptions.nav.plans'), show: can('plans.view'), render: () => <PlansPage /> },
        { value: 'active', label: t('adminSubscriptions.nav.active'), show: subscriptions, render: () => <ActiveSubscriptionsPage /> },
        { value: 'trials', label: t('adminSubscriptions.nav.trials'), show: subscriptions, render: () => <TrialSubscriptionsPage /> },
        { value: 'expiring', label: t('adminSubscriptions.nav.expiring'), show: subscriptions, render: () => <ExpiringSubscriptionsPage /> },
        { value: 'complimentary', label: t('adminNav.complimentary'), show: can('complimentary.view'), render: () => <ComplimentaryPage /> },
        { value: 'free-launch', label: t('adminSubscriptions.nav.freeLaunch'), show: billing, render: () => <FreeLaunchPage /> },
        { value: 'billing', label: t('adminBilling.title'), show: billing, render: () => <BillingPage /> },
      ]}
    />
  )
}

/** Settings: feature control, app control, admins, roles, integrations, audit log and the admin's own account. */
export function AdminSettingsHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  return (
    <TabHub
      testId="admin-settings-hub"
      label={t('nav.settings')}
      tabs={[
        { value: 'features', label: t('adminNav.features'), show: can('features.view'), render: () => <FeatureControlPage /> },
        { value: 'app', label: t('adminControlNav.appControl'), show: can('app_control.view'), render: () => <AppControlPage /> },
        { value: 'admins', label: t('adminNav.admins'), show: can('admins.view'), render: () => <AdminsPage /> },
        { value: 'roles', label: t('adminNav.roles'), show: can('roles.view'), render: () => <AdminRolesPage /> },
        { value: 'integrations', label: t('adminControlNav.integrations'), show: can('integrations.view'), render: () => <IntegrationsPage /> },
        { value: 'audit', label: t('adminNav.audit'), show: can('audit.view'), render: () => <AdminAuditPage /> },
        { value: 'account', label: t('nav.account'), render: () => <AccountSettingsPage /> },
      ]}
    />
  )
}

/** Payments and billing. The tab lives in `?section=`, because the refunds tab keeps its own `?tab=`. */
export function PaymentsHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const payments = can('payments.view')
  return (
    <TabHub
      testId="admin-payments-hub"
      param="section"
      label={t('adminNav.groups.payments')}
      tabs={[
        { value: 'transactions', label: t('adminPayments.nav.transactions'), show: payments, render: () => <TransactionsPage /> },
        { value: 'failed', label: t('adminPayments.nav.failed'), show: payments, render: () => <FailedPaymentsPage /> },
        { value: 'refunds', label: t('adminPayments.nav.refunds'), show: payments, render: () => <PaymentRefundsPage /> },
        { value: 'invoices', label: t('adminPayments.nav.invoices'), show: can('invoices.view'), render: () => <AdminInvoicesPage /> },
        { value: 'providers', label: t('adminPayments.nav.providers'), show: payments, render: () => <PaymentProvidersPage /> },
        { value: 'billing-settings', label: t('adminPayments.nav.billingSettings'), show: can('billing.view'), render: () => <BillingSettingsAdminPage /> },
      ]}
    />
  )
}
