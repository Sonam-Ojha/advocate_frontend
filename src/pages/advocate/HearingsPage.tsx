import { AlertTriangle, CalendarClock, CalendarPlus, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardHeader, EmptyState, IconButton, PageHeader, Pagination, SegmentedControl, Select, SearchField, useFilterPanel } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { HearingRow } from '@/features/hearings/components'
import { isIsoDate, periodLabel, rangeFor, shift, type CalendarView } from '@/features/hearings/format'
import { CalendarBody } from '@/features/hearings/HearingCalendar'
import { useHearingList, useHearingRange } from '@/features/hearings/queries'
import { HEARING_SCOPES, type HearingScope } from '@/features/hearings/types'
import { ListToolbar, QueryState } from '@/features/practice/components'
import { todayIso } from '@/features/practice/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useTaskRange } from '@/features/tasks/queries'
import { paths } from '@/routes/paths'

type View = CalendarView | 'list'
const VIEWS: View[] = ['day', 'week', 'month', 'list']

/**
 * Advocate: hearings calendar (day / week / month) with task deadlines, a
 * list mode (upcoming, outcome due, past, all) and the hearings whose
 * outcome still needs recording. View, date and filters live in the URL.
 */
export function HearingsPage() {
  const { t, i18n } = useTranslation()
  const { can } = useCurrentPractice()
  const [params, setParams] = useSearchParams()
  const today = todayIso()
  const requestedView = params.get('view') as View | null
  const view: View = requestedView && VIEWS.includes(requestedView) ? requestedView : 'week'
  const requestedDate = params.get('date')
  const date = isIsoDate(requestedDate) ? requestedDate : today

  const update = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )

  const calendar = view !== 'list'
  // The list's search and scope sit behind a Filters button (as on the Super Admin pages); the calendar has none.
  const filterPanel = useFilterPanel('hearings-filters')
  const range = rangeFor(calendar ? view : 'day', date)
  const hearings = useHearingRange(range.from, range.to, calendar)
  const tasks = useTaskRange(range.from, range.to, calendar)
  const overdue = useHearingList({ scope: 'overdue', per_page: 5 })

  return (
    <div className="flex flex-col gap-6" data-testid="hearings-page">
      <PageHeader
        title={t('hearings.title')}
        actions={
          <>
            {calendar ? null : filterPanel.button}
            {can('hearings.manage') ? (
              <ButtonLink to={paths.advocate.newHearing()} icon={CalendarPlus}>
                {t('hearings.schedule')}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {overdue.data && overdue.data.items.length > 0 ? (
        <Card className="overflow-hidden border-danger/30" role="region" aria-labelledby="overdue-hearings-heading" data-testid="overdue-hearings">
          <CardHeader
            id="overdue-hearings-heading"
            title={
              <span className="inline-flex items-center gap-2">
                <AlertTriangle size={18} aria-hidden className="text-danger-strong" />
                {t('hearings.needsOutcome.title', { count: overdue.data.pagination.total })}
              </span>
            }
            action={
              overdue.data.pagination.total > overdue.data.items.length ? (
                <Button variant="ghost" size="sm" onClick={() => update({ view: 'list', scope: 'overdue', page: null })}>
                  {t('dashboard.viewAll')}
                </Button>
              ) : null
            }
          />
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {overdue.data.items.map((hearing) => (
              <li key={hearing.uuid}>
                <HearingRow hearing={hearing} to={paths.advocate.hearing(hearing.uuid)} today={today} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SegmentedControl
          label={t('hearings.calendar.viewLabel')}
          value={view}
          onChange={(value) => update({ view: value === 'week' ? null : value, page: null })}
          options={VIEWS.map((v) => ({ value: v, label: t(`hearings.calendar.views.${v}`) }))}
          className="w-full lg:w-96"
        />
        {calendar ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <IconButton icon={ChevronLeft} variant="secondary" label={t('hearings.calendar.previous')} onClick={() => update({ date: shift(view, date, -1) })} />
            <Button variant="secondary" onClick={() => update({ date: null })} disabled={date === today}>
              {t('practice.relative.today')}
            </Button>
            <IconButton icon={ChevronRight} variant="secondary" label={t('hearings.calendar.next')} onClick={() => update({ date: shift(view, date, 1) })} />
            <h2 className="ml-1 min-w-0 text-base font-semibold break-words text-foreground sm:text-lg" aria-live="polite" data-testid="period-label">
              {periodLabel(view, date, i18n.resolvedLanguage)}
            </h2>
          </div>
        ) : null}
      </div>

      {calendar ? (
        <>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-strong">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-primary" />
              {t('hearings.calendar.legendHearing')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-danger" />
              {t('hearings.calendar.legendOverdue')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-warning" />
              {t('hearings.calendar.legendTask')}
            </span>
          </p>
          {tasks.isError ? <Alert tone="warning">{t('hearings.calendar.tasksError')}</Alert> : null}
          {hearings.data ? (
            <CalendarBody
              view={view}
              date={date}
              hearings={hearings.data.items}
              tasks={tasks.data?.items ?? []}
              today={today}
              onSelect={(day) => update({ date: day === today ? null : day })}
            />
          ) : (
            <QueryState skeleton="table" isPending={hearings.isPending} isError={hearings.isError} error={hearings.error} onRetry={() => void hearings.refetch()} />
          )}
        </>
      ) : (
        <HearingList
          scope={(HEARING_SCOPES as readonly string[]).includes(params.get('scope') ?? '') ? (params.get('scope') as HearingScope) : 'upcoming'}
          q={params.get('q') ?? ''}
          page={Math.max(1, Number(params.get('page') ?? '1') || 1)}
          onChange={update}
          today={today}
          wrapFilters={filterPanel.wrap}
        />
      )}
    </div>
  )
}

/** List mode: hearings by scope with search and pagination. */
function HearingList({
  scope,
  q,
  page,
  today,
  onChange,
  wrapFilters,
}: {
  scope: HearingScope
  q: string
  page: number
  today: string
  onChange: (changes: Record<string, string | null>) => void
  wrapFilters: (children: ReactNode) => ReactNode
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState(q)
  const debounced = useDebouncedValue(search)
  useEffect(() => {
    if (debounced !== q) onChange({ q: debounced, page: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [debounced])
  const query = useHearingList({ scope, q, page })
  const data = query.data

  return (
    <div className="flex flex-col gap-4">
      {wrapFilters(
        <ListToolbar>
          <SearchField
            showLabel
            label={t('hearings.list.search')}
            placeholder={t('hearings.list.searchPlaceholder')}
            value={search}
            onChange={setSearch}
            className="sm:col-span-2 lg:min-w-72 lg:flex-1"
          />
          <Select label={t('hearings.list.scope')} value={scope} onChange={(e) => onChange({ scope: e.target.value === 'upcoming' ? null : e.target.value, page: null })}>
            {HEARING_SCOPES.map((s) => (
              <option key={s} value={s}>
                {t(`hearings.list.scopes.${s}`)}
              </option>
            ))}
          </Select>
        </ListToolbar>
      )}
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            q ? (
              <EmptyState icon={Search} title={t('hearings.list.noMatches')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState icon={CalendarClock} title={t(`hearings.list.empty.${scope}`)} />
            )
          ) : (
            <ul className="divide-y divide-border" aria-label={t('hearings.list.label')}>
              {data.items.map((hearing) => (
                <li key={hearing.uuid}>
                  <HearingRow hearing={hearing} to={paths.advocate.hearing(hearing.uuid)} today={today} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
      {data ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={(value) => onChange({ page: value <= 1 ? null : String(value) })}
        />
      ) : null}
    </div>
  )
}
