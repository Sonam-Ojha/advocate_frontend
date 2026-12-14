import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FileTile } from '@/features/documents/components'
import { formatDateTime as formatDocumentDate } from '@/features/documents/format'
import { CaseStatusBadge, PortalBadge, PriorityBadge } from '@/features/practice/components'
import { formatDate, formatTime, relativeDay } from '@/features/practice/format'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import type {
  CasesWidgetData,
  ClientsWidgetData,
  DocumentsWidgetData,
  HearingsWidgetData,
  TasksWidgetData,
} from './types'

/** Real counts from the API (Phase 05); a zero is a real zero. */
function Figures({ items, compact = false }: { items: { label: string; value: number; tone?: string }[]; compact?: boolean }) {
  return (
    <dl className={cn('grid gap-3', items.length === 4 ? (compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4') : 'grid-cols-3')}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0 rounded-control bg-surface-muted p-3">
          <dt className="text-xs break-words text-muted-strong">{item.label}</dt>
          <dd className={cn('mt-1 text-2xl font-bold text-foreground', item.tone)}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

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

export function AdvocateCases({ data }: { data: CasesWidgetData }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      <Figures
        items={[
          { label: t('dashboard.figures.total'), value: data.total },
          { label: t('practice.status.active'), value: data.active },
          { label: t('practice.status.pending'), value: data.pending },
          { label: t('practice.status.closed'), value: data.closed },
        ]}
      />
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
  )
}

export function AdvocateHearings({ data }: { data: HearingsWidgetData }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-4">
      <Figures
        items={[
          { label: t('practice.relative.today'), value: data.today },
          { label: t('dashboard.figures.thisWeek'), value: data.this_week },
          { label: t('dashboard.figures.overdue'), value: data.overdue, tone: data.overdue > 0 ? 'text-danger-strong' : undefined },
        ]}
      />
      {data.items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.hearings.empty')}</EmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {data.items.map((item) => (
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
      <p className="text-xs text-muted">{t('dashboard.widgets.hearings.source')}</p>
    </div>
  )
}

export function AdvocateTasks({ data }: { data: TasksWidgetData }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-4">
      <Figures
        compact
        items={[
          { label: t('dashboard.widgets.tasks.open'), value: data.open },
          { label: t('dashboard.widgets.tasks.dueToday'), value: data.due_today },
          { label: t('dashboard.figures.overdue'), value: data.overdue, tone: data.overdue > 0 ? 'text-danger-strong' : undefined },
          { label: t('dashboard.widgets.tasks.urgent'), value: data.urgent },
        ]}
      />
      {data.items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.tasks.empty')}</EmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {data.items.map((item) => (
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
      <p className="text-sm text-muted">{t('dashboard.widgets.clients.summary', { count: data.total, portal: data.with_portal })}</p>
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.clients.empty')}</EmptyLine>
      ) : (
        <ul className="divide-y divide-border">
          {data.recent.map((client) => (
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
      <Figures
        items={[
          { label: t('dashboard.figures.total'), value: data.total },
          { label: t('dashboard.widgets.documents.thisWeek'), value: data.this_week },
          { label: t('dashboard.widgets.documents.shared'), value: data.shared },
        ]}
      />
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.documents.empty')}</EmptyLine>
      ) : (
        <RecentDocuments items={data.recent} to={paths.advocate.document} />
      )}
    </div>
  )
}
