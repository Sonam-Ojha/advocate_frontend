import { useTranslation } from 'react-i18next'
import { formatMoney } from '@/features/billing/format'
import type { AdminCoupon } from './types'

export type CouponState = 'active' | 'inactive' | 'expired' | 'scheduled'

/** What the coupon's switch and dates say now (the server decides at checkout; this is only the label). */
export function couponState(coupon: Pick<AdminCoupon, 'is_active' | 'starts_at' | 'ends_at'>, now = Date.now()): CouponState {
  if (!coupon.is_active) return 'inactive'
  if (coupon.ends_at && Date.parse(coupon.ends_at) <= now) return 'expired'
  if (coupon.starts_at && Date.parse(coupon.starts_at) > now) return 'scheduled'
  return 'active'
}

/** "15 %" (capped at ₹500) or "₹250" off. */
export function useCouponValue() {
  const { t, i18n } = useTranslation()
  return (coupon: Pick<AdminCoupon, 'type' | 'value' | 'currency' | 'max_discount_minor'>) => {
    const currency = coupon.currency ?? 'INR'
    const base = coupon.type === 'percent' ? t('adminPayments.coupons.percentOff', { value: coupon.value }) : t('adminPayments.coupons.amountOff', { amount: formatMoney(coupon.value, currency, i18n.resolvedLanguage) })
    return coupon.max_discount_minor !== null && coupon.type === 'percent'
      ? t('adminPayments.coupons.capped', { value: base, cap: formatMoney(coupon.max_discount_minor, currency, i18n.resolvedLanguage) })
      : base
  }
}
