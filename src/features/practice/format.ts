import type { TFunction } from 'i18next'
import { intlLocale } from '@/features/dashboard/format'
import type { CaseActivity } from './types'

/** "15 Dec 2026" for a calendar date (YYYY-MM-DD), in the UI language; '' when missing. */
export function formatDate(value: string | null | undefined, language: string | undefined): string {
  if (!value) return ''
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}

/** Today's date (YYYY-MM-DD) on this device. */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Days from today to a calendar date (negative = past). */
export function daysUntil(value: string, now: Date = new Date()): number {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000)
}

/** "Today", "Tomorrow", "In 5 days", "3 days ago" for a hearing date. */
export function relativeDay(value: string, t: TFunction, now: Date = new Date()): string {
  const days = daysUntil(value, now)
  if (days === 0) return t('practice.relative.today')
  if (days === 1) return t('practice.relative.tomorrow')
  if (days > 1) return t('practice.relative.inDays', { count: days })
  return t('practice.relative.daysAgo', { count: -days })
}

/** "10:30 am" for an HH:MM time (hearings, tasks) in the UI language; empty when missing. */
export function formatTime(value: string | null | undefined, language: string | undefined): string {
  if (!value || !/^\d{2}:\d{2}/.test(value)) return ''
  const [h, m] = value.split(':').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h, m)))
}

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

/**
 * One-line description of a timeline entry in the UI language. The API sends
 * only the type and structured properties; events carry the advocate's own title.
 */
export function describeActivity(activity: CaseActivity, t: TFunction, language: string | undefined): string {
  const p = activity.properties ?? {}
  switch (activity.type) {
    case 'event':
      return activity.title ?? ''
    case 'status_changed':
      return t('practice.activity.status_changed', {
        from: t(`practice.status.${str(p.from)}`, { defaultValue: str(p.from) }),
        to: t(`practice.status.${str(p.to)}`, { defaultValue: str(p.to) }),
      })
    case 'priority_changed':
      return t('practice.activity.priority_changed', {
        from: t(`practice.priority.${str(p.from)}`, { defaultValue: str(p.from) }),
        to: t(`practice.priority.${str(p.to)}`, { defaultValue: str(p.to) }),
      })
    case 'hearing_date_changed':
      if (!p.to) return t('practice.activity.hearing_date_cleared')
      return t('practice.activity.hearing_date_changed', { date: formatDate(str(p.to), language) })
    case 'case_updated': {
      const fields = Array.isArray(p.fields) ? (p.fields as unknown[]).map((f) => t(`practice.fields.${str(f)}`, { defaultValue: str(f) })) : []
      return t('practice.activity.case_updated', { fields: fields.join(', ') })
    }
    case 'client_linked':
    case 'client_unlinked':
      return t(`practice.activity.${activity.type}`, { client: str(p.client) })
    case 'document_added': {
      const titles = Array.isArray(p.titles) ? (p.titles as unknown[]).map(str).join(', ') : ''
      return t('practice.activity.document_added', { count: Number(p.count ?? 1), titles })
    }
    case 'document_shared':
      return t('practice.activity.document_shared', { title: str(p.title) })
    case 'hearing_scheduled': {
      const details = [formatTime(str(p.time), language), str(p.purpose)].filter(Boolean).join(' · ')
      return t(details ? 'practice.activity.hearing_scheduled_details' : 'practice.activity.hearing_scheduled', {
        date: formatDate(str(p.date), language),
        details,
      })
    }
    case 'hearing_held':
      return p.next_date
        ? t('practice.activity.hearing_held_next', { date: formatDate(str(p.date), language), next: formatDate(str(p.next_date), language) })
        : t('practice.activity.hearing_held', { date: formatDate(str(p.date), language) })
    case 'hearing_adjourned': {
      const text = p.next_date
        ? t('practice.activity.hearing_adjourned_next', { date: formatDate(str(p.date), language), next: formatDate(str(p.next_date), language) })
        : t('practice.activity.hearing_adjourned', { date: formatDate(str(p.date), language) })
      return p.reason ? t('practice.activity.withReason', { text, reason: str(p.reason) }) : text
    }
    case 'hearing_cancelled':
      return t('practice.activity.hearing_cancelled', { date: formatDate(str(p.date), language) })
    case 'court_record_updated':
      return t(`practice.activity.court_record_${str(p.what)}`, {
        defaultValue: t('practice.activity.court_record_status'),
        source: t(`courts.source.${str(p.source)}`, { defaultValue: str(p.source) }),
      })
    case 'case_referred':
      return t('practice.activity.case_referred', { reference: str(p.reference), to: str(p.to) })
    case 'fee_recorded':
      return t(p.kind === 'payment_recorded' ? 'practice.activity.fee_payment_recorded' : 'practice.activity.fee_issued', { number: str(p.number) })
    default:
      return t(`practice.activity.${activity.type}`, { defaultValue: activity.type })
  }
}
