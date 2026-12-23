import { AlertTriangle, ArrowRight, Flame } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, DonutChart, LineChart, type ChartTone } from '@/components/ui'
import { FileTile } from '@/features/documents/components'
import { formatDateTime as formatDocumentDate } from '@/features/documents/format'
import { CaseStatusBadge, PortalBadge, PriorityBadge } from '@/features/practice/components'
import { formatDate, formatTime, relativeDay } from '@/features/practice/format'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { ChartLabel, DayBars } from './charts'
import { dayLabels, intlLocale, runningTotal } from './format'
import type {
  CasesWidgetData,
  ClientsWidgetData,
  DaySeries,
  DocumentsWidgetData,
  HearingsWidgetData,
  TasksWidgetData,
} from './types'

function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="rounded-control border border-dashed border-border bg-surface-muted p-4 text-sm text-muted-strong">{children}</p>
}

export function ViewAll({ to }: { to: string }) {
  const { t } = useTranslation()
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
      {t('dashboard.viewAll')}
      <ArrowRight size={14} aria-hidden />
    </Link>
  )
}

/** Whole numbers only on a count axis (the half-way tick of 1 or 5 stays blank). */
function useCountFormat() {
  const { i18n } = useTranslation()
  const number = new Intl.NumberFormat(intlLocale(i18n.resolvedLanguage))
  return (value: number) => (Number.isInteger(value) ? number.format(value) : '')
}

/** Records added over the last 30 days as a running total (a calm rising line; its end is the figure on the right). */
function AddedTrend({ series, name, tone }: { series: DaySeries; name: string; tone: ChartTone }) {
  const { t, i18n } = useTranslation()
  const format = useCountFormat()
  const added = series.reduce((sum, day) => sum + day.value, 0)
  return (
    <div className="flex flex-col gap-2">
      <ChartLabel aside={t('dashboard.charts.added', { count: added })}>{t('dashboard.charts.last30')}</ChartLabel>
      <LineChart
        area
        hideTitle
        height={132}
        maxLabels={4}
        title={name}
        format={format}
        labels={dayLabels(series, i18n.resolvedLanguage)}
        series={[{ name, values: runningTotal(series), tone }]}
      />
    </div>
  )
}

