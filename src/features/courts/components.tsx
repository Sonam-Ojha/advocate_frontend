import { Clock, FlaskConical, Gavel, PenLine, ShieldCheck, TriangleAlert, Users, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { courtLabel, describeItem, describePosition, formatAgo, formatClock, positionTone, sourceTone, statusTone } from './format'
import type { BoardItem, BoardPosition, BoardRoom, CourtDataSource, CourtroomStatus, CourtroomUpdate } from './types'

const SOURCE_ICONS: Record<CourtDataSource, LucideIcon> = {
  official: ShieldCheck,
  sandbox: FlaskConical,
  manual: PenLine,
  community: Users,
}

/** Where a record came from. Always shown, so official court data is never mixed up with what people typed. */
export function SourceBadge({ source, providerLabel, className }: { source: CourtDataSource; providerLabel?: string | null; className?: string }) {
  const { t } = useTranslation()
  return (
    <Badge tone={sourceTone[source]} icon={SOURCE_ICONS[source]} className={className} data-testid={`source-${source}`}>
      {t(`courts.source.${source}`)}
      {source === 'official' && providerLabel ? ` · ${providerLabel}` : ''}
    </Badge>
  )
}

/** What each source label means: shown on the board and on a case's court record. */
export function SourceLegend({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <Alert tone="info" title={t('courts.legend.title')} className={className}>
      <ul className="flex flex-col gap-1.5" data-testid="source-legend">
        {(['community', 'manual', 'official'] as const).map((source) => (
          <li key={source} className="flex flex-wrap items-center gap-2">
            <SourceBadge source={source} />
            <span>{t(`courts.legend.${source}`)}</span>
          </li>
        ))}
      </ul>
    </Alert>
  )
}

export function RoomStatusBadge({ status }: { status: CourtroomStatus }) {
  const { t } = useTranslation()
  return <Badge tone={statusTone[status]}>{t(`courts.roomStatus.${status}`)}</Badge>
}

export function PositionBadge({ state, ahead }: { state: BoardPosition; ahead: number | null }) {
  const { t } = useTranslation()
  return <Badge tone={positionTone[state]}>{describePosition(state, ahead, t)}</Badge>
}

/** "Updated 10:42 am · 5 min ago", who reported it and the source badge; flags a report that may be out of date. */
export function UpdateMeta({ update }: { update: CourtroomUpdate }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <Clock size={12} aria-hidden />
          {t('courts.board.updatedAt', { time: formatClock(update.reported_at, i18n.resolvedLanguage), ago: formatAgo(update.reported_at, t) })}
        </span>
        <SourceBadge source={update.source} providerLabel={update.provider_label} />
        {update.reported_by ? <span>{t('courts.board.reportedBy', { name: update.reported_by.name })}</span> : null}
      </p>
      {update.stale ? (
        <p className="inline-flex items-center gap-1 text-xs font-medium text-warning-strong">
          <TriangleAlert size={12} aria-hidden />
          {t('courts.board.stale')}
        </p>
      ) : null}
    </div>
  )
}

/** The room's current state in large type: "Item 12", "On a break", "No update today". */
export function RoomNow({ update }: { update: CourtroomUpdate | null }) {
  const { t } = useTranslation()
  if (!update) return <p className="text-sm text-muted">{t('courts.board.noUpdate')}</p>
  const item = describeItem(update, t)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xl leading-7 font-bold text-foreground">{item || t(`courts.roomStatus.${update.status}`)}</span>
        {item ? <RoomStatusBadge status={update.status} /> : null}
      </div>
      {update.note ? <p className="text-sm break-words text-foreground">{update.note}</p> : null}
      <UpdateMeta update={update} />
    </div>
  )
}

/** The reader's own matters in a room today, each with how far the room is from it. */
export function MyItems({ items, className }: { items: BoardItem[]; className?: string }) {
  const { t } = useTranslation()
  if (items.length === 0) return null
  return (
    <div className={cn('rounded-control bg-primary-soft p-3', className)}>
      <p className="text-xs font-semibold text-primary">{t('courts.board.myMatters')}</p>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <Link to={paths.advocate.caseCourt(item.case.uuid)} className="min-w-0 basis-full font-medium text-foreground hover:underline sm:flex-1 sm:basis-0">
              <span className="break-words">
                {t('courts.board.item', { number: item.item_number })} · {item.case.title}
              </span>
            </Link>
            <PositionBadge state={item.state} ahead={item.ahead} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One court room on the board; the whole card opens the room. */
export function RoomCard({ room }: { room: BoardRoom }) {
  const { t } = useTranslation()
  return (
    <Card className="flex flex-col gap-3 p-5" data-testid="room-card">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
          <Gavel size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold break-words text-foreground">
            <Link to={paths.advocate.courtRoom(room.uuid)} className="hover:underline">
              {room.name}
            </Link>
          </h3>
          <p className="text-sm break-words text-muted">{[courtLabel(room.court), room.judge_name].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <RoomNow update={room.current} />
      <MyItems items={room.my_items} />
      <Link to={paths.advocate.courtRoom(room.uuid)} className="text-sm font-medium text-primary hover:underline">
        {t('courts.board.openRoom')}
      </Link>
    </Card>
  )
}
