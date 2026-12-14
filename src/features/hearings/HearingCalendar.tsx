import { CalendarClock, CalendarX2, ListTodo } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Card, CardBody } from '@/components/ui'
import { PriorityBadge } from '@/features/practice/components'
import { relativeDay } from '@/features/practice/format'
import type { Task } from '@/features/tasks/types'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { HearingStatusBadge, OverdueBadge } from './components'
import { dayOfMonth, formatLongDate, formatTime, formatWeekday, hearingPlace, isHearingOverdue, monthGrid, sameMonth, weekDays, type CalendarView } from './format'
import type { Hearing } from './types'

export interface DayItems {
  hearings: Hearing[]
  tasks: Task[]
}

/** Hearings and task deadlines grouped by date. */
function groupByDay(hearings: Hearing[], tasks: Task[]): Map<string, DayItems> {
  const days = new Map<string, DayItems>()
  const day = (date: string) => {
    let entry = days.get(date)
    if (!entry) {
      entry = { hearings: [], tasks: [] }
      days.set(date, entry)
    }
    return entry
  }
  for (const hearing of hearings) day(hearing.hearing_date).hearings.push(hearing)
  for (const task of tasks) if (task.due_date) day(task.due_date).tasks.push(task)
  for (const entry of days.values()) {
    // Hearings without a time go last; tasks by time, then title.
    entry.hearings.sort((a, b) => (a.hearing_time ?? '99:99').localeCompare(b.hearing_time ?? '99:99'))
    entry.tasks.sort((a, b) => (a.due_time ?? '99:99').localeCompare(b.due_time ?? '99:99') || a.title.localeCompare(b.title))
  }
  return days
}

const EMPTY: DayItems = { hearings: [], tasks: [] }