export function AdvocateCases({ data }: { data: CasesWidgetData }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:items-start">
      <DonutChart
        hideTitle
        size={150}
        title={t('dashboard.charts.casesByStatus')}
        centerLabel={t('dashboard.charts.cases')}
        data={[
          { label: t('practice.status.active'), value: data.active, tone: 'success' },
          { label: t('practice.status.pending'), value: data.pending, tone: 'warning' },
          { label: t('practice.status.closed'), value: data.closed, tone: 'muted' },
        ]}
      />
      <div className="flex min-w-0 flex-col gap-2">
        <ChartLabel>{t('dashboard.charts.recentlyUpdated')}</ChartLabel>
        {data.recent.length === 0 ? (
          <EmptyLine>{t('dashboard.widgets.cases.empty')}</EmptyLine>
        ) : (
          <ul className="divide-y divide-border">
            {data.recent.map((item) => (
              <li key={item.uuid}>
                <Link to={paths.advocate.case(item.uuid)} className="flex items-center justify-between gap-3 py-2.5 hover:text-primary">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {[item.case_number, item.clients.join(', '), item.next_hearing_date ? formatDate(item.next_hearing_date, i18n.resolvedLanguage) : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <CaseStatusBadge status={item.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function AdvocateHearings({ data }: { data: HearingsWidgetData }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-4">
      {data.ahead && data.ahead.length > 0 ? (
        <div className="flex flex-col gap-2">
          <ChartLabel aside={t('dashboard.charts.hearingsCount', { count: data.ahead.reduce((sum, day) => sum + day.value, 0) })}>{t('dashboard.charts.next14')}</ChartLabel>
          <DayBars days={data.ahead} title={t('dashboard.charts.next14')} />
        </div>
      ) : null}
      {data.overdue > 0 ? (
        <Badge tone="danger" icon={AlertTriangle} className="self-start">
          {t('dashboard.charts.overdueHearings', { count: data.overdue })}
        </Badge>
      ) : null}
      {data.items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.hearings.empty')}</EmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {data.items.slice(0, 3).map((item) => (
            <li key={item.hearing_uuid ?? item.uuid}>
              <Link
                to={item.hearing_uuid ? paths.advocate.hearing(item.hearing_uuid) : paths.advocate.case(item.uuid)}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {[item.case_number, item.court_name, item.courtroom, item.purpose].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs">
                  <span className="block font-medium text-foreground">{formatDate(item.date, lang)}</span>
                  <span className="block text-muted">{[formatTime(item.time, lang), relativeDay(item.date, t)].filter(Boolean).join(' · ')}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function AdvocateTasks({ data }: { data: TasksWidgetData }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const undated = data.no_due_date ?? 0
  const upcoming = Math.max(0, data.open - data.overdue - data.due_today - undated)
  return (
    <div className="flex flex-col gap-4">
      <DonutChart
        hideTitle
        size={140}
        title={t('dashboard.charts.tasksByDeadline')}
        centerLabel={t('dashboard.charts.openTasks')}
        data={[
          { label: t('dashboard.figures.overdue'), value: data.overdue, tone: 'danger' },
          { label: t('dashboard.widgets.tasks.dueToday'), value: data.due_today, tone: 'warning' },
          { label: t('dashboard.charts.upcoming'), value: upcoming, tone: 'primary' },
          ...(data.no_due_date !== undefined ? [{ label: t('tasks.noDueDate'), value: undated, tone: 'muted' as const }] : []),
        ]}
      />
      {data.urgent > 0 ? (
        <Badge tone="warning" icon={Flame} className="self-start">
          {t('dashboard.charts.highPriority', { count: data.urgent })}
        </Badge>
      ) : null}
      {data.items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.tasks.empty')}</EmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {data.items.slice(0, 3).map((item) => (
            <li key={item.uuid}>
              <Link to={paths.advocate.editTask(item.uuid)} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                  <span className={cn('block truncate text-xs', item.overdue ? 'font-medium text-danger-strong' : 'text-muted')}>
                    {[
                      item.due_date
                        ? t('tasks.dueOn', { date: [formatDate(item.due_date, lang), formatTime(item.due_time, lang)].filter(Boolean).join(' · ') })
                        : t('tasks.noDueDate'),
                      item.case?.title,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <PriorityBadge priority={item.priority} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function AdvocateClients({ data }: { data: ClientsWidgetData }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      {data.trend ? <AddedTrend series={data.trend} name={t('dashboard.charts.clientsSoFar')} tone="accent" /> : null}
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.clients.empty')}</EmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {data.recent.slice(0, 3).map((client) => (
            <li key={client.uuid}>
              <Link to={paths.advocate.client(client.uuid)} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{client.name}</span>
                  <span className="block truncate text-xs text-muted">{client.phone ?? ''}</span>
                </span>
                <PortalBadge status={client.portal_status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** List of recent documents (advocate widget). */
function RecentDocuments({
  items,
  to,
}: {
  items: { uuid: string; title: string; category: string; extension: string | null; case: { title: string }; created_at?: string | null; updated_at?: string | null }[]
  to: (uuid: string) => string
}) {
  const { t, i18n } = useTranslation()
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.uuid}>
          <Link to={to(item.uuid)} className="flex items-center gap-3 py-2.5 hover:text-primary">
            <FileTile extension={item.extension} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
              <span className="block truncate text-xs text-muted">
                {[
                  t(`documents.category.${item.category}`, { defaultValue: item.category }),
                  item.case.title,
                  formatDocumentDate(item.created_at ?? item.updated_at ?? null, i18n.resolvedLanguage),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function AdvocateDocuments({ data }: { data: DocumentsWidgetData }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      {data.trend ? <AddedTrend series={data.trend} name={t('dashboard.charts.documentsSoFar')} tone="success" /> : null}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-strong">
        <span>
          {t('dashboard.figures.total')}: <span className="font-semibold text-foreground tabular-nums">{data.total}</span>
        </span>
        <span>
          {t('dashboard.widgets.documents.thisWeek')}: <span className="font-semibold text-foreground tabular-nums">{data.this_week}</span>
        </span>
        <span>
          {t('dashboard.widgets.documents.shared')}: <span className="font-semibold text-foreground tabular-nums">{data.shared}</span>
        </span>
      </p>
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.documents.empty')}</EmptyLine>
      ) : (
        <RecentDocuments items={data.recent.slice(0, 3)} to={paths.advocate.document} />
      )}
    </div>
  )
}
