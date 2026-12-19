import { Navigate, type RouteObject } from 'react-router'
import { AuthLayout } from '@/layouts/AuthLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { AdminLayout, AdvocateLayout } from '@/layouts/portals'
import { AdminGuestOnly } from '@/features/admin/RequireAdmin'
import { GuestOnly } from '@/features/auth/RequireRole'
import { AccountSettingsPage } from '@/pages/account/AccountSettingsPage'
import { AdminLoginPage } from '@/pages/auth/AdminLoginPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/PasswordPages'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { InvitationPage } from '@/pages/public/InvitationPage'
import { ForbiddenPage, NotFoundPage, RouteErrorPage } from '@/pages/public/StatusPages'
import { paths } from './paths'


/**
 * Development-only design-system reference. Registered only in `vite dev`
 * (and tests); the module is excluded from production builds.
 */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        element: <PublicLayout />,
        children: [
          {
            path: '/design-system',
            lazy: async () => ({ Component: (await import('@/pages/dev/DesignSystemPage')).DesignSystemPage }),
          },
        ],
      },
      {
        path: '/design-system/shell',
        lazy: async () => ({ Component: (await import('@/pages/dev/DesignSystemPage')).PortalShellPreviewPage }),
      },
    ]
  : []

/**
 * Route tree. Each area has its own layout and guard:
 *   /            opens sign-in (no landing page); /invite/:token, /pages/:key and /403 use PublicLayout
 *   /login, /register, /forgot-password, /reset-password, /admin/login
 *                authentication      AuthLayout (sign-in pages: GuestOnly)
 *   /advocate/*  advocate portal     AdvocateLayout (role: advocate)
 *   (no client portal: clients use the mobile app only)
 *   /admin/*     Super Admin panel   AdminLayout    (role: super_admin)
 */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteErrorPage />,
    children: [
      // The site opens on sign-in (no landing page); a signed-in person goes on to their portal from there.
      { path: paths.home, element: <Navigate to={paths.login} replace /> },
      {
        element: <PublicLayout />,
        children: [
          { path: paths.forbidden, element: <ForbiddenPage /> },
          // Client invitation link (public): shows who invited the client and points to the mobile app (#190).
          { path: '/invite/:token', element: <InvitationPage /> },
          // No client anything on the website (owner rule 2026-12-16): clients use the mobile app only; old client links go home.
          { path: '/client-app', element: <Navigate to={paths.home} replace /> },
          { path: '/client/*', element: <Navigate to={paths.home} replace /> },
          // Phase 16: published content pages (FAQ, terms, privacy, …).
          { path: '/pages/:key', lazy: async () => ({ Component: (await import('@/pages/public/ContentPage')).ContentPage }) },
        ],
      },
      {
        element: <AuthLayout />,
        children: [
          { path: paths.login, element: <GuestOnly><LoginPage /></GuestOnly> },
          { path: paths.register, element: <GuestOnly><RegisterPage /></GuestOnly> },
          { path: paths.adminLogin, element: <AdminGuestOnly><AdminLoginPage /></AdminGuestOnly> },
          { path: paths.forgotPassword, element: <ForgotPasswordPage /> },
          { path: paths.resetPassword, element: <ResetPasswordPage /> },
        ],
      },
      {
        path: paths.advocate.root,
        element: <AdvocateLayout />,
        children: [
          {
            index: true,
            lazy: async () => ({ Component: (await import('@/pages/advocate/AdvocateDashboardPage')).AdvocateDashboardPage }),
          },
          { path: 'cases', lazy: async () => ({ Component: (await import('@/pages/advocate/CasesPage')).CasesPage }), },
          { path: 'cases/new', lazy: async () => ({ Component: (await import('@/pages/advocate/CaseFormPage')).CaseFormPage }), },
          { path: 'cases/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/CaseDetailPage')).CaseDetailPage }), },
          { path: 'cases/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/CaseFormPage')).CaseFormPage }), },
          { path: 'hearings', lazy: async () => ({ Component: (await import('@/pages/advocate/HearingsPage')).HearingsPage }), },
          { path: 'hearings/new', lazy: async () => ({ Component: (await import('@/pages/advocate/HearingFormPage')).HearingFormPage }), },
          { path: 'hearings/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/HearingDetailPage')).HearingDetailPage }), },
          { path: 'hearings/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/HearingFormPage')).HearingFormPage }), },
          { path: 'courts', lazy: async () => ({ Component: (await import('@/pages/advocate/CourtTrackerPage')).CourtTrackerPage }), },
          { path: 'courts/rooms/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/CourtRoomPage')).CourtRoomPage }), },
          { path: 'tasks', lazy: async () => ({ Component: (await import('@/pages/advocate/TasksPage')).TasksPage }), },
          { path: 'tasks/new', lazy: async () => ({ Component: (await import('@/pages/advocate/TaskFormPage')).TaskFormPage }), },
          { path: 'tasks/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/TaskFormPage')).TaskFormPage }), },
          { path: 'clients', lazy: async () => ({ Component: (await import('@/pages/advocate/ClientsPage')).ClientsPage }), },
          { path: 'clients/new', lazy: async () => ({ Component: (await import('@/pages/advocate/ClientFormPage')).ClientFormPage }), },
          { path: 'clients/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/ClientDetailPage')).ClientDetailPage }), },
          { path: 'clients/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/ClientFormPage')).ClientFormPage }), },
          { path: 'documents', lazy: async () => ({ Component: (await import('@/pages/advocate/DocumentsPage')).DocumentsPage }), },
          { path: 'documents/new', lazy: async () => ({ Component: (await import('@/pages/advocate/DocumentAddPage')).DocumentAddPage }), },
          { path: 'documents/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/DocumentDetailPage')).DocumentDetailPage }), },
          { path: 'chambers', lazy: async () => ({ Component: (await import('@/pages/advocate/ChambersPage')).ChambersPage }), },
          { path: 'chambers/new', lazy: async () => ({ Component: (await import('@/pages/advocate/ChamberFormPage')).ChamberFormPage }), },
          { path: 'chambers/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/ChamberDetailPage')).ChamberDetailPage }), },
          { path: 'chambers/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/ChamberFormPage')).ChamberFormPage }), },
          {
            path: 'chambers/:uuid/members/:userUuid',
            lazy: async () => ({ Component: (await import('@/pages/advocate/ChamberMemberPage')).ChamberMemberPage }),
          },
          { path: 'ai', lazy: async () => ({ Component: (await import('@/pages/advocate/AiAssistantPage')).AiAssistantPage }), },
          { path: 'ai/new', lazy: async () => ({ Component: (await import('@/pages/advocate/AiAssistantPage')).AiAssistantPage }), },
          { path: 'ai/library/:uuid', lazy: async () => ({ Component: (await import('@/pages/portal/ExperiencePages')).AdvocateLibraryEntryPage }) },
          { path: 'ai/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/AiAssistantPage')).AiAssistantPage }), },
          { path: 'subscription', lazy: async () => ({ Component: (await import('@/pages/advocate/SubscriptionPage')).SubscriptionPage }), },
          {
            path: 'subscription/payments/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/advocate/SubscriptionPaymentPage')).SubscriptionPaymentPage }),
          },
          {
            path: 'subscription/invoices/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/advocate/SubscriptionInvoicePage')).SubscriptionInvoicePage }),
          },
          { path: 'finance', lazy: async () => ({ Component: (await import('@/pages/advocate/FinancePage')).FinancePage }), },
          { path: 'finance/fees', lazy: async () => ({ Component: (await import('@/pages/advocate/FeesPage')).FeesPage }), },
          { path: 'finance/fees/new', lazy: async () => ({ Component: (await import('@/pages/advocate/FeeFormPage')).FeeFormPage }), },
          { path: 'finance/fees/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/FeeDetailPage')).FeeDetailPage }), },
          { path: 'finance/fees/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/FeeFormPage')).FeeFormPage }), },
          { path: 'finance/payments', lazy: async () => ({ Component: (await import('@/pages/advocate/PaymentsPage')).PaymentsPage }), },
          { path: 'finance/payments/new', lazy: async () => ({ Component: (await import('@/pages/advocate/PaymentFormPage')).PaymentFormPage }), },
          { path: 'finance/payments/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/PaymentsPage')).PaymentDetailPage }), },
          { path: 'finance/entries', lazy: async () => ({ Component: (await import('@/pages/advocate/EntriesPage')).EntriesPage }), },
          { path: 'finance/entries/new', lazy: async () => ({ Component: (await import('@/pages/advocate/EntryFormPage')).EntryFormPage }), },
          { path: 'finance/entries/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/EntryFormPage')).EntryFormPage }), },
          { path: 'finance/reports', lazy: async () => ({ Component: (await import('@/pages/advocate/FinanceReportsPage')).FinanceReportsPage }), },
          { path: 'finance/settings', lazy: async () => ({ Component: (await import('@/pages/advocate/FinanceSettingsPage')).FinanceSettingsPage }), },
          { path: 'network', lazy: async () => ({ Component: (await import('@/pages/advocate/NetworkPage')).NetworkPage }), },
          { path: 'network/profile', lazy: async () => ({ Component: (await import('@/pages/advocate/NetworkProfilePage')).NetworkProfilePage }), },
          { path: 'network/advocates/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/NetworkAdvocatePage')).NetworkAdvocatePage }), },
          { path: 'referrals', lazy: async () => ({ Component: (await import('@/pages/advocate/ReferralsPage')).ReferralsPage }), },
          { path: 'referrals/new', lazy: async () => ({ Component: (await import('@/pages/advocate/ReferralFormPage')).ReferralFormPage }), },
          { path: 'referrals/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/ReferralDetailPage')).ReferralDetailPage }), },
          { path: 'chat', lazy: async () => ({ Component: (await import('@/pages/advocate/AdvocateChatPage')).AdvocateChatPage }), },
          { path: 'chat/groups/new', lazy: async () => ({ Component: (await import('@/pages/advocate/GroupFormPage')).GroupFormPage }), },
          { path: 'chat/groups/discover', lazy: async () => ({ Component: (await import('@/pages/advocate/GroupDiscoverPage')).GroupDiscoverPage }), },
          { path: 'chat/groups/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/GroupInfoPage')).GroupInfoPage }), },
          { path: 'chat/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/AdvocateChatPage')).AdvocateChatPage }), },
          { path: 'community', lazy: async () => ({ Component: (await import('@/pages/advocate/CommunityPage')).CommunityPage }), },
          { path: 'community/posts/new', lazy: async () => ({ Component: (await import('@/pages/advocate/CommunityPostFormPage')).CommunityPostFormPage }), },
          { path: 'community/posts/:uuid', lazy: async () => ({ Component: (await import('@/pages/advocate/CommunityPostPage')).CommunityPostPage }), },
          { path: 'community/posts/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/advocate/CommunityPostFormPage')).CommunityPostFormPage }), },
          { path: 'settings', element: <AccountSettingsPage /> },
          // Phase 15: universal search, notification centre, help and support.
          { path: 'search', lazy: async () => ({ Component: (await import('@/pages/portal/ExperiencePages')).AdvocateSearchPage }) },
          { path: 'notifications', lazy: async () => ({ Component: (await import('@/pages/portal/ExperiencePages')).AdvocateNotificationsPage }) },
          { path: 'help', lazy: async () => ({ Component: (await import('@/pages/portal/ExperiencePages')).AdvocateHelpPage }) },
          // Phase 16 (group C): support tickets.
          { path: 'support', lazy: async () => ({ Component: (await import('@/pages/portal/SupportPages')).AdvocateSupportPage }) },
          { path: 'support/new', lazy: async () => ({ Component: (await import('@/pages/portal/SupportPages')).AdvocateNewTicketPage }) },
          { path: 'support/:uuid', lazy: async () => ({ Component: (await import('@/pages/portal/SupportPages')).AdvocateTicketPage }) },
        ],
      },
      {
        path: paths.admin.root,
        element: <AdminLayout />,
        children: [
          { index: true, lazy: async () => ({ Component: (await import('@/pages/admin/AdminDashboardPage')).AdminDashboardPage }) },
          // Phase 16: the reserved "Users" page became the advocate and client modules.
          { path: 'users', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).UsersHubPage }) },
          // Feature control and app control are Settings tabs now; old links still land there.
          { path: 'features', element: <Navigate to={paths.admin.features} replace /> },
          { path: 'complimentary', element: <Navigate to={paths.admin.complimentary} replace /> },
          { path: 'app-control', element: <Navigate to={paths.admin.appControl} replace /> },
          { path: 'campaigns', element: <Navigate to={paths.admin.campaigns()} replace /> },
          { path: 'campaigns/new', lazy: async () => ({ Component: (await import('@/pages/admin/CampaignPage')).CampaignPage }) },
          { path: 'campaigns/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/CampaignPage')).CampaignPage }) },
          { path: 'integrations', element: <Navigate to={paths.admin.integrations} replace /> },
          // Phase 19 (W1): Security center (docs/SECURITY_CENTER.md).
          { path: 'security', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).SecurityHubPage }) },
          { path: 'security/alerts', element: <Navigate to={paths.admin.securityAlerts} replace /> },
          { path: 'security/alerts/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SecurityAlertPage')).SecurityAlertPage }) },
          { path: 'security/sessions', element: <Navigate to={paths.admin.securitySessions} replace /> },
          // Every subscription page is a tab of /admin/subscriptions (docs/SUBSCRIPTION_MANAGEMENT.md); old links land on their tab.
          { path: 'subscriptions', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).SubscriptionsHubPage }) },
          { path: 'subscriptions/active', element: <Navigate to={paths.admin.subscriptionsActive} replace /> },
          { path: 'subscriptions/trials', element: <Navigate to={paths.admin.subscriptionsTrials} replace /> },
          { path: 'subscriptions/expiring', element: <Navigate to={paths.admin.subscriptionsExpiring} replace /> },
          { path: 'subscriptions/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionDetailPage')).SubscriptionDetailPage }) },
          { path: 'plans', element: <Navigate to={paths.admin.plans} replace /> },
          { path: 'plans/new', lazy: async () => ({ Component: (await import('@/pages/admin/PlanEditorPage')).PlanEditorPage }) },
          { path: 'plans/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/PlanDetailPage')).PlanDetailPage }) },
          { path: 'plans/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/admin/PlanEditorPage')).PlanEditorPage }) },
          { path: 'free-launch', element: <Navigate to={paths.admin.freeLaunch} replace /> },
          // Phase 17 group B: Payments and Billing (docs/PAYMENT_ARCHITECTURE.md, docs/BILLING_AND_INVOICES.md).
          { path: 'payments', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).PaymentsHubPage }) },
          { path: 'payments/failed', element: <Navigate to={paths.admin.failedPayments} replace /> },
          { path: 'payments/refunds', element: <Navigate to={paths.admin.refunds()} replace /> },
          { path: 'payments/providers', element: <Navigate to={paths.admin.paymentProviders} replace /> },
          { path: 'payments/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/PaymentDetailPage')).PaymentDetailPage }) },
          { path: 'invoices', element: <Navigate to={paths.admin.invoices} replace /> },
          { path: 'invoices/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/AdminInvoicesPage')).AdminInvoicePage }) },
          { path: 'billing-settings', element: <Navigate to={paths.admin.billingSettings} replace /> },
          // Phase 17 group D1: Growth and Business Analytics (docs/BUSINESS_ANALYTICS.md, docs/AI_COST_MANAGEMENT.md).
          // Analytics, users and content are tabbed pages now; old links still land on their tab.
          { path: 'analytics', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).AnalyticsHubPage }) },
          { path: 'analytics/growth', element: <Navigate to={paths.admin.analyticsGrowth} replace /> },
          { path: 'analytics/engagement', element: <Navigate to={paths.admin.analyticsEngagement} replace /> },
          { path: 'analytics/revenue', element: <Navigate to={paths.admin.analyticsRevenue} replace /> },
          { path: 'content', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).ContentHubPage }) },
          // Phase 16 group A: advocates, verification, clients.
          { path: 'advocates', element: <Navigate to={paths.admin.advocates} replace /> },
          { path: 'advocates/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/AdvocateDetailPage')).AdvocateDetailPage }) },
          { path: 'verification', element: <Navigate to={paths.admin.verification} replace /> },
          { path: 'verification/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/VerificationRequestPage')).VerificationRequestPage }) },
          { path: 'clients', element: <Navigate to={paths.admin.clients} replace /> },
          { path: 'clients/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/ClientDetailPage')).ClientDetailPage }) },
          { path: 'admins', element: <Navigate to={paths.admin.admins} replace /> },
          { path: 'roles', element: <Navigate to={paths.admin.roles} replace /> },
          { path: 'audit', element: <Navigate to={paths.admin.audit} replace /> },
          // Phase 16 (group C): support tickets, content pages.
          { path: 'support', lazy: async () => ({ Component: (await import('@/pages/admin/SupportTicketsPage')).SupportTicketsPage }) },
          { path: 'support/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SupportTicketPage')).SupportTicketPage }) },
          { path: 'pages', element: <Navigate to={paths.admin.pages} replace /> },
          { path: 'pages/:key', lazy: async () => ({ Component: (await import('@/pages/admin/ContentPageEditorPage')).ContentPageEditorPage }) },
          { path: 'ai', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).AiHubPage }) },
          // The AI pages are tabs of /admin/ai now; old links still land on their tab.
          { path: 'ai/providers', element: <Navigate to={paths.admin.aiProviders} replace /> },
          { path: 'ai/settings', element: <Navigate to={paths.admin.aiSettings} replace /> },
          { path: 'ai/usage', element: <Navigate to={paths.admin.aiUsage} replace /> },
          { path: 'ai/library', element: <Navigate to={paths.admin.aiLibrary} replace /> },
          { path: 'billing', element: <Navigate to={paths.admin.billing()} replace /> },
          { path: 'courts', lazy: async () => ({ Component: (await import('@/pages/admin/CourtsPage')).CourtsPage }), },
          {
            path: 'billing/subscribers/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/admin/BillingSubscriberPage')).BillingSubscriberPage }),
          },
          { path: 'settings', lazy: async () => ({ Component: (await import('@/pages/admin/AdminHubPages')).AdminSettingsHubPage }) },
          { path: 'notifications', lazy: async () => ({ Component: (await import('@/pages/portal/ExperiencePages')).AdminNotificationsPage }) },
        ],
      },
      ...devRoutes,
      {
        element: <PublicLayout />,
        children: [{ path: '*', element: <NotFoundPage /> }],
      },
    ],
  },
]
