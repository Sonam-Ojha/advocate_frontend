import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import { intlLocale } from '@/features/dashboard/format'
import { PLAN_FEATURES, PLAN_LIMITS, type AccessStatus, type BillingPlan, type PaymentStatus, type SubscriptionAccess } from './types'

/** "₹1,499.00" from minor units (paise) in the UI language. */
export function formatMoney(minor: number, currency: string, language: string | undefined): string {
  try {
    return new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency }).format(minor / 100)
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`
  }
}

/** "20 Dec 2026" in the UI language; empty for a missing date. */
export function formatDay(iso: string | null | undefined, language: string | undefined): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat(intlLocale(language), { dateStyle: 'medium' }).format(new Date(iso))
}

/** "Dec 2026" for a `YYYY-MM` month key. */
export function formatMonth(month: string, language: string | undefined): string {
  const [year, index] = month.split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { month: 'short', year: 'numeric' }).format(new Date(year, index - 1, 1))
}

/** A plain number in the UI language ("1,20,000" in Hindi / Indian grouping). */
export function formatCount(value: number, language: string | undefined): string {
  return new Intl.NumberFormat(intlLocale(language)).format(value)
}

export const ACCESS_TONES: Record<AccessStatus, Tone> = {
  complimentary: 'accent',
  free_launch: 'accent',
  trial: 'primary',
  active: 'success',
  grace: 'warning',
  pending_payment: 'warning',
  expired: 'danger',
  cancelled: 'danger',
  suspended: 'danger',
  refunded: 'danger',
  none: 'neutral',
}

export const PAYMENT_TONES: Record<PaymentStatus, Tone> = {
  created: 'warning',
  pending: 'warning',
  paid: 'success',
  failed: 'danger',
  cancelled: 'neutral',
  refunded: 'neutral',
  partially_refunded: 'neutral',
}

/** Translation key suffix for an access state ("complimentary_lifetime" for lifetime access). */
export function accessLabelKey(access: Pick<SubscriptionAccess, 'status' | 'complimentary'>): string {
  return access.status === 'complimentary' ? `complimentary_${access.complimentary?.type ?? 'temporary'}` : access.status
}

/** What the portal banner should say, or null when nothing needs the advocate's attention. */
export type BannerKind = 'read_only' | 'suspended' | 'grace' | 'expiring' | 'trial_expiring' | 'cancelling' | 'free_launch_ending'

/**
 * Only states that need an action or a decision are shown, and only near the date (the server's `renewal_due`
 * follows the reminder days): never a banner for a running subscription, complimentary access or while
 * enforcement is off. Free launch shows the advance notice of a scheduled paid-mode date only.
 */
export function bannerKind(access: SubscriptionAccess | null | undefined): BannerKind | null {
  if (!access) return null
  if (access.status === 'free_launch') {
    return access.free_launch?.paid_mode_starts_at && access.renewal_due ? 'free_launch_ending' : null
  }
  if (!access.enforced || access.status === 'complimentary') return null
  if (access.status === 'suspended') return 'suspended'
  if (access.mode === 'read_only') return 'read_only'
  if (access.status === 'grace') return 'grace'
  if (!access.renewal_due) return null
  if (access.status === 'trial') return 'trial_expiring'
  if (access.status !== 'active') return null
  return access.cancel_at_period_end ? 'cancelling' : 'expiring'
}

/** Known failure codes are explained; anything else gets the general wording. */
export function failureText(code: string | null, t: (key: string) => string, exists: (key: string) => boolean): string {
  const key = `billing.failure.${code ?? 'unknown'}`
  return exists(key) ? t(key) : t('billing.failure.unknown')
}

/** Why a plan cannot be taken now (`refusal` codes of the plan-change preview), with a general fallback. */
export function refusalText(code: string, t: (key: string) => string, exists: (key: string) => boolean): string {
  const key = `billing.refusals.${code}`
  return exists(key) ? t(key) : t('billing.refusals.unknown')
}

/** Keys in display order: the known ones first, then any other key the server sent. */
function ordered(known: readonly string[], present: Set<string>): string[] {
  return [...known.filter((key) => present.has(key)), ...[...present].filter((key) => !known.includes(key))]
}

/** Features any of the plans includes (rows of the comparison). */
export function comparedFeatures(plans: BillingPlan[]): string[] {
  return ordered(PLAN_FEATURES, new Set(plans.flatMap((plan) => plan.features as string[])))
}

/** Limits any of the plans sets (rows of the comparison). */
export function comparedLimits(plans: BillingPlan[]): string[] {
  return ordered(PLAN_LIMITS, new Set(plans.flatMap((plan) => Object.keys(plan.limits))))
}

/** Limits in display order for one set of limit keys. */
export function orderedLimits(keys: string[]): string[] {
  return ordered(PLAN_LIMITS, new Set(keys))
}

/** Plans grouped by billing duration, in the server's order (a duration with no plans is left out). */
export function plansByCycle(plans: BillingPlan[]): { cycle: string; plans: BillingPlan[] }[] {
  const groups = new Map<string, BillingPlan[]>()
  for (const plan of plans) groups.set(plan.billing_cycle, [...(groups.get(plan.billing_cycle) ?? []), plan])
  return [...groups].map(([cycle, items]) => ({ cycle, plans: items }))
}

/** A limit value: "Unlimited", a size or a plain number. */
export function limitValue(key: string, value: number | null | undefined, t: TFunction, language: string | undefined): string {
  if (value === null || value === undefined) return t('billing.limits.unlimited')
  if (key === 'storage_mb' || key === 'upload_mb') return t('billing.usage.mb', { value: formatCount(value, language) })
  return formatCount(value, language)
}

/** A new idempotency key for one checkout attempt (the server accepts 8–64 of A-Z a-z 0-9 _ -). */
export function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}
