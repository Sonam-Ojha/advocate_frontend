import { dateIn } from '@/features/admin/payments/format'
import { moneyInput, parseMoney } from '@/features/finance/calc'
import type { AdminCoupon, CouponPayload, CouponType, PurchaseType } from './types'

/**
 * The coupon form (Phase 17 D10). Rupee amounts are typed and turned into minor units without floating point
 * (`parseMoney`); a percent value is a whole number 1–100. Dates are calendar days in the practice timezone: a coupon
 * starts at the beginning of its start day and ends at the end of its end day. The server validates everything again.
 */
export interface CouponForm {
  code: string
  name: string
  type: CouponType
  /** Percent ("15") or rupees ("250.50"). */
  value: string
  /** Plan uuids; empty = every plan. */
  plans: string[]
  /** The advocate the coupon is limited to (uuid), or null. */
  user: string | null
  purchase_type: PurchaseType
  min_amount: string
  max_discount: string
  starts_on: string
  ends_on: string
  max_redemptions: string
  max_per_user: string
  is_active: boolean
}

export type CouponField = keyof CouponForm
export type CouponError = 'code' | 'name' | 'percent' | 'amount' | 'minAmount' | 'maxDiscount' | 'count' | 'dates'

const CODE = /^[A-Za-z0-9_-]{3,40}$/
const COUNT = /^\d{1,9}$/

export const emptyCouponForm = (): CouponForm => ({
  code: '',
  name: '',
  type: 'percent',
  value: '',
  plans: [],
  user: null,
  purchase_type: 'any',
  min_amount: '',
  max_discount: '',
  starts_on: '',
  ends_on: '',
  max_redemptions: '',
  max_per_user: '',
  is_active: true,
})

/** The form of an existing coupon; plan codes become uuids through the plan list (`codeToUuid`). */
export function couponFormFrom(coupon: AdminCoupon, codeToUuid: Record<string, string>, timeZone?: string): CouponForm {
  return {
    code: coupon.code,
    name: coupon.name,
    type: coupon.type,
    value: coupon.type === 'fixed' ? moneyInput(coupon.value) : String(coupon.value),
    plans: coupon.plans.map((code) => (code ? codeToUuid[code] : undefined)).filter((uuid): uuid is string => Boolean(uuid)),
    user: coupon.user?.uuid ?? null,
    purchase_type: coupon.purchase_type,
    min_amount: moneyInput(coupon.min_amount_minor),
    max_discount: moneyInput(coupon.max_discount_minor),
    starts_on: dateIn(coupon.starts_at, timeZone),
    ends_on: dateIn(coupon.ends_at, timeZone),
    max_redemptions: coupon.max_redemptions === null ? '' : String(coupon.max_redemptions),
    max_per_user: coupon.max_per_user === null ? '' : String(coupon.max_per_user),
    is_active: coupon.is_active,
  }
}

const count = (text: string): number | null => (text.trim() === '' ? null : COUNT.test(text.trim()) && Number(text.trim()) >= 1 ? Number(text.trim()) : NaN)
const optionalMoney = (text: string): number | null => (text.trim() === '' ? null : (parseMoney(text) ?? NaN))

/** The coupon's value as the API takes it: percent 1–100, or minor units for a fixed amount; null when invalid. */
export function couponValue(form: Pick<CouponForm, 'type' | 'value'>): number | null {
  if (form.type === 'percent') {
    const text = form.value.trim()
    if (!/^\d{1,3}$/.test(text)) return null
    const value = Number(text)
    return value >= 1 && value <= 100 ? value : null
  }
  const minor = parseMoney(form.value)
  return minor !== null && minor >= 1 ? minor : null
}

export function validateCouponForm(form: CouponForm, creating: boolean): Partial<Record<CouponField, CouponError>> {
  const errors: Partial<Record<CouponField, CouponError>> = {}
  if (creating && !CODE.test(form.code.trim())) errors.code = 'code'
  if (form.name.trim() === '' || form.name.trim().length > 120) errors.name = 'name'
  if (couponValue(form) === null) errors.value = form.type === 'percent' ? 'percent' : 'amount'
  const min = optionalMoney(form.min_amount)
  if (Number.isNaN(min)) errors.min_amount = 'minAmount'
  const cap = optionalMoney(form.max_discount)
  if (Number.isNaN(cap) || cap === 0) errors.max_discount = 'maxDiscount'
  if (Number.isNaN(count(form.max_redemptions))) errors.max_redemptions = 'count'
  if (Number.isNaN(count(form.max_per_user))) errors.max_per_user = 'count'
  if (form.starts_on && form.ends_on && form.ends_on < form.starts_on) errors.ends_on = 'dates'
  return errors
}

/**
 * The request body. Dates are sent only when they changed (or on create), so saving an untouched coupon never moves its
 * window; an end day is sent as its last second.
 */
export function couponPayload(form: CouponForm, initial: CouponForm | null, options: { plans: boolean }): CouponPayload {
  const creating = initial === null
  const body: CouponPayload = {
    name: form.name.trim(),
    type: form.type,
    value: couponValue(form) ?? 0,
    user: form.user,
    purchase_type: form.purchase_type,
    min_amount_minor: optionalMoney(form.min_amount),
    max_discount_minor: optionalMoney(form.max_discount),
    max_redemptions: count(form.max_redemptions),
    max_per_user: count(form.max_per_user),
  }
  if (creating) {
    body.code = form.code.trim().toUpperCase()
    body.is_active = form.is_active
  }
  if (options.plans) body.plans = form.plans
  if (creating || form.starts_on !== initial.starts_on) body.starts_at = form.starts_on || null
  if (creating || form.ends_on !== initial.ends_on) body.ends_at = form.ends_on ? `${form.ends_on} 23:59:59` : null
  return body
}
