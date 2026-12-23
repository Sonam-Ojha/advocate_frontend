import type { DaySeries } from './types'

/** Intl locale for an app language ("hi" → "hi-IN"); dates follow Indian conventions. */
export function intlLocale(language: string | undefined): string {
  return `${(language ?? 'en').split('-')[0]}-IN`
}

/** "8 Dec 2026, 2:09 pm" in the UI language; empty for a missing date. */
export function formatDateTime(iso: string | null, language: string | undefined): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat(intlLocale(language), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** A `YYYY-MM-DD` day as a local date (built from its parts, so no time-zone shift). */
export function dayDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Running total of a day series (each day: everything added up to and including it). */
export function runningTotal(series: DaySeries): number[] {
  let sum = 0
  return series.map((day) => (sum += day.value))
}

/** "8 Dec" for each day of a series, in the UI language. */
export function dayLabels(series: DaySeries, language: string | undefined): string[] {
  const format = new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' })
  return series.map((day) => format.format(dayDate(day.date)))
}