/** One hearing in an agenda: time, case, court · courtroom · purpose, status. */
function HearingEntry({ hearing, today, compact }: { hearing: Hearing; today: string; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const overdue = isHearingOverdue(hearing, today)
  const place = hearingPlace(hearing)
  return (
    <Link
      to={paths.advocate.hearing(hearing.uuid)}
      data-testid="calendar-hearing"
      className={cn(
        'flex min-h-11 flex-col gap-1 rounded-control border-l-4 bg-surface p-2.5 text-left transition-colors hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
        overdue ? 'border-danger' : hearing.status === 'scheduled' ? 'border-primary' : 'border-border-strong',
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <CalendarClock size={14} aria-hidden className="shrink-0" />
        {formatTime(hearing.hearing_time, i18n.resolvedLanguage) || t('hearings.calendar.noTime')}
      </span>
      <span className={cn('text-sm font-medium text-foreground', compact ? 'line-clamp-2' : 'truncate')}>{hearing.case?.title ?? t('hearings.title')}</span>
      {place && !compact ? <span className="truncate text-xs text-muted">{place}</span> : null}
      <span className="flex flex-wrap gap-1.5">
        <HearingStatusBadge status={hearing.status} />
        {overdue ? <OverdueBadge /> : null}
      </span>
    </Link>
  )
}

/** One task deadline in an agenda. */
function TaskEntry({ task, compact }: { task: Task; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const done = task.status === 'completed'
  return (
    <Link
      to={paths.advocate.editTask(task.uuid)}
      data-testid="calendar-task"
      className="flex min-h-11 flex-col gap-1 rounded-control border-l-4 border-warning bg-surface p-2.5 text-left transition-colors hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <ListTodo size={14} aria-hidden className="shrink-0" />
        {t('hearings.calendar.taskDue')}
        {task.due_time ? ` · ${formatTime(task.due_time, i18n.resolvedLanguage)}` : ''}
      </span>
      <span className={cn('text-sm font-medium', compact ? 'line-clamp-2' : 'truncate', done ? 'text-muted line-through' : 'text-foreground')}>{task.title}</span>
      {!compact && task.case ? <span className="truncate text-xs text-muted">{task.case.title}</span> : null}
      <span className="flex flex-wrap gap-1.5">
        <PriorityBadge priority={task.priority} />
        {done ? <Badge tone="success">{t('tasks.status.completed')}</Badge> : task.overdue ? <Badge tone="danger">{t('tasks.overdue')}</Badge> : null}
      </span>
    </Link>
  )
}

function Entries({ items, today, compact }: { items: DayItems; today: string; compact?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.hearings.map((hearing) => (
        <li key={hearing.uuid}>
          <HearingEntry hearing={hearing} today={today} compact={compact} />
        </li>
      ))}
      {items.tasks.map((task) => (
        <li key={task.uuid}>
          <TaskEntry task={task} compact={compact} />
        </li>
      ))}
    </ul>
  )
}

/** Agenda for one day (day view, and below the month grid). */
export function DayAgenda({ date, items, today }: { date: string; items: DayItems; today: string }) {
  const { t, i18n } = useTranslation()
  const empty = items.hearings.length === 0 && items.tasks.length === 0
  return (
    <Card role="region" aria-label={t('hearings.calendar.agendaFor', { date: formatLongDate(date, i18n.resolvedLanguage) })} data-testid="day-agenda">
      <CardBody className="flex flex-col gap-3">
        <h3 className="text-base font-semibold text-foreground">
          {formatLongDate(date, i18n.resolvedLanguage)} <span className="text-sm font-normal text-muted">· {relativeDay(date, t)}</span>
        </h3>
        {empty ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <CalendarX2 size={16} aria-hidden />
            {t('hearings.calendar.nothing')}
          </p>
        ) : (
          <Entries items={items} today={today} />
        )}
      </CardBody>
    </Card>
  )
}

/** Week: stacked days on phones and tablets, seven columns from 1024px. */
export function WeekView({ date, days, today }: { date: string; days: Map<string, DayItems>; today: string }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <ol className="grid grid-cols-1 gap-3 lg:grid-cols-7 lg:gap-2" aria-label={t('hearings.calendar.week')}>
      {weekDays(date).map((day) => {
        const items = days.get(day) ?? EMPTY
        const empty = items.hearings.length === 0 && items.tasks.length === 0
        const isToday = day === today
        return (
          <li
            key={day}
            aria-label={formatLongDate(day, lang)}
            className={cn('flex min-w-0 flex-col gap-2 rounded-card border bg-surface p-3 shadow-card', isToday ? 'border-primary' : 'border-border')}
            data-testid="week-day"
          >
            <p className="flex items-baseline gap-2 lg:flex-col lg:gap-0">
              <span className={cn('text-xs font-medium uppercase', isToday ? 'text-primary' : 'text-muted')}>{formatWeekday(day, lang)}</span>
              <span className={cn('text-lg font-semibold', isToday ? 'text-primary' : 'text-foreground')}>{dayOfMonth(day)}</span>
              {isToday ? <span className="text-xs font-medium text-primary lg:hidden">{t('practice.relative.today')}</span> : null}
            </p>
            {empty ? <p className="text-xs text-muted">{t('hearings.calendar.nothingShort')}</p> : <Entries items={items} today={today} compact />}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Month: a grid of days. Phones see dots per day and the selected day's
 * agenda below; from 768px each day lists up to two entries.
 */
export function MonthView({
  date,
  days,
  today,
  onSelect,
}: {
  date: string
  days: Map<string, DayItems>
  today: string
  onSelect: (date: string) => void
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const grid = monthGrid(date)
  return (
    <div className="flex flex-col gap-4">
      <Card className="overflow-hidden">
        <div aria-hidden className="grid grid-cols-7 border-b border-border bg-surface-muted text-center text-xs font-semibold text-muted-strong">
          {grid.slice(0, 7).map((day) => (
            <span key={day} className="py-2">
              {formatWeekday(day, lang)}
            </span>
          ))}
        </div>
        <ol className="grid grid-cols-7" aria-label={t('hearings.calendar.month')}>
          {grid.map((day) => {
            const items = days.get(day) ?? EMPTY
            const count = items.hearings.length + items.tasks.length
            const selected = day === date
            const isToday = day === today
            const outside = !sameMonth(day, date)
            const overdue = items.hearings.some((h) => isHearingOverdue(h, today))
            const label = [
              formatLongDate(day, lang),
              items.hearings.length ? t('hearings.calendar.hearingsCount', { count: items.hearings.length }) : null,
              items.tasks.length ? t('hearings.calendar.tasksCount', { count: items.tasks.length }) : null,
            ]
              .filter(Boolean)
              .join(', ')
            const preview = [...items.hearings.map((h) => h.case?.title ?? ''), ...items.tasks.map((task) => task.title)]
            return (
              <li key={day} className="min-w-0 border-r border-b border-border [&:nth-child(7n)]:border-r-0">
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={selected}
                  onClick={() => onSelect(day)}
                  data-testid="month-day"
                  className={cn(
                    'flex h-14 w-full flex-col items-center gap-1 p-1 text-left transition-colors md:h-28 md:items-stretch md:p-1.5',
                    'hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none',
                    selected && 'bg-primary-soft',
                    outside && 'bg-background',
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex size-7 items-center justify-center rounded-full text-sm',
                      isToday ? 'bg-primary font-semibold text-primary-foreground' : outside ? 'text-muted' : 'text-foreground',
                      selected && !isToday && 'font-semibold text-primary',
                    )}
                  >
                    {dayOfMonth(day)}
                  </span>
                  {count > 0 ? (
                    <>
                      <span aria-hidden className="flex gap-0.5 md:hidden">
                        {items.hearings.length ? <span className={cn('size-1.5 rounded-full', overdue ? 'bg-danger' : 'bg-primary')} /> : null}
                        {items.tasks.length ? <span className="size-1.5 rounded-full bg-warning" /> : null}
                      </span>
                      <span aria-hidden className="hidden min-w-0 flex-col gap-0.5 md:flex">
                        {preview.slice(0, 2).map((text, index) => (
                          <span
                            key={index}
                            className={cn(
                              'truncate rounded-sm px-1 text-xs',
                              index < items.hearings.length ? (overdue ? 'bg-danger-soft text-danger-strong' : 'bg-primary-soft text-primary') : 'bg-warning-soft text-warning-strong',
                            )}
                          >
                            {text}
                          </span>
                        ))}
                        {count > 2 ? <span className="px-1 text-xs text-muted">{t('hearings.calendar.more', { count: count - 2 })}</span> : null}
                      </span>
                    </>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ol>
      </Card>
      <DayAgenda date={date} items={days.get(date) ?? EMPTY} today={today} />
    </div>
  )
}

/** The view's body for the loaded hearings and tasks. */
export function CalendarBody({
  view,
  date,
  hearings,
  tasks,
  today,
  onSelect,
}: {
  view: CalendarView
  date: string
  hearings: Hearing[]
  tasks: Task[]
  today: string
  onSelect: (date: string) => void
}) {
  const days = groupByDay(hearings, tasks)
  if (view === 'day') return <DayAgenda date={date} items={days.get(date) ?? EMPTY} today={today} />
  if (view === 'week') return <WeekView date={date} days={days} today={today} />
  return <MonthView date={date} days={days} today={today} onSelect={onSelect} />
}
