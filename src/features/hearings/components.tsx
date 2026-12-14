import { CalendarClock, ChevronRight, MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, type Tone } from '@/components/ui'
import { relativeDay } from '@/features/practice/format'
import { cn } from '@/lib/cn'
import { formatHearingWhen, hearingPlace, isHearingOverdue } from './format'
import type { Hearing, HearingStatus, ReminderStatus } from './types'

const hearingTone: Record<HearingStatus, Tone> = { scheduled: 'primary', held: 'success', adjourned: 'warning', cancelled: 'neutral' }
const reminderTone: Record<ReminderStatus, Tone> = {
  pending: 'neutral',
  queued: 'primary',
  sent: 'success',
  skipped: 'warning',
  cancelled: 'neutral',
  failed: 'danger',
}

export function HearingStatusBadge({ status }: { status: HearingStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={hearingTone[status]} data-testid="hearing-status">
      {t(`hearings.status.${status}`)}
    </Badge>
  )
}

/** Scheduled hearing whose date has passed: the outcome still needs recording. */
export function OverdueBadge() {
  const { t } = useTranslation()
  return <Badge tone="danger">{t('hearings.overdue')}</Badge>
}

export function ReminderStatusBadge({ status }: { status: ReminderStatus }) {
  const { t } = useTranslation()
  return <Badge tone={reminderTone[status] ?? 'neutral'}>{t(`hearings.reminders.status.${status}`, { defaultValue: status })}</Badge>
}

/**
 * One hearing as a link row: date and time, case, court · courtroom · purpose,
 * status. Used by lists (hearings, case history, needs-outcome).
 */
export function HearingRow({
  hearing,
  to,
  showCase = true,
  highlight = false,
  today,
}: {
  hearing: Hearing
  to: string
  showCase?: boolean
  highlight?: boolean
  today?: string
}) {
  const { t, i18n } = useTranslation()
  const overdue = isHearingOverdue(hearing, today)
  const place = hearingPlace(hearing)
  return (
    <Link
      to={to}
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none',
        highlight && 'bg-primary-soft hover:bg-primary-soft',
      )}
    >
      <span className="min-w-0">
        <span className={cn('flex flex-wrap items-center gap-2 text-sm font-medium', overdue ? 'text-danger-strong' : 'text-foreground')}>
          <CalendarClock size={16} aria-hidden className="shrink-0" />
          {formatHearingWhen(hearing, i18n.resolvedLanguage)}
          {hearing.status === 'scheduled' ? <span className="font-normal text-muted">· {relativeDay(hearing.hearing_date, t)}</span> : null}
        </span>
        {showCase && hearing.case ? (
          <span className="mt-1 block truncate text-sm text-foreground">
            {[hearing.case.title, hearing.case.case_number].filter(Boolean).join(' · ')}
          </span>
        ) : null}
        {place ? (
          <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
            <MapPin size={12} aria-hidden className="shrink-0" />
            <span className="truncate">{place}</span>
          </span>
        ) : null}
        {hearing.assignee ? (
          <span className="mt-0.5 block truncate text-xs text-muted">{t('chambers.assign.assignedToName', { name: hearing.assignee.name })}</span>
        ) : null}
        {hearing.outcome || hearing.adjournment_reason ? (
          <span className="mt-1 block truncate text-xs text-muted">{hearing.outcome ?? hearing.adjournment_reason}</span>
        ) : null}
        <span className="mt-2 flex flex-wrap gap-2">
          <HearingStatusBadge status={hearing.status} />
          {overdue ? <OverdueBadge /> : null}
          {highlight ? <Badge tone="primary">{t('hearings.nextBadge')}</Badge> : null}
        </span>
      </span>
      <ChevronRight size={18} className="text-muted" aria-hidden />
    </Link>
  )
}
