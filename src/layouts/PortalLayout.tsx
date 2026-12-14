import { useQueryClient } from '@tanstack/react-query'
import { LogOut as LeaveIcon, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { adminSessionApi, useAdminAccess } from '@/features/admin/access'
import { AdminSearch } from '@/features/admin/AdminSearch'
import { ReauthDialog } from '@/features/admin/ReauthDialog'
import { RequireAdmin } from '@/features/admin/RequireAdmin'
import { RequireRole } from '@/features/auth/RequireRole'
import { authKeys, useAuth } from '@/features/auth/context'
import { blockedFeature } from '@/features/auth/featureAccess'
import { FeatureNotice } from '@/features/auth/FeatureNotice'
import { settingsFor } from '@/features/auth/types'
import { SubscriptionBanner } from '@/features/billing/SubscriptionBanner'
import { useCurrentPractice } from '@/features/chambers/practice'
import { PracticeSwitcher, PracticeSync } from '@/features/chambers/PracticeSwitcher'
import { useChatUnread } from '@/features/chat/queries'
import { AnnouncementsBanner } from '@/features/content/AnnouncementsBanner'
import { useChatRealtime } from '@/features/chat/realtime'
import { NotificationBell } from '@/features/notifications/Bell'
import { MaintenanceNotice } from '@/features/platform/MaintenanceNotice'
import { useMaintenance } from '@/features/platform/useMaintenance'
import { HeaderSearch } from '@/features/search/HeaderSearch'
import type { NavItem, PortalDefinition } from '@/routes/navigation'
import { paths } from '@/routes/paths'
import { PortalShell } from './PortalShell'
import type { UserMenuExtra } from './UserMenu'

interface PortalLayoutProps {
  portal: PortalDefinition
}

/**
 * Guarded shell used by the advocate, client and Super Admin portals. Each
 * portal supplies its own navigation and allowed roles, so the three areas
 * stay isolated while sharing one adaptive frame (see PortalShell).
 */
export function PortalLayout({ portal }: PortalLayoutProps) {
  const { t } = useTranslation()
  const { hasPermission, user, signOut } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const blocked = portal.key === 'admin' ? null : blockedFeature(user, pathname)
  const { admin } = useAdminAccess()
  const isAdminPortal = portal.key === 'admin'
  const items = portal.nav.filter((item) => (!item.permission || hasPermission(item.permission)) && allowedForAdmin(item, admin?.permissions))
  // Advocates who belong to more than one practice (independent practice, chambers) can switch.
  const { practices } = useCurrentPractice()
  const switcher = portal.key === 'advocate' && practices.length > 1
  // Phase 14: chat for advocates and clients (Super Admin has no chat): unread badge and real-time inbox.
  const chat = portal.key !== 'admin' && Boolean(user)
  const unread = useChatUnread(chat)
  // Phase 18 (D4): maintenance replaces advocate and client pages (people with console access are let through by the server).
  const maintenance = useMaintenance(!isAdminPortal && !admin)
  useChatRealtime(user?.uuid ?? null, chat)

  const handleSignOut = () => {
    const signInPath = portal.key === 'admin' ? paths.adminLogin : paths.login
    void signOut().finally(() => navigate(signInPath, { replace: true }))
  }

  // Phase 16: advocates with admin access open the console from their menu; in the console they can leave it and keep
  // their ordinary session (the admin session ends, the advocate session stays).
  const dualRole = Boolean(user && user.roles.some((role) => role !== 'super_admin'))
  const menuExtras: UserMenuExtra[] = []
  if (!isAdminPortal && admin) {
    menuExtras.push({ label: t('adminConsole.open'), icon: ShieldCheck, to: paths.admin.root, testId: 'open-admin-console' })
  }
  if (isAdminPortal && dualRole && user) {
    menuExtras.push({
      label: t('adminConsole.leave'),
      icon: LeaveIcon,
      testId: 'leave-admin-console',
      onSelect: () => {
        void adminSessionApi
          .end()
          .catch(() => undefined)
          .finally(() => {
            void queryClient.invalidateQueries({ queryKey: authKeys.me })
            navigate(settingsFor(user), { replace: true })
          })
      },
    })
  }

  const shell = (
    <>
      {isAdminPortal ? <ReauthDialog /> : null}
      <PortalShell
        portal={portal}
        items={items}
        user={user}
        settingsTo={user ? settingsFor(user) : undefined}
        onSignOut={handleSignOut}
        headerSlot={switcher ? <PracticeSwitcher /> : undefined}
        actionsSlot={user ? <NotificationBell portal={portal.key} /> : undefined}
        badges={chat ? { chat: unread.data?.messages ?? 0 } : undefined}
        // Phase 15: universal search and help for advocates and clients; Phase 16: the console's own module search.
        searchSlot={user ? (portal.key === 'admin' ? <AdminSearch items={items} /> : <HeaderSearch portal={portal.key} />) : undefined}
        helpTo={portal.key === 'admin' ? undefined : paths[portal.key].help}
        menuExtras={menuExtras}
      >
        {portal.key === 'advocate' ? <PracticeSync /> : null}
        {/* Not shown on the subscription page itself: it explains the same state and offers the same actions (as in the app). */}
        {portal.key === 'advocate' ? <SubscriptionBanner hidden={pathname === paths.advocate.subscription()} /> : null}
        {/* Phase 16: live announcements for advocates and clients (not on the announcements page, which lists them all). */}
        {portal.key !== 'admin' ? <AnnouncementsBanner portal={portal.key} hidden={pathname === paths[portal.key].announcements} /> : null}
        {/* Phase 16: a page whose feature is off for this person explains why instead of opening (as in the app). */}
        {maintenance ? (
          <MaintenanceNotice state={maintenance} />
        ) : blocked ? (
          <FeatureNotice feature={blocked.feature} reason={blocked.reason} advocate={portal.key === 'advocate'} />
        ) : (
          <Outlet />
        )}
      </PortalShell>
    </>
  )

  // Phase 16: the console is guarded by admin access (`user.admin`), the other portals by role.
  return isAdminPortal ? <RequireAdmin>{shell}</RequireAdmin> : <RequireRole roles={portal.roles}>{shell}</RequireRole>
}

/** Phase 16: a console item with `adminPermission` needs one of those admin permissions. */
function allowedForAdmin(item: NavItem, permissions: string[] | undefined): boolean {
  if (!item.adminPermission) return true
  const needed = Array.isArray(item.adminPermission) ? item.adminPermission : [item.adminPermission]
  return needed.some((permission) => permissions?.includes(permission))
}
