import { Megaphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, EmptyState, PageHeader, QueryStates } from '@/components/ui'
import { AnnouncementCard } from '@/features/content/AnnouncementsBanner'
import { useMarkSeen, useMyAnnouncements } from '@/features/content/queries'
import type { ContentPortal } from '@/features/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/** Every live announcement meant for me (Phase 16), most important first, with acknowledge / dismiss. */
function AnnouncementsPage({ portal }: { portal: ContentPortal }) {
  const { t, i18n } = useTranslation()
  const query = useMyAnnouncements()
  const items = query.data?.items ?? []
  useMarkSeen(items)

  return (
    <div className="flex flex-col gap-6" data-testid="announcements-page">
      <PageHeader breadcrumbs={[{ label: t('help.title'), to: paths[portal].help }]} title={t('announcementsUser.title')} description={t('announcementsUser.description')} />
      {!query.data ? (
        <QueryStates isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon={Megaphone} title={t('announcementsUser.emptyTitle')} description={t('announcementsUser.empty')} />
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.uuid} className="flex flex-col gap-1">
              <AnnouncementCard item={item} />
              {item.published_at ? (
                <p className="px-1 text-xs text-muted">{t('announcementsUser.publishedOn', { date: formatDateTime(item.published_at, i18n.resolvedLanguage) })}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export const AdvocateAnnouncementsPage = () => <AnnouncementsPage portal="advocate" />
