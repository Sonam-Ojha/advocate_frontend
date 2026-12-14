import type { AdminPerson } from '@/features/billing/adminTypes'
import type { SubscriptionAccess } from '@/features/billing/types'

/**
 * Phase 17 group A contracts of the Super Admin subscription pages (docs/SUBSCRIPTION_MANAGEMENT.md; web only).
 * Money is integer minor units (paise); dates are ISO 8601 strings. Feature and limit keys mirror the backend
 * `PlanFeature` / `PlanLimit` enums; `null` as a limit means unlimited.
 */
export const SUBSCRIPTION_FEATURES = [
  'ai_assistant',
  'legal_ai',
  'chambers',
  'networking',
  'finance',
  'community',
  'court_tracker',
  'groups',
  'case_referrals',
  'finance_reports',
  'advanced_analytics',
  'legal_knowledge',
] as const
export type SubscriptionFeature = (typeof SUBSCRIPTION_FEATURES)[number]

export const SUBSCRIPTION_LIMITS = [
  'active_cases',
  'clients',
  'storage_mb',
  'upload_mb',
  'ai_daily_requests',
  'ai_monthly_requests',
  'ai_monthly_tokens',
  'chamber_members',
  'junior_advocates',
  'groups',
  'case_referrals_monthly',
] as const
export type SubscriptionLimit = (typeof SUBSCRIPTION_LIMITS)[number]

export const PLAN_STATUSES = ['draft', 'active', 'inactive', 'archived'] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

export const PLAN_VISIBILITIES = ['public', 'invitation', 'hidden'] as const
export type PlanVisibility = (typeof PLAN_VISIBILITIES)[number]

export type PlanCycle = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom'
export type DurationUnit = 'months' | 'days'

/** `null` = unlimited; a missing key is unlimited too. */
export type LimitValues = Partial<Record<string, number | null>>

