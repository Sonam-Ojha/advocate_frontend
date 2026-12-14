import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '@/routes/paths'
import { PositionBadge, SourceBadge } from './components'
import { describeItem, roomLabel } from './format'
import type { CourtTrackerWidgetData } from './types'

/** Dashboard "Live court tracker": the practice's matters listed today against the live court room board. */
export function CourtTrackerWidget({ data }: { data: CourtTrackerWidgetData }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-muted">{t('courts.widget.listedToday')}</dt>
          <dd className="text-2xl font-bold text-foreground">{data.listed_today}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('courts.widget.roomsReporting')}</dt>
          <dd className="text-2xl font-bold text-foreground">{data.rooms_reporting_today}</dd>
        </div>
      </dl>
      {data.items.length === 0 ? (
        <p className="text-sm text-muted">{t('courts.widget.empty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.items.map((item) => (
            <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <Link to={paths.advocate.courtRoom(item.courtroom.uuid)} className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <span className="block text-sm font-medium break-words text-foreground">
                  {t('courts.board.item', { number: item.item_number })} · {item.case.title}
                </span>
                <span className="block text-xs break-words text-muted">
                  {roomLabel(item.courtroom)}
                  {item.current && describeItem(item.current, t) ? ` · ${t('courts.widget.roomAt', { item: describeItem(item.current, t) })}` : ''}
                </span>
              </Link>
              <span className="flex flex-wrap items-center gap-2">
                {item.current ? <SourceBadge source={item.current.source} providerLabel={item.current.provider_label} /> : null}
                <PositionBadge state={item.state ?? 'unknown'} ahead={item.ahead ?? null} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">{t('courts.widget.source')}</p>
    </div>
  )
}
