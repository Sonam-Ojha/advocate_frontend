import { moneyInput, parseMoney } from '@/features/finance/calc'
import { SUBSCRIPTION_LIMITS, type AdminSubscriptionPlan, type LimitValues, type PlanCycle, type PlanPayload, type PlanVisibility } from './types'

/**
 * The plan builder's form state and its pure rules (Phase 17 D2): text as typed, turned into the API body only by
 * `planPayload()` (prices in integer minor units, unlimited limits as `null`). The server validates again and decides.
 */

/** Period choices of the builder: the four standard cycles or a custom number of days. */
export const DURATION_CHOICES = ['monthly', 'quarterly', 'half_yearly', 'yearly', 'days'] as const
export type DurationChoice = (typeof DURATION_CHOICES)[number]

export const CYCLE_MONTHS: Record<Exclude<PlanCycle, 'custom'>, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 }

/** One limit row: unlimited, or a whole number as typed. */
export interface LimitDraft {
  unlimited: boolean
  value: string
}

export interface PlanFormState {
  code: string
  name: string
  name_hi: string
  description: string
  description_hi: string
  duration: DurationChoice
  /** Months of a month-based period (kept from the plan when its cycle is not changed). */
  months: number
  days: string
  price: string
  discount_percent: string
  discount_fixed: string
  visibility: PlanVisibility
  sort_order: string
  is_recommended: boolean
  promo_label: string
  available_from: string
  available_until: string
  trial_eligible: boolean
  trial_days: string
  grace_days: string
  features: string[]
  limits: Record<string, LimitDraft>
}

export type PlanFormErrors = Partial<Record<keyof PlanFormState | `limit.${string}`, string>>

/** Error message keys (under `adminSubscriptions.builder.errors`). */
export type PlanFormErrorKey =
  | 'codeRequired'
  | 'codeFormat'
  | 'nameRequired'
  | 'price'
  | 'percent'
  | 'fixed'
  | 'fixedAbovePrice'
  | 'days'
  | 'trialDays'
  | 'graceDays'
  | 'sortOrder'
  | 'limit'
  | 'window'

export function limitDrafts(limits: LimitValues | [] | null | undefined, keys: readonly string[] = SUBSCRIPTION_LIMITS): Record<string, LimitDraft> {
  const values = (Array.isArray(limits) ? {} : (limits ?? {})) as LimitValues
  return Object.fromEntries(
    keys.map((key) => {
      const value = values[key]
      return [key, value === null || value === undefined ? { unlimited: true, value: '' } : { unlimited: false, value: String(value) }]
    }),
  )
}

