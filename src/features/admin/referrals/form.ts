import { moneyInput, parseMoney } from '@/features/finance/calc'
import type { CouponDiscountType, RewardType } from './types'

/** A whole number in a range from a text field, or null (empty, not a number, out of range). */
export function wholeNumber(text: string, min: number, max: number): number | null {
  const value = text.trim()
  if (!/^\d+$/.test(value)) return null
  const n = Number(value)
  return n >= min && n <= max ? n : null
}

/** YYYY-MM-DD of a timestamp from the server (the calendar day it was saved as), '' for none. */
export function dayOf(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : ''
}

/** Whether a reward value is typed in rupees (a fixed-amount coupon) rather than as a whole number. */
export const isMoneyValue = (type: RewardType | '', discount: CouponDiscountType) => type === 'discount_coupon' && discount === 'fixed'

/** The text shown in a value field for a stored value (minor units become rupees for a fixed coupon). */
export function valueInput(type: RewardType | null, value: number, discount: CouponDiscountType): string {
  if (!type || value <= 0) return ''
  return isMoneyValue(type, discount) ? moneyInput(value) : String(value)
}

/**
 * The value to send for a reward side, or an error key: whole days / requests / percent, or paise for a fixed coupon.
 * Percent coupons are 1–100; everything else 1–10,000,000 (the server's limit).
 */
export function parseRewardValue(type: RewardType | '', text: string, discount: CouponDiscountType): { value: number | null; error: string | null } {
  if (!type) return { value: null, error: null }
  if (text.trim() === '') return { value: null, error: 'valueRequired' }
  if (isMoneyValue(type, discount)) {
    const minor = parseMoney(text)
    return minor === null || minor < 1 || minor > 10_000_000 ? { value: null, error: 'valueInvalid' } : { value: minor, error: null }
  }
  const max = type === 'discount_coupon' ? 100 : 10_000_000
  const n = wholeNumber(text, 1, max)
  if (n === null) return { value: null, error: type === 'discount_coupon' ? 'percentRange' : 'valueInvalid' }
  return { value: n, error: null }
}
