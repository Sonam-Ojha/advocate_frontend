import type { TFunction } from 'i18next'
import { intlLocale } from '@/features/dashboard/format'
import { formatDate, formatTime, todayIso } from '@/features/practice/format'
import type { Hearing, HearingStatus } from './types'

/**
 * Calendar date helpers. Dates are plain `YYYY-MM-DD` strings (practice
 * calendar dates); all arithmetic runs in UTC so the device timezone and
 * daylight saving never shift a day.
 */

export type CalendarView = 'day' | 'week' | 'month'

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return [y, m, d]
}

function toDate(iso: string): Date {
  const [y, m, d] = parts(iso)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

/** A valid `YYYY-MM-DD` string? */
export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return fromDate(toDate(value)) === value
}

export function addDays(iso: string, days: number): string {
  const date = toDate(iso)
  date.setUTCDate(date.getUTCDate() + days)
  return fromDate(date)
}

/** Same day of another month, clamped to the month's length (31 Jan + 1 → 28/29 Feb). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = parts(iso)
  const first = new Date(Date.UTC(y, m - 1 + months, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d, last))
  return fromDate(first)
}

/** Monday of the week containing the date. */
export function startOfWeek(iso: string): string {
  const day = toDate(iso).getUTCDay() // 0 = Sunday
  return addDays(iso, -((day + 6) % 7))
}

export function weekDays(iso: string): string[] {
  const start = startOfWeek(iso)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

/** Whole weeks (Monday–Sunday) covering the month: 28 to 42 days. */
export function monthGrid(iso: string): string[] {
  const first = startOfMonth(iso)
  const last = addDays(addMonths(first, 1), -1)
  const start = startOfWeek(first)
  const end = addDays(startOfWeek(last), 6)
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day)
  return days
}

export function sameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7)
}

/** Date range fetched for a view (the month view includes the leading and trailing days of the grid). */
export function rangeFor(view: CalendarView, iso: string): { from: string; to: string } {
  if (view === 'day') return { from: iso, to: iso }
  if (view === 'week') {
    const start = startOfWeek(iso)
    return { from: start, to: addDays(start, 6) }
  }
  const grid = monthGrid(iso)
  return { from: grid[0], to: grid[grid.length - 1] }
}

/** Previous / next period for the navigation buttons. */
export function shift(view: CalendarView, iso: string, step: 1 | -1): string {
  if (view === 'day') return addDays(iso, step)
  if (view === 'week') return addDays(iso, 7 * step)
  return addMonths(iso, step)
}

export { formatTime }

const utc = { timeZone: 'UTC' } as const

/** "Mon" / "Monday" for a date. */
export function formatWeekday(iso: string, language: string | undefined, width: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(intlLocale(language), { weekday: width, ...utc }).format(toDate(iso))
}

/** "Tuesday, 8 December 2026". */
export function formatLongDate(iso: string, language: string | undefined): string {
  return new Intl.DateTimeFormat(intlLocale(language), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...utc }).format(toDate(iso))
}

/** Day of the month as a number ("8"). */
export function dayOfMonth(iso: string): number {
  return parts(iso)[2]
}

/** Heading for the visible period: "December 2026", "7 Dec – 13 Dec 2026", "Tuesday, 8 December 2026". */
export function periodLabel(view: CalendarView, iso: string, language: string | undefined): string {
  const locale = intlLocale(language)
  if (view === 'day') return formatLongDate(iso, language)
  if (view === 'month') return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', ...utc }).format(toDate(iso))
  const { from, to } = rangeFor('week', iso)
  const short = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...utc })
  return `${short.format(toDate(from))} – ${formatDate(to, language)}`
}

/** A hearing still `scheduled` whose date has passed: its outcome needs recording. */
export function isHearingOverdue(hearing: { status: HearingStatus; hearing_date: string }, today: string = todayIso()): boolean {
  return hearing.status === 'scheduled' && hearing.hearing_date < today
}

/** "15 Dec 2026 · 10:30 am". */
export function formatHearingWhen(hearing: { hearing_date: string; hearing_time: string | null }, language: string | undefined): string {
  return [formatDate(hearing.hearing_date, language), formatTime(hearing.hearing_time, language)].filter(Boolean).join(' · ')
}

/** "Court 4 · Arguments" style line for a hearing (court, courtroom, purpose). */
export function hearingPlace(hearing: Pick<Hearing, 'court_name' | 'courtroom' | 'purpose'>): string {
  return [hearing.court_name, hearing.courtroom, hearing.purpose].filter(Boolean).join(' · ')
}

/** Skip reasons and delivery error codes in the UI language (unknown codes are shown as they are). */
export function describeCode(code: string | null, t: TFunction): string {
  if (!code) return ''
  return t(`hearings.codes.${code}`, { defaultValue: code })
}
