import {
  Wallet,
  ShieldAlert,
  TrendingUp,
  Bot,
  Briefcase,
  CalendarClock,
  CreditCard,
  FileText,
  Gavel,
  Handshake,
  Landmark,
  LayoutDashboard,
  MessagesSquare,
  Newspaper,
  ListTodo,
  Settings,
  Sparkles,
  Users,
  LifeBuoy,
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
  'support',
  'subscriptions',
  'payments',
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
      { to: paths.admin.users, labelKey: 'adminNav.users', icon: Users, section: 'manage', group: 'users', adminPermission: ['advocates.view', 'clients.view'] },
      { to: paths.admin.content, labelKey: 'adminNav.content', icon: FileText, section: 'manage', group: 'platform', adminPermission: ['notifications.view', 'cms.view'] },
      { to: paths.admin.courts(), labelKey: 'adminNav.courts', icon: Gavel, section: 'manage', group: 'platform', adminPermission: 'courts.view' },
      { to: paths.admin.ai, labelKey: 'adminNav.ai', icon: Bot, section: 'manage', group: 'ai', adminPermission: ['ai.view', 'legal.view'] },
      { to: paths.admin.support, labelKey: 'adminNav.support', icon: LifeBuoy, section: 'manage', group: 'support', adminPermission: 'support.view' },
      { to: paths.admin.subscriptionDashboard, labelKey: 'nav.billing', icon: CreditCard, section: 'manage', group: 'subscriptions', adminPermission: ['subscriptions.view', 'billing.view', 'plans.view', 'complimentary.view'] },
      { to: paths.admin.analytics, labelKey: 'adminNav.analytics', icon: TrendingUp, section: 'manage', group: 'analytics', adminPermission: 'analytics.view' },
      // Phase 19 (W1) — Security center (group `security`, docs/SECURITY_CENTER.md).
      { to: paths.admin.securityAlerts, labelKey: 'adminSecurity.nav.security', icon: ShieldAlert, section: 'manage', group: 'security', adminPermission: 'security.view' },
      { to: paths.admin.payments, labelKey: 'adminNav.groups.payments', icon: CreditCard, section: 'manage', group: 'payments', adminPermission: ['payments.view', 'invoices.view', 'billing.view'] },
      { to: paths.admin.settings, labelKey: 'nav.settings', icon: Settings, section: 'manage', group: 'settings' },
    ],
  },
}
