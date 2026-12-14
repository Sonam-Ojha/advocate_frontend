import { Bell, CheckCheck } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button, SkeletonRows } from '@/components/ui'
import { formatListTime } from '@/features/chat/format'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { notificationHref } from './links'
import { useInAppNotifications, useMarkAllInAppRead, useMarkNotificationRead } from './queries'

/**
 * Header bell (Phase 14, all portals): unread count and a panel with the most
 * recent in-app notifications (already translated by the API). Opening it
 * refreshes the list; a click marks one as read.
 */
export function NotificationBell({ portal }: { portal: 'advocate' | 'admin' }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const query = useInAppNotifications()
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllInAppRead()
  const root = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const unread = query.data?.unread_count ?? 0
  const items = query.data?.items ?? []
  const { refetch } = query

  useEffect(() => {
    if (!open) return
    void refetch()
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, refetch])

  const label = unread > 0 ? t('bell.labelUnread', { count: unread }) : t('bell.label')
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex size-11 items-center justify-center rounded-control text-muted transition-colors hover:bg-primary-soft hover:text-primary"
        data-testid="notification-bell"
      >
        <Bell size={20} aria-hidden />
        {unread > 0 ? (
          <span aria-hidden className="absolute top-1.5 right-1.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-pill bg-danger px-1 text-[10px] leading-none font-semibold text-primary-foreground" data-testid="bell-count">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label={t('bell.title')}
          className="fixed inset-x-3 top-16 z-40 flex max-h-[70dvh] flex-col rounded-card border border-border bg-surface shadow-raised sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">{t('bell.title')}</h2>
            {unread > 0 ? (
              <Button size="sm" variant="ghost" icon={CheckCheck} loading={markAll.isPending} onClick={() => markAll.mutate()}>
                {t('bell.markAll')}
              </Button>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {query.isPending ? (
              <SkeletonRows rows={3} label={t('bell.loading')} avatar={false} />
            ) : query.isError ? (
              <p className="p-4 text-sm text-danger-strong" role="alert">
                {t('bell.error')}
              </p>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted">{t('bell.empty')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!item.read) markRead.mutate(item.id)
                        const href = notificationHref(item.link, portal)
                        if (href) {
                          setOpen(false)
                          void navigate(href)
                        }
                      }}
                      className={cn('flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-muted', !item.read && 'bg-primary-soft/40')}
                      data-testid="bell-item"
                    >
                      <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-pill', item.read ? 'bg-transparent' : 'bg-primary')} />
                      <span className="min-w-0 flex-1">
                        {!item.read ? <span className="sr-only">{t('bell.unread')}: </span> : null}
                        <span className={cn('block text-sm text-foreground', !item.read && 'font-semibold')}>{item.title}</span>
                        <span className="mt-0.5 block text-sm break-words text-muted">{item.body}</span>
                        <span className="mt-1 block text-xs text-muted">{formatListTime(item.created_at, t, i18n.resolvedLanguage)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Phase 15: the notification centre lists everything with a read / unread filter. */}
          <div className="border-t border-border px-4 py-2.5 text-center">
            <Link to={paths[portal].notifications} onClick={() => setOpen(false)} className="text-sm font-medium text-primary hover:underline">
              {t('notificationCentre.viewAll')}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  )
}
