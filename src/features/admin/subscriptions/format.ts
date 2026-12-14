import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { Tone } from '@/components/ui'
import type { PlanStatus, PlanVersion, PlanVisibility, SubscriptionStatus } from './types'

export const PLAN_STATUS_TONE: Record<PlanStatus, Tone> = { draft: 'neutral', active: 'success', inactive: 'warning', archived: 'danger' }
export const VISIBILITY_TONE: Record<PlanVisibility, Tone> = { public: 'primary', invitation: 'accent', hidden: 'neutral' }
export const SUBSCRIPTION_STATUS_TONE: Record<SubscriptionStatus, Tone> = {
  trial: 'primary',
  active: 'success',
  pending_payment: 'warning',
  grace: 'warning',
  expired: 'danger',
  cancelled: 'neutral',
  suspended: 'danger',
  refunded: 'neutral',
}

/** A translated label, or the key itself for a value this client does not know yet. */
export function labelOf(t: TFunction, i18nExists: (key: string) => boolean, section: string, value: string | null | undefined): string {
  if (!value) return '—'
  const key = `adminSubscriptions.${section}.${value}`
  return i18nExists(key) ? t(key) : value
}

/** "Monthly", "Quarterly (3 months)", "45 days" … for a plan or a version. */
export function durationText(
  t: TFunction,
  period: Pick<PlanVersion, 'billing_cycle' | 'duration_unit' | 'duration_months' | 'duration_days'>,
): string {
  if (period.duration_unit === 'days') return t('adminSubscriptions.duration.days', { count: period.duration_days ?? 0 })
  const standard: Record<string, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 }
  const cycle = period.billing_cycle
  if (cycle !== 'custom' && standard[cycle] === period.duration_months) return t(`adminSubscriptions.duration.${cycle}`)
  return t('adminSubscriptions.duration.months', { count: period.duration_months })
}

/** Today in the given timezone as `YYYY-MM-DD` (the minimum of date inputs). */
export function todayIn(timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

/** Translated labels under `adminSubscriptions.<section>` (unknown values show as they are). */
export function useSubscriptionLabel() {
  const { t, i18n } = useTranslation()
  return (section: string, value: string | null | undefined) => labelOf(t, (key) => i18n.exists(key), section, value)
}
