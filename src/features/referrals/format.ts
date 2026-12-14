import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import { formatMoney } from '@/features/billing/format'
import type { CouponDiscountType, PlatformReferralStatus, RewardStatus, RewardType } from './types'

export const REFERRAL_STATUS_TONES: Record<PlatformReferralStatus, Tone> = {
  registered: 'primary',
  qualified: 'accent',
  rewarded: 'success',
  rejected: 'danger',
}

export const REWARD_STATUS_TONES: Record<RewardStatus, Tone> = {
  pending: 'warning',
  granted: 'success',
  expired: 'neutral',
  revoked: 'danger',
}

/** Currency of fixed-amount coupon rewards (the subscription currency; the server issues the coupon in it). */
export const COUPON_CURRENCY = 'INR'

/**
 * A reward in words: "30 extra subscription days", "500 extra AI requests", "20% off a subscription", "₹200 off a subscription",
 * "14 days of Legal AI". A coupon whose kind (percent / amount) is not known is named without a value; a feature reward
 * without its feature is named generally — nothing is guessed.
 */
export function rewardText(
  t: TFunction,
  reward: { type: RewardType; value: number; discount_type?: CouponDiscountType | null; feature_key?: string | null },
  language: string | undefined,
): string {
  switch (reward.type) {
    case 'extra_days':
      return t('platformReferrals.rewardText.extra_days', { count: reward.value })
    case 'extra_ai':
      return t('platformReferrals.rewardText.extra_ai', { count: reward.value })
    case 'feature_access':
      return reward.feature_key
        ? t('platformReferrals.rewardText.feature_access', {
            count: reward.value,
            feature: t(`featureAccess.features.${reward.feature_key}`, { defaultValue: reward.feature_key }),
          })
        : t('platformReferrals.rewardText.feature_access_any', { count: reward.value })
    case 'discount_coupon':
      if (reward.discount_type === 'percent') return t('platformReferrals.rewardText.coupon_percent', { value: reward.value })
      if (reward.discount_type === 'fixed') return t('platformReferrals.rewardText.coupon_fixed', { amount: formatMoney(reward.value, COUPON_CURRENCY, language) })
      return t('platformReferrals.rewardText.coupon_any')
  }
}

/**
 * Copies text: the asynchronous clipboard when the browser allows it, otherwise a hidden text area and `execCommand`
 * (older browsers, plain-HTTP pages). Resolves to false when neither worked, so the page can ask the person to copy by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the fallback
  }
  if (typeof document === 'undefined') return false
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let done: boolean
  try {
    done = typeof document.execCommand === 'function' && document.execCommand('copy')
  } catch {
    done = false
  }
  area.remove()
  return done
}
