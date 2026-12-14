import { formatMoney } from '@/features/billing/format'
import { intlLocale } from '@/features/dashboard/format'

/** YYYY-MM-DD of a local calendar date. */
export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** The last `days` days up to today (default range of the analytics pages: 30). */
export function lastDays(days: number, now: Date = new Date()): { from: string; to: string } {
  const from = new Date(now)
  from.setDate(from.getDate() - (days - 1))
  return { from: isoDate(from), to: isoDate(now) }
}

/** From the first day of the month `months - 1` months ago up to today (monthly reports: expenses, profitability). */
export function lastMonths(months: number, now: Date = new Date()): { from: string; to: string } {
  const from = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)
  return { from: isoDate(from), to: isoDate(now) }
}

export function formatCount(value: number, language: string | undefined): string {
  return new Intl.NumberFormat(intlLocale(language)).format(value)
}

/** "12.5%"; a dash when the server could not compute it (null: nothing to divide by). */
export function formatPercent(value: number | null | undefined, language: string | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 1 }).format(value)}%`
}

/** A plain ratio ("2.35"); a dash when null. */
export function formatRatio(value: number | null | undefined, language: string | undefined): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 2 }).format(value)
}

/** Money from integer minor units (the existing billing formatter). */
export function formatMinor(minor: number, currency: string, language: string | undefined): string {
  return formatMoney(minor, currency, language)
}

/** Money from a fractional minor amount (cost per request: 4 decimals of a paisa), shown with up to 4 decimals of a rupee. */
export function formatMinorPrecise(minor: number | null | undefined, currency: string, language: string | undefined): string {
  if (minor === null || minor === undefined) return '—'
  try {
    return new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(minor / 100)
  } catch {
    return `${currency} ${(minor / 100).toFixed(4)}`
  }
}

/** Money in major units of its own currency (the cost reported with each AI call). */
export function formatMajor(amount: number, currency: string | null, language: string | undefined): string {
  if (!currency) return new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 6 }).format(amount)
  try {
    return new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency, maximumFractionDigits: 6 }).format(amount)
  } catch {
    return `${currency} ${amount}`
  }
}

/** "8 Dec" for a YYYY-MM-DD calendar date (no UTC shift). */
export function shortDate(date: string, language: string | undefined): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))
}

/** "8 Dec 2026" for a YYYY-MM-DD calendar date (no UTC shift). */
export function longDate(date: string, language: string | undefined): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d))
}

/** "Dec 2026" for a YYYY-MM month key. */
export function monthLabel(month: string, language: string | undefined): string {
  const [year, index] = month.split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { month: 'short', year: 'numeric' }).format(new Date(year, index - 1, 1))
}
