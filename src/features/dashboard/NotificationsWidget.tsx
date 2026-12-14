import { Bell, BellOff, CheckCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Button } from '@/components/ui'
import { cn } from '@/lib/cn'
import { DashboardWidget } from './DashboardWidget'
import { formatDateTime } from './format'
import { useMarkAllNotificationsRead } from './queries'
import type { NotificationsData, Widget } from './types'

/** Latest account notifications (real data) with "Mark all as read". */
export function NotificationsWidget({ widget, className }: { widget: Widget<NotificationsData>; className?: string }) {
  const { t, i18n } = useTranslation()
  const markAll = useMarkAllNotificationsRead()
  const data = widget.status === 'ready' ? widget.data : { unread_count: 0, items: [] }
  const unread = data.unread_count

  return (
    <DashboardWidget
      icon={Bell}
      title={t('dashboard.notifications.title')}
      description={unread > 0 ? t('dashboard.notifications.unread', { count: unread }) : t('dashboard.notifications.description')}
      action={
        unread > 0 ? (
          <Button variant="ghost" size="sm" icon={CheckCheck} loading={markAll.isPending} onClick={() => markAll.mutate()}>
            {t('dashboard.notifications.markAllRead')}
          </Button>
        ) : null
      }
      className={className}
      testId="widget-notifications"
    >
      {markAll.isError ? (
        <Alert tone="danger" role="alert" className="mb-3">
          {t('errors.genericBody')}
        </Alert>
      ) : null}
      {data.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 py-4 text-center">
          <BellOff size={20} className="text-muted" aria-hidden />
          <p className="text-sm font-medium text-foreground">{t('dashboard.notifications.empty')}</p>
          <p className="text-sm text-muted">{t('dashboard.notifications.emptyBody')}</p>
        </div>
      ) : (
        <ul className="-my-3 divide-y divide-border">
          {data.items.map((item) => (
            <li key={item.id} className="flex gap-3 py-3">
              <span
                className={cn('mt-1.5 size-2 shrink-0 rounded-pill', item.read ? 'bg-transparent' : 'bg-primary')}
                aria-hidden
              />
              <div className="min-w-0">
                <p className={cn('text-sm text-foreground', !item.read && 'font-semibold')}>
                  {!item.read ? <span className="sr-only">{t('dashboard.notifications.unreadLabel')}: </span> : null}
                  {item.title}
                </p>
                {item.body ? <p className="mt-0.5 text-sm text-muted">{item.body}</p> : null}
                {item.created_at ? (
                  <time className="mt-1 block text-xs text-muted" dateTime={item.created_at}>
                    {formatDateTime(item.created_at, i18n.resolvedLanguage)}
                  </time>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  )
}
