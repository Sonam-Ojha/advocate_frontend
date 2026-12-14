import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '@/components/ui'
import { couponState, type CouponState } from './format'
import type { AdminCoupon } from './types'

const STATE_TONE: Record<CouponState, Tone> = { active: 'success', inactive: 'neutral', expired: 'danger', scheduled: 'primary' }

export function CouponStateBadge({ coupon }: { coupon: Pick<AdminCoupon, 'is_active' | 'starts_at' | 'ends_at'> }) {
  const { t } = useTranslation()
  const state = couponState(coupon)
  return <Badge tone={STATE_TONE[state]}>{t(`adminPayments.coupons.states.${state}`)}</Badge>
}
