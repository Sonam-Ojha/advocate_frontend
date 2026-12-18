import { ChevronDown, ChevronsLeft, ChevronsRight, Ellipsis } from 'lucide-react'
import { useEffect, useId, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { matchPath, NavLink, useLocation } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { Avatar } from '@/components/ui'
import type { AuthUser } from '@/features/auth/types'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { ADMIN_NAV_GROUPS, type AdminNavGroup, type NavItem, type NavSection, type PortalDefinition } from '@/routes/navigation'
import { UserMenu, type UserMenuExtra } from './UserMenu'

/** Bottom navigation shows at most this many slots; extra items move into "More". */
const BOTTOM_NAV_SLOTS = 5

interface PortalShellProps {
  portal: PortalDefinition
  items: NavItem[]
  user: AuthUser | null
  /** Account settings path for the header menu. */
  settingsTo?: string
  onSignOut?: () => void
  /** Extra header control before the language switcher (advocates: the practice switcher). */
  headerSlot?: ReactNode
  /** Header controls before the account menu (Phase 14: the notification bell). */
  actionsSlot?: ReactNode
  /** Live counts for nav items with a `badge` (Phase 14: unread chat messages). */
  badges?: Partial<Record<NonNullable<NavItem['badge']>, number>>
  /** Phase 15: header search (advocate and client portals). */
  searchSlot?: ReactNode
  /** Phase 15: help and support page for the account menu. */
  helpTo?: string
  /** Phase 16: extra account-menu entries. */
  menuExtras?: UserMenuExtra[]
  children: ReactNode
}

/** Desktop sidebar state (Phase 15, D8), remembered on this device. */
export const SIDEBAR_STORAGE_KEY = 'lw.sidebarCollapsed'

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function storeCollapsed(value: boolean) {
  try {
    if (value) window.localStorage.setItem(SIDEBAR_STORAGE_KEY, '1')
    else window.localStorage.removeItem(SIDEBAR_STORAGE_KEY)
  } catch {
    // Not remembered: it still applies for this visit.
  }
}

/** Small count on a nav icon ("3", "99+"); nothing when zero. */
function NavBadge({ count, label, className }: { count: number | undefined; label: string; className?: string }) {
  if (!count) return null
  return (
    <span
      className={cn('inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-pill bg-danger px-1 text-[10px] leading-none font-semibold text-primary-foreground', className)}
      data-testid="nav-badge"
    >
      <span aria-hidden>{count > 99 ? '99+' : count}</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

/**
 * Presentational portal frame shared by the advocate, client and Super Admin
 * areas (guards live in PortalLayout):
 *
 * - desktop (≥1024px): full dark sidebar with section labels; Phase 15: it can be collapsed to the
 *   icon rail (remembered on this device), with a tooltip naming each icon;
 * - tablet (768–1023px): collapsed icon rail with short labels and tooltips;
 * - phone (<768px): top bar + bottom navigation (overflow under "More").
 */
export function PortalShell({ portal, items, user, settingsTo, onSignOut, headerSlot, actionsSlot, badges, searchSlot, helpTo, menuExtras, children }: PortalShellProps) {
  const { t, i18n } = useTranslation()
  const home = items[0]?.to ?? '/'
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const desktop = useMediaQuery('(min-width: 1024px)')
  const wide = !collapsed
  const rail = !desktop || collapsed
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null)

  const toggle = () => {
    setCollapsed((value) => {
      storeCollapsed(!value)
      return !value
    })
    setTip(null)
  }
  const showTip = (label: string) => (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    if (!rail) return
    const rect = event.currentTarget.getBoundingClientRect()
    setTip({ label, top: rect.top + rect.height / 2 })
  }
  const hideTip = () => setTip(null)

  return (
    <div className="min-h-dvh bg-background" data-layout={`portal-${portal.key}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2"
      >
        {t('nav.skipToContent')}
      </a>

      <aside
        className={cn('fixed inset-y-0 left-0 z-30 hidden w-24 flex-col bg-sidebar text-sidebar-foreground transition-[width] md:flex', wide && 'lg:w-64')}
        data-collapsed={collapsed ? 'true' : 'false'}
        data-testid="sidebar"
      >
        <div className={cn('flex h-20 items-center justify-center px-4', wide && 'lg:justify-start lg:px-6')}>
          <BrandMark to={home} subtitle={t(portal.titleKey)} tone="sidebar" className={cn('hidden', wide && 'lg:flex')} />
          <BrandMark to={home} tone="sidebar" compact className={cn(wide && 'lg:hidden')} />
        </div>
        <nav aria-label={t('nav.mainNavigation')} className={cn('flex-1 overflow-y-auto px-2 pb-4', wide && 'lg:px-4')} onScroll={hideTip}>
          {portal.grouped ? (
            <GroupedNav items={items} wide={wide} badges={badges} showTip={showTip} hideTip={hideTip} />
          ) : null}
          {(portal.grouped ? [] : (['main', 'manage'] as NavSection[])).map((section) => {
            const sectionItems = items.filter((item) => item.section === section)
            if (sectionItems.length === 0) return null
            return (
              <div key={section} className={cn('mt-4 first:mt-2', wide && 'lg:mt-6')}>
                <p className={cn('mb-2 hidden px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase', wide && 'lg:block')}>
                  {t(section === 'main' ? 'nav.mainMenu' : 'nav.manage')}
                </p>
                {section === 'manage' ? <hr className={cn('mx-2 mb-4 border-sidebar-border', wide && 'lg:hidden')} /> : null}
                <ul className="flex flex-col gap-1">
                  {sectionItems.map((item) => (
                    <li key={item.to}>
                      <SidebarLink
                        item={item}
                        label={t(item.labelKey)}
                        count={item.badge ? badges?.[item.badge] : undefined}
                        wide={wide}
                        onShowTip={showTip(t(item.labelKey))}
                        onHideTip={hideTip}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </nav>
        {user ? (
          <div className={cn('border-t border-sidebar-border p-3', wide && 'lg:p-4')}>
            <div className={cn('flex items-center justify-center gap-3', wide && 'lg:justify-start')}>
              <Avatar name={user.name} size="md" className="bg-sidebar-hover text-sidebar-foreground" />
              <div className={cn('hidden min-w-0', wide && 'lg:block')}>
                <p className="truncate text-sm font-medium text-sidebar-foreground">{user.name}</p>
                {/* In the console, the admin role (Owner Admin, Support Admin, …) rather than the account role. */}
                <p className="truncate text-xs text-sidebar-muted">
                  {portal.key === 'admin' && user.admin
                    ? user.admin.level === 'owner'
                      ? t('adminConsole.presetRoles.owner')
                      : user.admin.role && i18n.exists(`adminConsole.presetRoles.${user.admin.role}`)
                        ? t(`adminConsole.presetRoles.${user.admin.role}`)
                        : (user.admin.role_name ?? t('roles.super_admin'))
                    : user.roles.map((role) => t(`roles.${role}`)).join(', ')}
                </p>
              </div>
            </div>
          </div>
        ) : null}
        <div className="hidden border-t border-sidebar-border p-2 lg:block">
          <button
            type="button"
            onClick={toggle}
            aria-pressed={collapsed}
            aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            title={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
            className={cn(
              'flex h-10 w-full items-center justify-center gap-2 rounded-control text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground',
              wide && 'justify-start px-3',
            )}
            data-testid="sidebar-toggle"
          >
            {collapsed ? <ChevronsRight size={18} aria-hidden /> : <ChevronsLeft size={18} aria-hidden />}
            {wide ? <span>{t('nav.collapseSidebar')}</span> : null}
          </button>
        </div>
      </aside>
      {tip ? (
        <div
          role="tooltip"
          className="pointer-events-none fixed left-[calc(6rem+0.5rem)] z-40 hidden -translate-y-1/2 animate-fade-in rounded-control bg-foreground px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-background shadow-raised md:block"
          style={{ top: tip.top }}
          data-testid="sidebar-tooltip"
        >
          {tip.label}
        </div>
      ) : null}

      <div className={cn('flex min-h-dvh flex-col transition-[padding] md:pl-24', wide && 'lg:pl-64')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 sm:gap-3 border-b border-border bg-surface/90 px-3 backdrop-blur sm:px-4 md:px-6 lg:px-8">
          {headerSlot ? (
            <BrandMark to={home} compact className="shrink-0 md:hidden" />
          ) : (
            <BrandMark to={home} subtitle={t(portal.titleKey)} className="md:hidden" />
          )}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 md:justify-start">{headerSlot}</div>
          {searchSlot}
          {/* Phase 18 (D1): the Super Admin console is English-only. */}
          {portal.key === 'admin' ? null : <LanguageSwitcher className="hidden xl:flex" />}
          {actionsSlot}
          {user ? <UserMenu user={user} settingsTo={settingsTo} helpTo={helpTo} onSignOut={onSignOut} extras={menuExtras} hideLanguage={portal.key === 'admin'} /> : null}
        </header>
        <main id="main" className="mx-auto w-full max-w-[1920px] flex-1 px-4 pt-6 pb-28 md:px-6 md:pb-10 lg:px-8 lg:pt-8">
          {children}
        </main>
      </div>

      <BottomNav items={items} badges={badges} />
    </div>
  )
}

/** Phase 16: open / closed groups of the Super Admin sidebar, remembered on this device. */
export const ADMIN_GROUPS_STORAGE_KEY = 'lw.adminNavClosed'

function readClosedGroups(): AdminNavGroup[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ADMIN_GROUPS_STORAGE_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((g): g is AdminNavGroup => (ADMIN_NAV_GROUPS as readonly string[]).includes(g)) : []
  } catch {
    return []
  }
}

/**
 * Phase 16: the Super Admin console sidebar — modules in collapsible groups (Overview, User management, …). The group of
 * the current page is always open. In the icon rail (tablet, collapsed sidebar) groups are separated by a line.
 */
function GroupedNav({
  items,
  wide,
  badges,
  showTip,
  hideTip,
}: {
  items: NavItem[]
  wide: boolean
  badges?: PortalShellProps['badges']
  showTip: (label: string) => (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => void
  hideTip: () => void
}) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [closed, setClosed] = useState<AdminNavGroup[]>(readClosedGroups)
  const desktop = useMediaQuery('(min-width: 1024px)')
  const expanded = wide && desktop

  const toggle = (group: AdminNavGroup) => {
    setClosed((current) => {
      const next = current.includes(group) ? current.filter((g) => g !== group) : [...current, group]
      try {
        localStorage.setItem(ADMIN_GROUPS_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Private mode: the choice lasts for this page only.
      }
      return next
    })
  }

  return (
    <>
      {ADMIN_NAV_GROUPS.map((group, index) => {
        const groupItems = items.filter((item) => (item.group ?? 'overview') === group)
        if (groupItems.length === 0) return null
        const active = groupItems.some((item) => matchPath({ path: item.to.split('?')[0], end: Boolean(item.end) }, pathname))
        const open = !expanded || active || !closed.includes(group)
        const listId = `admin-nav-${group}`
        return (
          <div key={group} className={cn('mt-3 first:mt-2', wide && 'lg:mt-4')} data-nav-group={group}>
            {index > 0 ? <hr className={cn('mx-2 mb-3 border-sidebar-border', wide && 'lg:hidden')} /> : null}
            <button
              type="button"
              onClick={() => toggle(group)}
              aria-expanded={open}
              aria-controls={listId}
              disabled={active}
              className={cn(
                'mb-1 hidden w-full items-center justify-between rounded-control px-3 py-1.5 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase transition-colors hover:text-sidebar-foreground disabled:cursor-default disabled:hover:text-sidebar-muted',
                wide && 'lg:flex',
              )}
            >
              <span>{t(`adminNav.groups.${group}`)}</span>
              {active ? null : <ChevronDown size={14} aria-hidden className={cn('transition-transform', !open && '-rotate-90')} />}
            </button>
            <ul id={listId} className={cn('flex flex-col gap-1', !open && 'lg:hidden')}>
              {groupItems.map((item) => (
                <li key={item.to}>
                  <SidebarLink
                    item={item}
                    label={t(item.labelKey)}
                    count={item.badge ? badges?.[item.badge] : undefined}
                    wide={wide}
                    onShowTip={showTip(t(item.labelKey))}
                    onHideTip={hideTip}
                  />
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </>
  )
}

function SidebarLink({
  item,
  label,
  count,
  wide,
  onShowTip,
  onHideTip,
}: {
  item: NavItem
  label: string
  count?: number
  wide: boolean
  onShowTip: (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => void
  onHideTip: () => void
}) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onMouseEnter={onShowTip}
      onMouseLeave={onHideTip}
      onFocus={onShowTip}
      onBlur={onHideTip}
      data-tour={item.badge === 'chat' ? 'chat' : undefined}
      className={({ isActive }) =>
        cn(
          'relative flex flex-col items-center gap-1 rounded-control px-1 py-2 text-[11px] font-medium transition-colors',
          wide && 'lg:h-11 lg:flex-row lg:gap-3 lg:px-3 lg:py-0 lg:text-sm',
          isActive
            ? 'bg-sidebar-active text-sidebar-active-foreground shadow-card'
            : 'text-sidebar-foreground hover:bg-sidebar-hover',
        )
      }
    >
      <Icon size={20} aria-hidden className="shrink-0" />
      <span className={cn('max-w-full truncate', wide && 'lg:flex-1')}>{label}</span>
      <NavBadge count={count} label={t('nav.unreadCount', { count })} className={cn('absolute top-1 right-3', wide && 'lg:static')} />
    </NavLink>
  )
}

function BottomNav({ items, badges }: { items: NavItem[]; badges?: PortalShellProps['badges'] }) {
  const { t } = useTranslation()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const menuId = useId()

  const overflow = items.length > BOTTOM_NAV_SLOTS
  const primary = overflow ? items.slice(0, BOTTOM_NAV_SLOTS - 1) : items
  const extra = overflow ? items.slice(BOTTOM_NAV_SLOTS - 1) : []
  const extraActive = extra.some((item) => matchPath({ path: item.to, end: item.end ?? false }, location.pathname))

  const close = () => setMoreOpen(false)

  // Close the "More" sheet on Escape.
  useEffect(() => {
    if (!moreOpen) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMoreOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moreOpen])

  const itemClass = (active: boolean) =>
    cn(
      'flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
      active ? 'text-primary' : 'text-muted hover:text-foreground',
    )

  return (
    <nav
      aria-label={t('nav.mobileNavigation')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-raised md:hidden"
    >
      {moreOpen ? (
        <ul id={menuId} className="absolute right-3 bottom-full mb-2 w-56 rounded-card border border-border bg-surface p-2 shadow-raised">
          {extra.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={close}
                  className={({ isActive }) =>
                    cn(
                      'flex h-11 items-center gap-3 rounded-control px-3 text-sm font-medium',
                      isActive ? 'bg-primary-soft text-primary' : 'text-foreground hover:bg-surface-muted',
                    )
                  }
                >
                  <Icon size={18} aria-hidden />
                  <span className="flex-1">{t(item.labelKey)}</span>
                  <NavBadge count={item.badge ? badges?.[item.badge] : undefined} label={t('nav.unreadCount', { count: item.badge ? badges?.[item.badge] : 0 })} />
                </NavLink>
              </li>
            )
          })}
        </ul>
      ) : null}
      <ul className="flex">
        {primary.map((item) => {
          const Icon = item.icon
          return (
            <li key={item.to} className="min-w-0 flex-1">
              <NavLink to={item.to} end={item.end} onClick={close} className={({ isActive }) => itemClass(isActive)} data-tour={item.badge === 'chat' ? 'chat' : undefined}>
                {({ isActive }) => (
                  <>
                    <span className={cn('relative flex h-7 w-12 items-center justify-center rounded-pill', isActive && 'bg-primary-soft')}>
                      <Icon size={20} aria-hidden />
                      <NavBadge
                        count={item.badge ? badges?.[item.badge] : undefined}
                        label={t('nav.unreadCount', { count: item.badge ? badges?.[item.badge] : 0 })}
                        className="absolute -top-1 right-1"
                      />
                    </span>
                    <span className="max-w-full truncate px-1">{t(item.labelKey)}</span>
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
        {overflow ? (
          <li className="min-w-0 flex-1">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls={menuId}
              onClick={() => setMoreOpen((open) => !open)}
              className={itemClass(moreOpen || extraActive)}
            >
              <span className={cn('flex h-7 w-12 items-center justify-center rounded-pill', (moreOpen || extraActive) && 'bg-primary-soft')}>
                <Ellipsis size={20} aria-hidden />
              </span>
              <span className="max-w-full truncate px-1">{t('nav.more')}</span>
            </button>
          </li>
        ) : null}
      </ul>
    </nav>
  )
}
