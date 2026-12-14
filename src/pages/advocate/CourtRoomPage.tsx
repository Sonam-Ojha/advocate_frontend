import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui'
import { MyItems, RoomNow, RoomStatusBadge, SourceBadge, SourceLegend } from '@/features/courts/components'
import { courtLabel, describeItem, formatAgo, formatClock } from '@/features/courts/format'
import { useCourtStatus, useRoom } from '@/features/courts/queries'
import { ReportForm } from '@/features/courts/ReportForm'
import { QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { paths } from '@/routes/paths'

/** Advocate: one court room today — what it is doing now, my matters there, the report form and today's earlier reports. */
export function CourtRoomPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const query = useRoom(uuid)
  const status = useCourtStatus()
  const data = query.data

  if (!data) return <QueryState skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  const { room, history } = data
  const lastItem = room.current?.status === 'in_progress' ? room.current.item_number : null

  return (
    <div className="flex flex-col gap-6" data-testid="court-room">
      <PageHeader
        breadcrumbs={[
          { label: t('nav.dashboard'), to: paths.advocate.root },
          { label: t('courts.title'), to: paths.advocate.courts() },
        ]}
        title={room.name}
        description={[courtLabel(room.court), room.judge_name].filter(Boolean).join(' · ')}
      />

      <Card data-testid="room-now">
        <CardHeader
          title={t('courts.room.nowTitle')}
          description={`${t('courts.board.date', { date: formatDate(data.date, lang) })} · ${t('courts.board.autoRefresh')}`}
        />
        <CardBody className="flex flex-col gap-4">
          <RoomNow update={room.current} />
          <MyItems items={room.my_items} />
        </CardBody>
      </Card>

      {status.data ? <ReportForm roomUuid={room.uuid} state={status.data.reporting.state} lastItem={lastItem} /> : null}

      <Card>
        <CardHeader title={t('courts.room.historyTitle')} description={t('courts.room.historyDescription')} />
        <CardBody>
          {history.length === 0 ? (
            <EmptyState icon={History} tone="neutral" title={t('courts.board.noUpdate')} as="h3" className="py-8" />
          ) : (
            <ol className="divide-y divide-border" aria-label={t('courts.room.historyTitle')}>
              {history.map((update) => (
                <li key={update.uuid} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                      <span>{formatClock(update.reported_at, lang)}</span>
                      <span className="break-words">{describeItem(update, t) || t(`courts.roomStatus.${update.status}`)}</span>
                      {describeItem(update, t) ? null : <RoomStatusBadge status={update.status} />}
                    </p>
                    <p className="mt-0.5 text-xs break-words text-muted">
                      {[update.note, update.reported_by ? t('courts.board.reportedBy', { name: update.reported_by.name }) : null, formatAgo(update.reported_at, t)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <SourceBadge source={update.source} providerLabel={update.provider_label} />
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>

      <SourceLegend />
    </div>
  )
}
