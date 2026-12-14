import type {
  CouponDiscountType,
  PlatformReferralStatus,
  QualificationRule,
  ReferralRewardItem,
  RewardType,
} from '@/features/referrals/types'

export type { CouponDiscountType, PlatformReferralStatus, QualificationRule, RewardType }

/** Abuse checks the server records on a rejected referral (`ReferralRules::reasons()`). */
export const REJECTION_REASONS = [
  'self_referral',
  'same_phone',
  'same_email',
  'phone_already_referred',
  'phone_used_before',
  'role_not_eligible',
  'referrer_limit',
  'campaign_limit',
] as const

export const QUALIFICATION_RULES: QualificationRule[] = ['verified_phone_and_cases', 'first_payment']
export const REFEREE_ROLES = ['advocate', 'client'] as const
export type RefereeRole = (typeof REFEREE_ROLES)[number]

/** `GET /admin/referrals/settings` (program settings + the choices the server accepts). */
export interface ReferralProgramSettings {
  enabled: boolean
  /** Enabled and inside its dates right now. */
  open: boolean
  referrer_reward_type: RewardType | null
  referrer_reward_value: number
  referee_reward_type: RewardType | null
  referee_reward_value: number
  reward_feature_key: string | null
  coupon_discount_type: CouponDiscountType
  qualification_rule: QualificationRule
  qualification_min_cases: number
  eligible_referee_roles: RefereeRole[]
  reward_expiry_days: number
  max_rewards_per_referrer: number | null
  starts_at: string | null
  ends_at: string | null
  updated_at: string | null
  options?: {
    reward_types: RewardType[]
    qualification_rules: QualificationRule[]
    roles: RefereeRole[]
    coupon_discount_types: CouponDiscountType[]
  }
}

/** `PUT /admin/referrals/settings` (re-auth). */
export interface ReferralSettingsInput {
  enabled: boolean
  referrer_reward_type: RewardType | null
  referrer_reward_value: number | null
  referee_reward_type: RewardType | null
  referee_reward_value: number | null
  reward_feature_key: string | null
  coupon_discount_type: CouponDiscountType
  qualification_rule: QualificationRule
  qualification_min_cases: number
  eligible_referee_roles: RefereeRole[]
  reward_expiry_days: number
  max_rewards_per_referrer: number | null
  starts_at: string | null
  ends_at: string | null
  reason?: string
}

export interface ReferralCampaign {
  uuid: string
  name: string
  starts_at: string
  ends_at: string | null
  max_rewarded_referrals: number | null
  is_active: boolean
  running: boolean
  counts: { registrations: number; qualified: number } | null
}

export interface ReferralCampaignInput {
  name: string
  starts_at: string
  ends_at: string | null
  max_rewarded_referrals: number | null
  is_active: boolean
}

/** A person in the console: masked name ("First L."), never a phone number or email. */
export interface MaskedPerson {
  uuid: string | null
  name: string
  role: 'advocate' | 'client' | null
}

/** `GET /admin/referrals` item. */
export interface AdminReferral {
  uuid: string
  referrer: MaskedPerson | null
  referee: MaskedPerson | null
  code: string
  campaign: { uuid: string; name: string } | null
  status: PlatformReferralStatus
  rejection_reason: string | null
  registered_at: string | null
  qualified_at: string | null
  rewarded_at: string | null
  rejected_at: string | null
  last_checked_at: string | null
  rewards: ReferralRewardItem[] | null
}

/** `GET /admin/referrals/rewards` item (no coupon code; who got it, the revoke reason and whether the benefit was taken back). */
export interface AdminReward extends ReferralRewardItem {
  user?: MaskedPerson | null
  revoke_reason?: string | null
  /** After a revoke: false when what was given could not be taken back (extra days already added). */
  benefit_reversed?: boolean | null
}

/** `GET /admin/referrals/analytics?from=&to=` (platform timezone days). */
export interface ReferralAnalyticsReport {
  from: string
  to: string
  timezone: string
  totals: {
    registrations: number
    qualified: number
    rewarded: number
    rejected: number
    conversion_percent: number | null
    rewards_granted: number
  }
  cohort_status: Partial<Record<PlatformReferralStatus, number>>
  rejection_reasons: Record<string, number>
  rewards: { type: RewardType; status: string; count: number; value: number }[]
  top_referrers: { user: { uuid: string; name: string } | null; registrations: number; qualified: number }[]
  by_campaign: { campaign: { uuid: string; name: string } | null; registrations: number; qualified: number; rewarded: number }[]
  by_day: { date: string; registrations: number; qualified: number }[]
}

export interface AdminReferralFilters {
  status?: string
  reason?: string
  campaign?: string
  from?: string
  to?: string
}