/** `GET /admin/plans` item (BillingPresenter::plan with the admin fields). */
export interface AdminSubscriptionPlan {
  uuid: string
  code: string
  name: string
  name_hi: string | null
  description: string | null
  description_hi: string | null
  billing_cycle: PlanCycle
  duration_months: number
  duration_unit: DurationUnit
  duration_days: number | null
  price_minor: number
  discount_percent: number
  /** Total plan discount (percent + fixed). */
  discount_minor: number
  /** The fixed part of the discount. */
  fixed_discount_minor: number
  tax_minor: number
  payable_minor: number
  currency: string
  features: string[]
  limits: LimitValues
  is_active: boolean
  sort_order: number
  status: PlanStatus
  visibility: PlanVisibility
  is_recommended: boolean
  is_free: boolean
  promo_label: string | null
  available_from: string | null
  available_until: string | null
  trial_eligible: boolean
  trial_days: number | null
  grace_days: number | null
  renewal_mode: string
  subscribers: number
  archived_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface PlanListOptions {
  billing_cycles: { key: PlanCycle; months: number }[]
  duration_units: DurationUnit[]
  statuses: PlanStatus[]
  visibilities: PlanVisibility[]
  features: string[]
  limits: string[]
  renewal_modes: string[]
  currency: string
}

export interface PlanList {
  plans: AdminSubscriptionPlan[]
  options: PlanListOptions
}

/** One set of terms a subscriber holds (`subscription_plan_versions`). */
export interface PlanVersion {
  uuid: string
  version: number
  billing_cycle: PlanCycle
  duration_unit: DurationUnit
  duration_months: number
  duration_days: number | null
  price_minor: number
  discount_percent: number
  fixed_discount_minor: number | null
  net_minor: number
  currency: string
  features: string[]
  limits: LimitValues
  grace_days: number | null
  created_at: string | null
  subscribers?: number
}

export interface PlanQuote {
  base_minor: number
  discount_minor: number
  extra_discount_minor: number
  credit_minor: number
  net_minor: number
  tax_minor: number
  payable_minor: number
  currency: string
}

/** `GET /admin/plans/{plan}` and the answer of every plan write. */
export interface PlanDetail {
  plan: AdminSubscriptionPlan
  current_version: PlanVersion | null
  quote: PlanQuote | null
  versions: PlanVersion[]
  /** Valid invitations of an invitation-only plan. */
  invitations: number
}

export interface PlanInvitation {
  uuid: string
  user: AdminPerson | null
  plan: { uuid: string; code: string } | null
  valid: boolean
  expires_at: string | null
  revoked_at: string | null
  created_at: string | null
}

/** Plan create / edit body (`POST /admin/plans`, `PATCH /admin/plans/{plan}`). */
export interface PlanPayload {
  code?: string
  name: string
  name_hi: string | null
  description: string | null
  description_hi: string | null
  duration_unit: DurationUnit
  billing_cycle?: PlanCycle
  duration_months?: number
  duration_days?: number
  price_minor: number
  discount_percent: number
  discount_minor: number
  visibility: PlanVisibility
  sort_order: number
  is_recommended: boolean
  promo_label: string | null
  available_from: string | null
  available_until: string | null
  trial_eligible: boolean
  trial_days: number | null
  grace_days: number | null
  renewal_mode: 'manual'
  features: string[]
  limits: Record<string, number | null>
}

export const SUBSCRIPTION_STATUSES = ['trial', 'active', 'pending_payment', 'grace', 'expired', 'cancelled', 'suspended', 'refunded'] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

export const SUBSCRIPTION_SOURCES = ['trial', 'payment', 'manual', 'free'] as const
export type SubscriptionSource = (typeof SUBSCRIPTION_SOURCES)[number]

/** BillingPresenter::subscription (Phase 17 fields included). */
export interface AdminSubscriptionRecord {
  uuid: string
  status: SubscriptionStatus
  source: SubscriptionSource
  plan: { uuid: string; code: string; name: string; billing_cycle: PlanCycle } | null
  started_at: string | null
  current_period_start: string | null
  ends_at: string | null
  trial_started_at: string | null
  plan_version: { uuid: string; version: number } | null
  cancel_at_period_end: boolean
  cancel_requested_at: string | null
  cancelled_at: string | null
  scheduled_change_at: string | null
  suspended_at: string | null
  status_changed_at: string | null
}

export interface AdminSubscriptionRow extends AdminSubscriptionRecord {
  user: AdminPerson | null
  days_left: number | null
}

export interface SubscriptionEvent {
  uuid: string
  from_status: SubscriptionStatus | null
  to_status: SubscriptionStatus
  /** A lifecycle reason code (`SubscriptionLifecycle::*`), translated by the client. */
  reason: string | null
  actor_type: 'system' | 'user' | 'admin' | string
  actor: { uuid: string; name: string } | null
  plan_version: { uuid: string; version: number } | null
  created_at: string | null
}

export interface AdminSubscriptionDetail {
  user: AdminPerson | null
  access: (SubscriptionAccess & { plan_version?: { uuid: string; version: number } | null }) | null
  subscription: AdminSubscriptionRecord
  scheduled_change: { plan: { uuid: string; code: string; name: string } | null; version: number; at: string | null } | null
  events: SubscriptionEvent[]
}

export interface SubscriptionFilters {
  search?: string
  status?: string
  plan?: string
  source?: string
  expiring_within?: string
  days?: string
  page?: number
  per_page?: number
}

export type ProrationPolicy = 'none' | 'credit_unused'

/** `GET /admin/subscription-settings`. */
export interface SubscriptionSettings {
  free_launch_enabled: boolean
  free_launch_active: boolean
  /** An empty feature list means every feature. */
  free_launch_entitlements: { features: string[]; limits: LimitValues | [] }
  plans_visible: boolean
  purchases_enabled: boolean
  paid_mode_starts_at: string | null
  paid_mode_notice_days: number[]
  free_launch_ended_at: string | null
  proration_policy: ProrationPolicy
  enforcement_enabled: boolean
  trial_enabled: boolean
  trial_days: number
  grace_days: number
  timezone: string
  updated_at: string | null
  options: { features: string[]; limits: string[]; proration_policies: ProrationPolicy[] }
}

export interface SubscriptionSettingsInput {
  free_launch_enabled?: boolean
  free_launch_entitlements?: { features: string[]; limits: Record<string, number | null> }
  plans_visible?: boolean
  purchases_enabled?: boolean
  paid_mode_notice_days?: number[]
  proration_policy?: ProrationPolicy
}
