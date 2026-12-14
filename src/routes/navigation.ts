import {
  Siren,
  MonitorCheck,
  Fingerprint,
  Bug,
  DatabaseBackup,
  Gauge,
  HardDrive,
  HeartPulse,
  ShieldCheck,
  BellRing,
  Cable,
  MonitorSmartphone,
  Vote,
  ArrowLeftRight,
  CircleX,
  Plug,
  ReceiptText,
  Settings2,
  TicketPercent,
  Undo2,
  Activity,
  Award,
  ChartLine,
  Share2,
  Hourglass,
  Rocket,
  Tag,
  TimerReset,
  BadgeCheck,
  Cpu,
  PiggyBank,
  Banknote,
  Repeat,
  FileClock,
  Puzzle,
  TrendingUp,
  BarChart3,
  Bot,
  Briefcase,
  CalendarClock,
  CreditCard,
  FileText,
  Gavel,
  Handshake,
  Landmark,
  LayoutDashboard,
  Library,
  MessagesSquare,
  Newspaper,
  ShieldAlert,
  ListTodo,
  Settings,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  Users,
  Wallet,
  Gift,
  KeyRound,
  LifeBuoy,
  Megaphone,
  MessageSquareText,
  Scale,
  ScrollText,
  ToggleRight,
  UserX,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/features/auth/types'
import { paths } from './paths'

/** No client portal on the website (clients use the mobile app only). */
export type PortalKey = 'advocate' | 'admin'

/** Sidebar group: day-to-day work ("Main menu") or administration ("Manage"). */
export type NavSection = 'main' | 'manage'

export interface NavItem {
  to: string
  /** i18n key in the `common` namespace. */
  labelKey: string
  /** Lucide icon (same icon names are used in the mobile app). */
  icon: LucideIcon
  section: NavSection
  /** Match the path exactly (used for portal roots). */
  end?: boolean
  /** Optional permission required to see the item (checked in Phase 02+). */
  permission?: string
  /** Live count shown on the item (Phase 14: unread chat messages). */
  badge?: 'chat'
  /** Phase 16 (Super Admin console): admin permission(s) of which one is needed to see the item (`user.admin.permissions`). */
  adminPermission?: string | string[]
  /** Phase 16: sidebar group of the Super Admin console. */
  group?: AdminNavGroup
}

/**
 * Phase 16: groups of the Super Admin console sidebar, in display order. Phase 17 (requirements §25) adds the business groups
 * `subscriptions` (Subscription management), `payments` (Payments and billing), `growth` (Growth and rewards) and `analytics`
 * (Business analytics). A group is shown only when it holds an item the admin may open, so add items only for working pages.
 */
export const ADMIN_NAV_GROUPS = [
  'overview',
  'users',
  'platform',
  'ai',
  'community',
  'legal',
  'support',
  'business',
  'subscriptions',
  'payments',
  'growth',
  'analytics',
  'security',
  'system',
  'settings',
] as const
export type AdminNavGroup = (typeof ADMIN_NAV_GROUPS)[number]

export interface PortalDefinition {
  key: PortalKey
  titleKey: string
  roles: Role[]
  nav: NavItem[]
  /** Phase 16: the sidebar shows collapsible groups (`item.group`) instead of the two sections. */
  grouped?: boolean
}

export const portals: Record<PortalKey, PortalDefinition> = {
  advocate: {
    key: 'advocate',
    titleKey: 'portal.advocate',
    roles: ['advocate'],
    nav: [
      { to: paths.advocate.root, labelKey: 'nav.dashboard', icon: LayoutDashboard, section: 'main', end: true },
      { to: paths.advocate.cases, labelKey: 'nav.cases', icon: Briefcase, section: 'main' },
      { to: paths.advocate.clients, labelKey: 'nav.clients', icon: Users, section: 'main' },
      { to: paths.advocate.chat, labelKey: 'nav.chat', icon: MessagesSquare, section: 'main', badge: 'chat' },
      { to: paths.advocate.hearings, labelKey: 'nav.hearings', icon: CalendarClock, section: 'main' },
      { to: paths.advocate.tasks, labelKey: 'nav.tasks', icon: ListTodo, section: 'main' },
      { to: paths.advocate.courts(), labelKey: 'nav.courtTracker', icon: Gavel, section: 'main' },
      { to: paths.advocate.documents, labelKey: 'nav.documents', icon: FileText, section: 'main' },
      { to: paths.advocate.ai, labelKey: 'nav.legalAi', icon: Sparkles, section: 'main', permission: 'ai.assistant.use' },
      { to: paths.advocate.finance, labelKey: 'nav.finance', icon: Wallet, section: 'main' },
      { to: paths.advocate.network(), labelKey: 'nav.network', icon: Handshake, section: 'main' },
      { to: paths.advocate.community(), labelKey: 'nav.community', icon: Newspaper, section: 'main' },
      { to: paths.advocate.chambers, labelKey: 'nav.chambers', icon: Landmark, section: 'manage' },
      { to: paths.advocate.subscription(), labelKey: 'nav.subscription', icon: CreditCard, section: 'manage' },
      { to: paths.advocate.settings, labelKey: 'nav.settings', icon: Settings, section: 'manage' },
    ],
  },
  admin: {
    key: 'admin',
    titleKey: 'portal.admin',
    // Phase 16: access is `user.admin` (checked by RequireAdmin), not this role list.
    roles: ['super_admin'],
    grouped: true,
    nav: [
      { to: paths.admin.root, labelKey: 'adminNav.dashboard', icon: LayoutDashboard, section: 'main', end: true, group: 'overview', adminPermission: 'dashboard.view' },
      { to: paths.admin.advocates, labelKey: 'adminNav.advocates', icon: Scale, section: 'manage', group: 'users', adminPermission: 'advocates.view' },
      { to: paths.admin.verification, labelKey: 'adminNav.verification', icon: BadgeCheck, section: 'manage', group: 'users', adminPermission: 'verification.view' },
      { to: paths.admin.clients, labelKey: 'adminNav.clients', icon: Users, section: 'manage', group: 'users', adminPermission: 'clients.view' },
      { to: paths.admin.deletionRequests, labelKey: 'adminNav.deletionRequests', icon: UserX, section: 'manage', group: 'users', adminPermission: ['advocates.view', 'clients.view'] },
      { to: paths.admin.features, labelKey: 'adminNav.features', icon: ToggleRight, section: 'manage', group: 'platform', adminPermission: 'features.view' },
      // Phase 18: app control, feature board and notification campaigns (platform), integrations (settings).
      { to: paths.admin.appControl, labelKey: 'adminControlNav.appControl', icon: MonitorSmartphone, section: 'manage', group: 'platform', adminPermission: 'app_control.view' },
      { to: paths.admin.featureBoard, labelKey: 'adminControlNav.featureBoard', icon: Vote, section: 'manage', group: 'platform', adminPermission: 'feature_board.view' },
      { to: paths.admin.campaigns(), labelKey: 'adminControlNav.campaigns', icon: BellRing, section: 'manage', group: 'platform', adminPermission: 'notifications.view' },
      { to: paths.admin.announcements, labelKey: 'adminNav.announcements', icon: Megaphone, section: 'manage', group: 'platform', adminPermission: 'announcements.view' },
      { to: paths.admin.pages, labelKey: 'adminNav.pages', icon: FileText, section: 'manage', group: 'platform', adminPermission: 'cms.view' },
      { to: paths.admin.courts(), labelKey: 'adminNav.courts', icon: Gavel, section: 'manage', group: 'platform', adminPermission: 'courts.view' },
      { to: paths.admin.aiProviders, labelKey: 'nav.aiProviders', icon: Bot, section: 'manage', group: 'ai', adminPermission: 'ai.view' },
      { to: paths.admin.aiSettings, labelKey: 'nav.aiSettings', icon: SlidersHorizontal, section: 'manage', group: 'ai', adminPermission: 'ai.view' },
      { to: paths.admin.aiUsage, labelKey: 'nav.aiUsage', icon: BarChart3, section: 'manage', group: 'ai', adminPermission: 'ai.view' },
      { to: paths.admin.moderation(), labelKey: 'nav.moderation', icon: ShieldAlert, section: 'manage', group: 'community', adminPermission: 'moderation.view' },
      { to: paths.admin.aiLibrary, labelKey: 'adminNav.legalLibrary', icon: Library, section: 'manage', group: 'legal', adminPermission: 'legal.view' },
      { to: paths.admin.support, labelKey: 'adminNav.support', icon: LifeBuoy, section: 'manage', group: 'support', adminPermission: 'support.view' },
      { to: paths.admin.feedback, labelKey: 'adminNav.feedback', icon: MessageSquareText, section: 'manage', group: 'support', adminPermission: 'feedback.view' },
      { to: paths.admin.billing(), labelKey: 'nav.billing', icon: CreditCard, section: 'manage', group: 'business', adminPermission: 'billing.view' },
      // Phase 17 — Subscription management (group `subscriptions`, requirements §25 order; coupons are added by group B).
      { to: paths.admin.subscriptionDashboard, labelKey: 'adminSubscriptions.nav.dashboard', icon: LayoutDashboard, section: 'manage', end: true, group: 'subscriptions', adminPermission: ['subscriptions.view', 'billing.view', 'plans.view'] },
      { to: paths.admin.plans, labelKey: 'adminSubscriptions.nav.plans', icon: Tag, section: 'manage', group: 'subscriptions', adminPermission: 'plans.view' },
      { to: paths.admin.subscriptionsActive, labelKey: 'adminSubscriptions.nav.active', icon: Users, section: 'manage', group: 'subscriptions', adminPermission: 'subscriptions.view' },
      { to: paths.admin.subscriptionsTrials, labelKey: 'adminSubscriptions.nav.trials', icon: Hourglass, section: 'manage', group: 'subscriptions', adminPermission: 'subscriptions.view' },
      { to: paths.admin.complimentary, labelKey: 'adminNav.complimentary', icon: Gift, section: 'manage', group: 'subscriptions', adminPermission: 'complimentary.view' },
      { to: paths.admin.subscriptionsExpiring, labelKey: 'adminSubscriptions.nav.expiring', icon: TimerReset, section: 'manage', group: 'subscriptions', adminPermission: 'subscriptions.view' },
      { to: paths.admin.coupons, labelKey: 'adminPayments.nav.coupons', icon: TicketPercent, section: 'manage', group: 'subscriptions', adminPermission: 'coupons.view' },
      { to: paths.admin.freeLaunch, labelKey: 'adminSubscriptions.nav.freeLaunch', icon: Rocket, section: 'manage', group: 'subscriptions', adminPermission: 'billing.view' },
      // Phase 17 — Payments and billing (group `payments`, requirements §25 order).
      { to: paths.admin.transactions, labelKey: 'adminPayments.nav.transactions', icon: ArrowLeftRight, section: 'manage', end: true, group: 'payments', adminPermission: 'payments.view' },
      { to: paths.admin.failedPayments, labelKey: 'adminPayments.nav.failed', icon: CircleX, section: 'manage', group: 'payments', adminPermission: 'payments.view' },
      { to: paths.admin.refunds(), labelKey: 'adminPayments.nav.refunds', icon: Undo2, section: 'manage', group: 'payments', adminPermission: 'payments.view' },
      { to: paths.admin.invoices, labelKey: 'adminPayments.nav.invoices', icon: ReceiptText, section: 'manage', group: 'payments', adminPermission: 'invoices.view' },
      { to: paths.admin.paymentProviders, labelKey: 'adminPayments.nav.providers', icon: Plug, section: 'manage', group: 'payments', adminPermission: 'payments.view' },
      { to: paths.admin.billingSettings, labelKey: 'adminPayments.nav.billingSettings', icon: Settings2, section: 'manage', group: 'payments', adminPermission: 'billing.view' },
      // Phase 17 — Growth and rewards (group `growth`): referral program, referral analytics and rewards go before user growth.
      { to: paths.admin.referralProgram, labelKey: 'platformReferrals.nav.program', icon: Share2, section: 'manage', end: true, group: 'growth', adminPermission: 'referrals.view' },
      { to: paths.admin.referralAnalytics, labelKey: 'platformReferrals.nav.analytics', icon: ChartLine, section: 'manage', group: 'growth', adminPermission: 'referrals.view' },
      { to: paths.admin.referralRewards, labelKey: 'platformReferrals.nav.rewards', icon: Award, section: 'manage', group: 'growth', adminPermission: 'referrals.view' },
      { to: paths.admin.analyticsGrowth, labelKey: 'adminBusiness.nav.userGrowth', icon: TrendingUp, section: 'manage', group: 'growth', adminPermission: 'analytics.view' },
      { to: paths.admin.analyticsEngagement, labelKey: 'adminBusiness.nav.engagement', icon: Activity, section: 'manage', group: 'growth', adminPermission: 'analytics.view' },
      // Phase 17 — Business analytics (group `analytics`): revenue dashboard and subscription metrics go first, scheduled reports last.
      { to: paths.admin.analyticsRevenue, labelKey: 'adminRevenue.nav.revenue', icon: Banknote, section: 'manage', group: 'analytics', adminPermission: 'analytics.view' },
      { to: paths.admin.analyticsSubscriptions, labelKey: 'adminRevenue.nav.subscriptionMetrics', icon: Repeat, section: 'manage', group: 'analytics', adminPermission: 'analytics.view' },
      { to: paths.admin.analyticsFeatures, labelKey: 'adminBusiness.nav.featureUsage', icon: Puzzle, section: 'manage', group: 'analytics', adminPermission: 'analytics.view' },
      { to: paths.admin.analyticsAiCost, labelKey: 'adminBusiness.nav.aiCost', icon: Cpu, section: 'manage', group: 'analytics', adminPermission: 'analytics.view' },
      { to: paths.admin.expenses, labelKey: 'adminBusiness.nav.expenses', icon: Wallet, section: 'manage', group: 'analytics', adminPermission: 'expenses.view' },
      { to: paths.admin.analyticsProfitability, labelKey: 'adminBusiness.nav.profitability', icon: PiggyBank, section: 'manage', group: 'analytics', adminPermission: 'analytics.view' },
      { to: paths.admin.reports, labelKey: 'adminRevenue.nav.reports', icon: FileClock, section: 'manage', group: 'analytics', adminPermission: 'reports.view' },
      // Phase 19 (W1) — Security center (group `security`, docs/SECURITY_CENTER.md); two-factor is every admin's own page.
      { to: paths.admin.securityAlerts, labelKey: 'adminSecurity.nav.alerts', icon: Siren, section: 'manage', group: 'security', adminPermission: 'security.view' },
      { to: paths.admin.securitySessions, labelKey: 'adminSecurity.nav.sessions', icon: MonitorCheck, section: 'manage', group: 'security', adminPermission: 'security.view' },
      { to: paths.admin.securityTwoFactor, labelKey: 'adminSecurity.nav.twoFactor', icon: Fingerprint, section: 'manage', group: 'security' },
      // Phase 19 (W2) — System operations (group `system`, docs/SYSTEM_OPERATIONS.md).
      { to: paths.admin.systemHealth, labelKey: 'adminSystem.nav.health', icon: HeartPulse, section: 'manage', group: 'system', adminPermission: 'system.view' },
      { to: paths.admin.systemBackups, labelKey: 'adminSystem.nav.backups', icon: DatabaseBackup, section: 'manage', group: 'system', adminPermission: 'system.view' },
      { to: paths.admin.systemErrors, labelKey: 'adminSystem.nav.errors', icon: Bug, section: 'manage', group: 'system', adminPermission: 'system.view' },
      { to: paths.admin.systemStorage, labelKey: 'adminSystem.nav.storage', icon: HardDrive, section: 'manage', group: 'system', adminPermission: 'system.view' },
      { to: paths.admin.systemRateLimits, labelKey: 'adminSystem.nav.rateLimits', icon: Gauge, section: 'manage', group: 'system', adminPermission: 'system.view' },
      { to: paths.admin.systemThresholds, labelKey: 'adminSystem.nav.thresholds', icon: ShieldCheck, section: 'manage', group: 'system', adminPermission: 'system.view' },
      { to: paths.admin.admins, labelKey: 'adminNav.admins', icon: UserCog, section: 'manage', group: 'settings', adminPermission: 'admins.view' },
      { to: paths.admin.roles, labelKey: 'adminNav.roles', icon: KeyRound, section: 'manage', group: 'settings', adminPermission: 'roles.view' },
      { to: paths.admin.integrations, labelKey: 'adminControlNav.integrations', icon: Cable, section: 'manage', group: 'settings', adminPermission: 'integrations.view' },
      { to: paths.admin.audit, labelKey: 'adminNav.audit', icon: ScrollText, section: 'manage', group: 'settings', adminPermission: 'audit.view' },
      { to: paths.admin.settings, labelKey: 'nav.settings', icon: Settings, section: 'manage', group: 'settings' },
    ],
  },
}
