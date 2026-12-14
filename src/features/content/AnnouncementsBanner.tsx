import { Check, ExternalLink, Megaphone, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, Button, Dialog, useToast } from '@/components/ui'
import { contentError } from '@/features/admin/content/format'
import { paths } from '@/routes/paths'
import { useAnnouncementReceipt, useMarkSeen, useMyAnnouncements } from './queries'
import type { ContentPortal, UserAnnouncement } from './types'

/** How many announcements the banner shows at once (the rest are on the announcements page). */
const SHOWN = 2

const toneFor = (item: UserAnnouncement) => (item.priority === 'critical' ? 'danger' : item.priority === 'high' ? 'warning' : 'info')

/**
 * Phase 16: live announcements for the signed-in advocate or client, above the page content (the most important first,
 * as the server sorts them). Shown ones are marked seen; they can be acknowledged and, when allowed, dismissed. Nothing is
 * shown while loading, on an error or when there is nothing live.
 */
export function AnnouncementsBanner({ portal, hidden = false }: { portal: ContentPortal; hidden?: boolean }) {
  const { t } = useTranslation()
  const query = useMyAnnouncements(!hidden)
  const items = query.data?.items ?? []
  // Phase 18: a pop-up is shown once (marked seen when closed); banners come before cards. Both stay on the announcements page.
  const inline = items.filter((item) => item.placement !== 'popup')
  const ordered = [...inline.filter((item) => item.placement === 'banner'), ...inline.filter((item) => item.placement !== 'banner')]
  const shown = ordered.slice(0, SHOWN)
  const popup = hidden ? undefined : items.find((item) => item.placement === 'popup' && !item.seen_at)

  useMarkSeen(hidden ? [] : shown)

  if (hidden) return null
  return (
    <>
      {shown.length > 0 ? (
        <section aria-label={t('announcementsUser.bannerLabel')} className="flex flex-col gap-3" data-testid="announcements-banner">
          {shown.map((item) => (
            <AnnouncementCard key={item.uuid} item={item} compact />
          ))}
          {inline.length > SHOWN ? (
            <Link to={paths[portal].announcements} className="self-start text-sm font-medium text-primary hover:underline">
              {t('announcementsUser.seeAll', { count: items.length })}
            </Link>
          ) : null}
        </section>
      ) : null}
      {popup ? <AnnouncementPopup key={popup.uuid} item={popup} /> : null}
    </>
  )
}

/** Phase 18: a pop-up announcement, shown once; closing it marks it seen (acknowledgement, when required, stays on the card). */
function AnnouncementPopup({ item }: { item: UserAnnouncement }) {
  const { t } = useTranslation()
  const receipt = useAnnouncementReceipt()
  const [open, setOpen] = useState(true)
  const close = () => {
    setOpen(false)
    receipt.mutate({ uuid: item.uuid, action: 'seen' })
  }
  return (
    <Dialog open={open} title={item.title} closeLabel={t('ui.close')} onClose={close} size="md">
      <div className="flex flex-col gap-4" lang={item.content_locale} data-testid="announcement-popup">
        <p className="text-sm whitespace-pre-line text-foreground">{item.body}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {item.link ? <AnnouncementLink link={item.link} /> : null}
          <Button variant={item.link ? 'secondary' : 'primary'} onClick={close}>
            {t('ui.close')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

/** An announcement's https link (set by the Super Admin; opened in a new tab without access to this page). */
function AnnouncementLink({ link }: { link: { url: string; label: string } }) {
  if (!/^https:\/\//i.test(link.url)) return null
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 self-start text-sm font-medium text-primary hover:underline"
      data-testid="announcement-link"
    >
      {link.label}
      <ExternalLink size={14} aria-hidden />
    </a>
  )
}

/** One announcement with its acknowledge / dismiss actions (the server decides what is allowed). */
export function AnnouncementCard({ item, compact = false }: { item: UserAnnouncement; compact?: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const receipt = useAnnouncementReceipt()
  const needsAck = item.requires_acknowledgement && !item.acknowledged_at
  const canDismiss = item.dismissible && !needsAck

  const act = (action: 'acknowledge' | 'dismiss') =>
    receipt.mutate(
      { uuid: item.uuid, action },
      {
        onSuccess: (message) => toast.show({ title: message ?? t('announcementsUser.done'), tone: 'success' }),
        onError: (error) => toast.show({ title: contentError(error, t) ?? '', tone: 'danger' }),
      },
    )

  return (
    <Alert tone={toneFor(item)} title={item.title}>
      <div className="flex flex-col gap-2 text-foreground" data-testid="announcement" lang={item.content_locale}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge icon={Megaphone} tone="neutral">
            {item.type_label}
          </Badge>
          {item.requires_acknowledgement && item.acknowledged_at ? <Badge tone="success">{t('announcementsUser.acknowledged')}</Badge> : null}
        </div>
        <p className={compact ? 'line-clamp-4 text-sm whitespace-pre-line' : 'text-sm whitespace-pre-line'}>{item.body}</p>
        {item.link ? <AnnouncementLink link={item.link} /> : null}
        {needsAck || canDismiss ? (
          <div className="flex flex-wrap gap-2">
            {needsAck ? (
              <Button size="sm" icon={Check} loading={receipt.isPending && receipt.variables?.action === 'acknowledge'} onClick={() => act('acknowledge')}>
                {t('announcementsUser.acknowledge')}
              </Button>
            ) : null}
            {canDismiss ? (
              <Button size="sm" variant="ghost" icon={X} loading={receipt.isPending && receipt.variables?.action === 'dismiss'} onClick={() => act('dismiss')}>
                {t('announcementsUser.dismiss')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Alert>
  )
}
