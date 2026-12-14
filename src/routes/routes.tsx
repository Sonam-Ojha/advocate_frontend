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
import { HomePage } from '@/pages/public/HomePage'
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
 *   /            public website      PublicLayout (also /invite/:token)
 *   /login, /register, /forgot-password, /reset-password, /admin/login
 *                authentication      AuthLayout (sign-in pages: GuestOnly)
 *   /advocate/*  advocate portal     AdvocateLayout (role: advocate)
 *   (no client portal: clients use the mobile app only; signed-in clients see /client-app)
 *   /admin/*     Super Admin panel   AdminLayout    (role: super_admin)
 */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { path: paths.home, element: <HomePage /> },
          { path: paths.forbidden, element: <ForbiddenPage /> },
          // Client invitation link (public): shows who invited the client and points to the mobile app (#190).
          { path: '/invite/:token', element: <InvitationPage /> },
          // KNOWN_ISSUES #190: no client portal on the website. Signed-in clients and old /client links land here.
          { path: paths.clientApp, lazy: async () => ({ Component: (await import('@/pages/public/ClientAppPage')).ClientAppPage }) },
          { path: '/client/*', element: <Navigate to={paths.clientApp} replace /> },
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
          // Phase 16 (group C): announcements, support tickets and feedback.
          { path: 'announcements', lazy: async () => ({ Component: (await import('@/pages/portal/AnnouncementsPages')).AdvocateAnnouncementsPage }) },
          { path: 'support', lazy: async () => ({ Component: (await import('@/pages/portal/SupportPages')).AdvocateSupportPage }) },
          { path: 'support/new', lazy: async () => ({ Component: (await import('@/pages/portal/SupportPages')).AdvocateNewTicketPage }) },
          { path: 'support/:uuid', lazy: async () => ({ Component: (await import('@/pages/portal/SupportPages')).AdvocateTicketPage }) },
          { path: 'feedback', lazy: async () => ({ Component: (await import('@/pages/portal/FeedbackPages')).AdvocateFeedbackPage }) },
          { path: 'feedback/new', lazy: async () => ({ Component: (await import('@/pages/portal/FeedbackPages')).AdvocateNewFeedbackPage }) },
          { path: 'feedback/:uuid', lazy: async () => ({ Component: (await import('@/pages/portal/FeedbackPages')).AdvocateFeedbackItemPage }) },
          // Phase 16: my moderation appeals.
          { path: 'appeals', lazy: async () => ({ Component: (await import('@/pages/portal/AppealsPages')).AdvocateAppealsPage }) },
          // Phase 17 group C: "Invite and earn" (platform referral program; not the case referrals).
          { path: 'invite', lazy: async () => ({ Component: (await import('@/pages/portal/InvitePages')).AdvocateInvitePage }) },
          // Phase 18: the feature board.
          { path: 'feature-board', lazy: async () => ({ Component: (await import('@/pages/advocate/FeatureBoardPage')).FeatureBoardPage }) },
        ],
      },
      {
        path: paths.admin.root,
        element: <AdminLayout />,
        children: [
          { index: true, lazy: async () => ({ Component: (await import('@/pages/admin/AdminDashboardPage')).AdminDashboardPage }) },
          // Phase 16: the reserved "Users" page became the advocate and client modules.
          { path: 'users', element: <Navigate to={paths.admin.advocates} replace /> },
          // Phase 16 group B: feature control and the complimentary access list.
          { path: 'features', lazy: async () => ({ Component: (await import('@/pages/admin/FeatureControlPage')).FeatureControlPage }) },
          { path: 'complimentary', lazy: async () => ({ Component: (await import('@/pages/admin/ComplimentaryPage')).ComplimentaryPage }) },
          // Phase 18: remote configuration and platform control (docs/PHASE_18_PLAN.md).
          { path: 'app-control', lazy: async () => ({ Component: (await import('@/pages/admin/AppControlPage')).AppControlPage }) },
          { path: 'feature-board', lazy: async () => ({ Component: (await import('@/pages/admin/FeatureBoardAdminPage')).FeatureBoardAdminPage }) },
          { path: 'feature-board/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/FeatureRequestPage')).FeatureRequestPage }) },
          { path: 'campaigns', lazy: async () => ({ Component: (await import('@/pages/admin/CampaignsPage')).CampaignsPage }) },
          { path: 'campaigns/new', lazy: async () => ({ Component: (await import('@/pages/admin/CampaignPage')).CampaignPage }) },
          { path: 'campaigns/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/CampaignPage')).CampaignPage }) },
          { path: 'integrations', lazy: async () => ({ Component: (await import('@/pages/admin/IntegrationsPage')).IntegrationsPage }) },
          // Phase 19 (W1): Security center (docs/SECURITY_CENTER.md).
          { path: 'security', element: <Navigate to={paths.admin.securityAlerts} replace /> },
          { path: 'security/alerts', lazy: async () => ({ Component: (await import('@/pages/admin/SecurityAlertsPage')).SecurityAlertsPage }) },
          { path: 'security/alerts/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SecurityAlertPage')).SecurityAlertPage }) },
          { path: 'security/sessions', lazy: async () => ({ Component: (await import('@/pages/admin/SecuritySessionsPage')).SecuritySessionsPage }) },
          { path: 'security/two-factor', lazy: async () => ({ Component: (await import('@/pages/admin/TwoFactorPage')).TwoFactorPage }) },
          // Phase 19 (W2): System operations (docs/SYSTEM_OPERATIONS.md).
          { path: 'system', element: <Navigate to={paths.admin.systemHealth} replace /> },
          { path: 'system/health', lazy: async () => ({ Component: (await import('@/pages/admin/SystemHealthPage')).SystemHealthPage }) },
          { path: 'system/backups', lazy: async () => ({ Component: (await import('@/pages/admin/SystemBackupsPage')).SystemBackupsPage }) },
          { path: 'system/errors', lazy: async () => ({ Component: (await import('@/pages/admin/SystemErrorsPage')).SystemErrorsPage }) },
          { path: 'system/errors/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SystemErrorPage')).SystemErrorPage }) },
          { path: 'system/storage', lazy: async () => ({ Component: (await import('@/pages/admin/SystemStoragePage')).SystemStoragePage }) },
          { path: 'system/rate-limits', lazy: async () => ({ Component: (await import('@/pages/admin/SystemRateLimitsPage')).SystemRateLimitsPage }) },
          { path: 'system/security-thresholds', lazy: async () => ({ Component: (await import('@/pages/admin/SystemThresholdsPage')).SystemThresholdsPage }) },
          // Phase 17 group A: Subscription Management (docs/SUBSCRIPTION_MANAGEMENT.md).
          { path: 'subscriptions', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionDashboardPage')).SubscriptionDashboardPage }) },
          { path: 'subscriptions/active', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionListPages')).ActiveSubscriptionsPage }) },
          { path: 'subscriptions/trials', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionListPages')).TrialSubscriptionsPage }) },
          { path: 'subscriptions/expiring', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionListPages')).ExpiringSubscriptionsPage }) },
          { path: 'subscriptions/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionDetailPage')).SubscriptionDetailPage }) },
          { path: 'plans', lazy: async () => ({ Component: (await import('@/pages/admin/PlansPage')).PlansPage }) },
          { path: 'plans/new', lazy: async () => ({ Component: (await import('@/pages/admin/PlanEditorPage')).PlanEditorPage }) },
          { path: 'plans/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/PlanDetailPage')).PlanDetailPage }) },
          { path: 'plans/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/admin/PlanEditorPage')).PlanEditorPage }) },
          { path: 'free-launch', lazy: async () => ({ Component: (await import('@/pages/admin/FreeLaunchPage')).FreeLaunchPage }) },
          // Phase 17 group B: Payments and Billing, Coupons (docs/PAYMENT_ARCHITECTURE.md, docs/BILLING_AND_INVOICES.md).
          { path: 'payments', lazy: async () => ({ Component: (await import('@/pages/admin/PaymentTransactionsPage')).TransactionsPage }) },
          { path: 'payments/failed', lazy: async () => ({ Component: (await import('@/pages/admin/PaymentTransactionsPage')).FailedPaymentsPage }) },
          { path: 'payments/refunds', lazy: async () => ({ Component: (await import('@/pages/admin/PaymentRefundsPage')).PaymentRefundsPage }) },
          { path: 'payments/providers', lazy: async () => ({ Component: (await import('@/pages/admin/PaymentProvidersPage')).PaymentProvidersPage }) },
          { path: 'payments/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/PaymentDetailPage')).PaymentDetailPage }) },
          { path: 'invoices', lazy: async () => ({ Component: (await import('@/pages/admin/AdminInvoicesPage')).AdminInvoicesPage }) },
          { path: 'invoices/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/AdminInvoicesPage')).AdminInvoicePage }) },
          { path: 'billing-settings', lazy: async () => ({ Component: (await import('@/pages/admin/BillingSettingsAdminPage')).BillingSettingsAdminPage }) },
          { path: 'coupons', lazy: async () => ({ Component: (await import('@/pages/admin/CouponsPage')).CouponsPage }) },
          { path: 'coupons/new', lazy: async () => ({ Component: (await import('@/pages/admin/CouponEditorPage')).CouponEditorPage }) },
          { path: 'coupons/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/CouponDetailPage')).CouponDetailPage }) },
          { path: 'coupons/:uuid/edit', lazy: async () => ({ Component: (await import('@/pages/admin/CouponEditorPage')).CouponEditorPage }) },
          // Phase 17 group D1: Growth and Business Analytics (docs/BUSINESS_ANALYTICS.md, docs/AI_COST_MANAGEMENT.md).
          // Phase 17 group C: platform referral program, referral analytics and rewards (docs/REFERRAL_AND_REWARDS.md).
          { path: 'referrals', lazy: async () => ({ Component: (await import('@/pages/admin/ReferralProgramPage')).ReferralProgramPage }) },
          { path: 'referrals/analytics', lazy: async () => ({ Component: (await import('@/pages/admin/ReferralAnalyticsPage')).ReferralAnalyticsPage }) },
          { path: 'referrals/rewards', lazy: async () => ({ Component: (await import('@/pages/admin/ReferralRewardsPage')).ReferralRewardsPage }) },
          { path: 'analytics', element: <Navigate to={paths.admin.analyticsGrowth} replace /> },
          { path: 'analytics/growth', lazy: async () => ({ Component: (await import('@/pages/admin/UserGrowthPage')).UserGrowthPage }) },
          { path: 'analytics/engagement', lazy: async () => ({ Component: (await import('@/pages/admin/EngagementAnalyticsPage')).EngagementAnalyticsPage }) },
          { path: 'analytics/features', lazy: async () => ({ Component: (await import('@/pages/admin/FeatureUsagePage')).FeatureUsagePage }) },
          { path: 'analytics/ai-cost', lazy: async () => ({ Component: (await import('@/pages/admin/AiCostPage')).AiCostPage }) },
          { path: 'analytics/profitability', lazy: async () => ({ Component: (await import('@/pages/admin/ProfitabilityPage')).ProfitabilityPage }) },
          { path: 'analytics/revenue', lazy: async () => ({ Component: (await import('@/pages/admin/RevenueDashboardPage')).RevenueDashboardPage }) },
          { path: 'analytics/subscriptions', lazy: async () => ({ Component: (await import('@/pages/admin/SubscriptionMetricsPage')).SubscriptionMetricsPage }) },
          { path: 'reports', lazy: async () => ({ Component: (await import('@/pages/admin/ScheduledReportsPage')).ScheduledReportsPage }) },
          { path: 'expenses', lazy: async () => ({ Component: (await import('@/pages/admin/BusinessExpensesPage')).BusinessExpensesPage }) },
          // Phase 16 group A: advocates, verification, clients, deletion requests.
          { path: 'advocates', lazy: async () => ({ Component: (await import('@/pages/admin/AdvocatesPage')).AdvocatesPage }) },
          { path: 'advocates/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/AdvocateDetailPage')).AdvocateDetailPage }) },
          { path: 'verification', lazy: async () => ({ Component: (await import('@/pages/admin/VerificationQueuePage')).VerificationQueuePage }) },
          { path: 'verification/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/VerificationRequestPage')).VerificationRequestPage }) },
          { path: 'clients', lazy: async () => ({ Component: (await import('@/pages/admin/ClientsPage')).ClientsPage }) },
          { path: 'clients/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/ClientDetailPage')).ClientDetailPage }) },
          { path: 'deletion-requests', lazy: async () => ({ Component: (await import('@/pages/admin/DeletionRequestsPage')).DeletionRequestsPage }) },
          { path: 'admins', lazy: async () => ({ Component: (await import('@/pages/admin/AdminsPage')).AdminsPage }) },
          { path: 'roles', lazy: async () => ({ Component: (await import('@/pages/admin/AdminRolesPage')).AdminRolesPage }) },
          { path: 'audit', lazy: async () => ({ Component: (await import('@/pages/admin/AdminAuditPage')).AdminAuditPage }) },
          // Phase 16 (group C): announcements, support tickets, feedback, content pages.
          { path: 'announcements', lazy: async () => ({ Component: (await import('@/pages/admin/AdminAnnouncementsPage')).AdminAnnouncementsPage }) },
          { path: 'announcements/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/AdminAnnouncementPage')).AdminAnnouncementPage }) },
          { path: 'support', lazy: async () => ({ Component: (await import('@/pages/admin/SupportTicketsPage')).SupportTicketsPage }) },
          { path: 'support/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/SupportTicketPage')).SupportTicketPage }) },
          { path: 'feedback', lazy: async () => ({ Component: (await import('@/pages/admin/FeedbackListPage')).FeedbackListPage }) },
          { path: 'feedback/:uuid', lazy: async () => ({ Component: (await import('@/pages/admin/FeedbackItemPage')).FeedbackItemPage }) },
          { path: 'pages', lazy: async () => ({ Component: (await import('@/pages/admin/ContentPagesPage')).ContentPagesPage }) },
          { path: 'pages/:key', lazy: async () => ({ Component: (await import('@/pages/admin/ContentPageEditorPage')).ContentPageEditorPage }) },
          { path: 'ai', element: <Navigate to={paths.admin.aiProviders} replace /> },
          { path: 'ai/providers', lazy: async () => ({ Component: (await import('@/pages/admin/AiProvidersPage')).AiProvidersPage }), },
          { path: 'ai/settings', lazy: async () => ({ Component: (await import('@/pages/admin/AiSettingsPage')).AiSettingsPage }), },
          { path: 'ai/usage', lazy: async () => ({ Component: (await import('@/pages/admin/AiUsagePage')).AiUsagePage }), },
          { path: 'ai/library', lazy: async () => ({ Component: (await import('@/pages/admin/AiLibraryPage')).AiLibraryPage }), },
          { path: 'billing', lazy: async () => ({ Component: (await import('@/pages/admin/BillingPage')).BillingPage }), },
          { path: 'courts', lazy: async () => ({ Component: (await import('@/pages/admin/CourtsPage')).CourtsPage }), },
          { path: 'moderation', lazy: async () => ({ Component: (await import('@/pages/admin/ModerationPage')).ModerationPage }), },
          // Phase 16: appeals are a tab of the moderation page; one appeal has its own page.
          { path: 'moderation/appeals', element: <Navigate to={paths.admin.moderation('appeals')} replace /> },
          {
            path: 'moderation/appeals/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/admin/ModerationAppealPage')).ModerationAppealPage }),
          },
          {
            path: 'moderation/reports/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/admin/ModerationReportPage')).ModerationReportPage }),
          },
          {
            path: 'moderation/users/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/admin/ModerationUserPage')).ModerationUserPage }),
          },
          {
            path: 'billing/subscribers/:uuid',
            lazy: async () => ({ Component: (await import('@/pages/admin/BillingSubscriberPage')).BillingSubscriberPage }),
          },
          { path: 'settings', element: <AccountSettingsPage /> },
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
