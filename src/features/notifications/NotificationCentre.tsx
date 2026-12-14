import { BellOff, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, Card, EmptyState, ErrorState, PageHeader, SegmentedControl, SkeletonRows } from '@/components/ui'
import { formatListTime } from '@/features/chat/format'
import { cn } from '@/lib/cn'
import { notificationHref } from './links'
import { useInAppNotifications, useMarkAllInAppRead, useMarkNotificationRead } from './queries'

type Filter = 'all' | 'unread' | 'read'

/**
 * Notification centre (Phase 15, D8): the in-app notifications of the bell on a full page, with an
 * all / unread / read filter and "Mark all as read". Same API as the bell (`GET /account/notifications`,
 * the most recent 30); a click marks one as read and opens what it points to.
 */
export function NotificationCentre({ portal }: { portal: 'advocate' | 'admin' }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const query = useInAppNotifications()
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllInAppRead()
  const [filter, setFilter] = useState<Filter>('all')
  const items = query.data?.items ?? []
  const unread = query.data?.unread_count ?? 0
  const shown = items.filter((item) => (filter === 'all' ? true : filter === 'unread' ? !item.read : item.read))

  return (
    <div className="flex flex-col gap-6" data-testid="notification-centre">
      <PageHeader
        title={t('notificationCentre.title')}
        description={unread > 0 ? t('notificationCentre.unreadSummary', { count: unread }) : t('notificationCentre.description')}
        actions={
          unread > 0 ? (
            <Button variant="secondary" icon={CheckCheck} loading={markAll.isPending} onClick={() => markAll.mutate()}>
              {t('bell.markAll')}
            </Button>
          ) : null
        }
      />
      <SegmentedControl<Filter>
        label={t('notificationCentre.filter')}
        value={filter}
        onChange={setFilter}
        className="w-full sm:w-96"
        options={[
          { value: 'all', label: t('notificationCentre.filters.all') },
          { value: 'unread', label: t('notificationCentre.filters.unread') },
          { value: 'read', label: t('notificationCentre.filters.read') },
        ]}
      />
      <Card className="overflow-hidden">
        {query.isPending ? (
          <SkeletonRows rows={5} label={t('bell.loading')} avatar={false} />
        ) : query.isError ? (
          <ErrorState description={t('bell.error')} onRetry={() => void query.refetch()} retrying={query.isFetching} className="border-0 shadow-none" />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={BellOff}
            tone="neutral"
            title={filter === 'unread' ? t('notificationCentre.emptyUnread') : t('bell.empty')}
            description={t('notificationCentre.emptyHint')}
          />
        ) : (
          <ul className="divide-y divide-border" aria-label={t('notificationCentre.title')}>
            {shown.map((item) => {
              const href = notificationHref(item.link, portal)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.read) markRead.mutate(item.id)
                      if (href) void navigate(href)
                    }}
                    className={cn('flex w-full gap-3 px-4 py-4 text-left transition-colors hover:bg-surface-muted sm:px-6', !item.read && 'bg-primary-soft/40')}
                    data-testid="centre-item"
                  >
                    <span aria-hidden className={cn('mt-1.5 size-2.5 shrink-0 rounded-pill', item.read ? 'bg-border' : 'bg-primary')} />
                    <span className="min-w-0 flex-1">
                      {!item.read ? <span className="sr-only">{t('bell.unread')}: </span> : null}
                      <span className={cn('block text-sm text-foreground', !item.read && 'font-semibold')}>{item.title}</span>
                      <span className="mt-0.5 block text-sm break-words text-muted">{item.body}</span>
                      <span className="mt-1 block text-xs text-muted">{formatListTime(item.created_at, t, i18n.resolvedLanguage)}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <p className="text-xs text-muted-strong">{t('notificationCentre.limitNote')}</p>
    </div>
  )
}