/** `YYYY-MM-DD` of an ISO moment in the given timezone (empty when missing). */
export function dateInput(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

export function emptyPlanForm(): PlanFormState {
  return {
    code: '',
    name: '',
    name_hi: '',
    description: '',
    description_hi: '',
    duration: 'monthly',
    months: 1,
    days: '',
    price: '',
    discount_percent: '0',
    discount_fixed: '',
    visibility: 'public',
    sort_order: '0',
    is_recommended: false,
    promo_label: '',
    available_from: '',
    available_until: '',
    trial_eligible: true,
    trial_days: '',
    grace_days: '',
    features: [],
    limits: limitDrafts({}),
  }
}

export function planFormFrom(plan: AdminSubscriptionPlan, timeZone?: string): PlanFormState {
  const days = plan.duration_unit === 'days'
  const duration: DurationChoice = days ? 'days' : plan.billing_cycle === 'custom' ? 'monthly' : plan.billing_cycle
  return {
    code: plan.code,
    name: plan.name,
    name_hi: plan.name_hi ?? '',
    description: plan.description ?? '',
    description_hi: plan.description_hi ?? '',
    duration,
    months: days ? 1 : plan.duration_months || 1,
    days: days && plan.duration_days ? String(plan.duration_days) : '',
    price: moneyInput(plan.price_minor),
    discount_percent: String(plan.discount_percent ?? 0),
    discount_fixed: plan.fixed_discount_minor ? moneyInput(plan.fixed_discount_minor) : '',
    visibility: plan.visibility,
    sort_order: String(plan.sort_order ?? 0),
    is_recommended: plan.is_recommended,
    promo_label: plan.promo_label ?? '',
    available_from: dateInput(plan.available_from, timeZone),
    available_until: dateInput(plan.available_until, timeZone),
    trial_eligible: plan.trial_eligible,
    trial_days: plan.trial_days === null ? '' : String(plan.trial_days),
    grace_days: plan.grace_days === null ? '' : String(plan.grace_days),
    features: [...plan.features],
    limits: limitDrafts(plan.limits),
  }
}

const CODE = /^[a-z0-9][a-z0-9_-]*$/

/** A whole number within [min, max] as typed, else null. */
export function wholeNumber(text: string, min: number, max: number): number | null {
  const value = text.trim()
  if (!/^\d{1,10}$/.test(value)) return null
  const number = Number(value)
  return number >= min && number <= max ? number : null
}

/** Total plan discount in minor units, the server's rule: round(price × percent / 100) + fixed, never above the price. */
export function discountTotal(priceMinor: number, percent: number, fixedMinor: number): number {
  return Math.min(priceMinor, Math.round((priceMinor * percent) / 100) + fixedMinor)
}

/** Client checks before sending; the keys are message keys under `adminSubscriptions.builder.errors`. */
export function validatePlanForm(form: PlanFormState, creating: boolean): Partial<Record<keyof PlanFormState | `limit.${string}`, PlanFormErrorKey>> {
  const errors: Partial<Record<keyof PlanFormState | `limit.${string}`, PlanFormErrorKey>> = {}
  if (creating) {
    if (form.code.trim() === '') errors.code = 'codeRequired'
    else if (!CODE.test(form.code.trim()) || form.code.trim().length > 60) errors.code = 'codeFormat'
  }
  if (form.name.trim() === '') errors.name = 'nameRequired'
  const price = parseMoney(form.price)
  if (price === null) errors.price = 'price'
  if (wholeNumber(form.discount_percent || '0', 0, 100) === null) errors.discount_percent = 'percent'
  if (form.discount_fixed.trim() !== '') {
    const fixed = parseMoney(form.discount_fixed)
    if (fixed === null) errors.discount_fixed = 'fixed'
    else if (price !== null && fixed > price) errors.discount_fixed = 'fixedAbovePrice'
  }
  if (form.duration === 'days' && wholeNumber(form.days, 1, 3650) === null) errors.days = 'days'
  if (form.trial_days.trim() !== '' && wholeNumber(form.trial_days, 0, 365) === null) errors.trial_days = 'trialDays'
  if (form.grace_days.trim() !== '' && wholeNumber(form.grace_days, 0, 90) === null) errors.grace_days = 'graceDays'
  if (wholeNumber(form.sort_order || '0', 0, 1000) === null) errors.sort_order = 'sortOrder'
  if (form.available_from && form.available_until && form.available_until <= form.available_from) errors.available_until = 'window'
  for (const [key, draft] of Object.entries(form.limits)) {
    if (!draft.unlimited && wholeNumber(draft.value, 0, 100_000_000) === null) errors[`limit.${key}`] = 'limit'
  }
  return errors
}

const textOrNull = (text: string) => (text.trim() === '' ? null : text.trim())
const numberOrNull = (text: string) => (text.trim() === '' ? null : Number(text.trim()))

/** Limits for the API: every key, `null` when unlimited. */
export function limitPayload(limits: Record<string, LimitDraft>): Record<string, number | null> {
  return Object.fromEntries(Object.entries(limits).map(([key, draft]) => [key, draft.unlimited ? null : Number(draft.value.trim())]))
}

/** The API body of a valid form (call `validatePlanForm` first): money in minor units, unlimited limits as null. */
export function planPayload(form: PlanFormState, creating: boolean): PlanPayload {
  const priceMinor = parseMoney(form.price) ?? 0
  const period: Pick<PlanPayload, 'duration_unit' | 'billing_cycle' | 'duration_months' | 'duration_days'> =
    form.duration === 'days'
      ? { duration_unit: 'days', duration_days: Number(form.days.trim()) }
      : { duration_unit: 'months', billing_cycle: form.duration, duration_months: form.months || CYCLE_MONTHS[form.duration] }
  return {
    ...(creating ? { code: form.code.trim() } : {}),
    name: form.name.trim(),
    name_hi: textOrNull(form.name_hi),
    description: textOrNull(form.description),
    description_hi: textOrNull(form.description_hi),
    ...period,
    price_minor: priceMinor,
    discount_percent: Number(form.discount_percent.trim() || '0'),
    discount_minor: form.discount_fixed.trim() === '' ? 0 : (parseMoney(form.discount_fixed) ?? 0),
    visibility: form.visibility,
    sort_order: Number(form.sort_order.trim() || '0'),
    is_recommended: form.is_recommended,
    promo_label: textOrNull(form.promo_label),
    available_from: form.available_from || null,
    available_until: form.available_until || null,
    trial_eligible: form.trial_eligible,
    trial_days: form.trial_eligible ? numberOrNull(form.trial_days) : null,
    grace_days: numberOrNull(form.grace_days),
    renewal_mode: 'manual',
    features: [...form.features],
    limits: limitPayload(form.limits),
  }
}

/** Changing the cycle resets the months to the cycle's length; keeping it keeps the plan's own months. */
export function withDuration(form: PlanFormState, duration: DurationChoice): PlanFormState {
  if (duration === form.duration) return form
  return { ...form, duration, months: duration === 'days' ? form.months : CYCLE_MONTHS[duration] }
}

/** "30, 7, 1" → [30, 7, 1] (1–120, distinct, at most six), or null when the text is not such a list. */
export function parseNoticeDays(text: string): number[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean)
  if (parts.length === 0 || parts.length > 6) return null
  const days = parts.map((part) => wholeNumber(part, 1, 120))
  if (days.some((day) => day === null)) return null
  const unique = [...new Set(days as number[])]
  if (unique.length !== days.length) return null
  return unique.sort((a, b) => b - a)
}
