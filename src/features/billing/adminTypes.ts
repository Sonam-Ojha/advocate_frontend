import type { AccessStatus, BillingCycle, BillingPayment, BillingPlan, PaymentsInfo, PlanFeature, PlanLimit, SubscriptionAccess, SubscriptionRecord } from './types'

/** Super Admin billing contracts (Phase 11; web only — the app has no admin screens). */
export interface AdminBillingPlan extends BillingPlan {
  name_hi: string | null
  description_hi: string | null
  subscribers: number
  created_at: string | null
  updated_at: string | null
}

export interface AdminPlanOptions {
  billing_cycles: { key: BillingCycle; months: number }[]
  features: PlanFeature[]
  limits: PlanLimit[]
  currency: string
}

export interface AdminPlanInput {
  code?: string
  name: string
  name_hi: string | null
  description: string | null
  description_hi: string | null
  billing_cycle: BillingCycle
  duration_months: number | null
  price_minor: number
  discount_percent: number
  features: PlanFeature[]
  limits: Partial<Record<PlanLimit, number | null>>
  sort_order: number
}

export interface AdminBillingSettings {
  saved: boolean
  enforcement_enabled: boolean
  trial_enabled: boolean
  trial_days: number
  grace_days: number
  reminder_days: number[]
  currency: string
  timezone: string
  tax_percent: number
  updated_at: string | null
}

export type AdminBillingSettingsInput = Pick<AdminBillingSettings, 'enforcement_enabled' | 'trial_enabled' | 'trial_days' | 'grace_days' | 'reminder_days'>

/** Account-level details only: never practice data. */
export interface AdminPerson {
  uuid: string
  name: string
  email: string | null
  phone: string | null
  status: string | null
}

export const SUBSCRIBER_STATUSES = ['complimentary_lifetime', 'complimentary_temporary', 'trial', 'active', 'grace', 'expired', 'none'] as const
export type SubscriberStatus = (typeof SUBSCRIBER_STATUSES)[number]

export interface AdminBillingOverview {
  counts: Record<SubscriberStatus | 'advocates' | 'subscriptions', number>
  upcoming_days: number
  upcoming: { user: AdminPerson | null; status: AccessStatus; plan: string | null; ends_at: string; days_left: number }[]
  revenue: {
    currency: string
    total_minor: number
    this_month_minor: number
    paid_payments: number
    failed_payments: number
    by_month: { month: string; amount_minor: number; payments: number }[]
  }
  settings: AdminBillingSettings
  payments: PaymentsInfo & { configured: string }
}

export interface AdminSubscriber extends AdminPerson {
  access: SubscriptionAccess | null
}

export interface AdminComplimentary {
  uuid: string
  type: 'lifetime' | 'temporary'
  current: boolean
  revoked: boolean
  starts_at: string
  expires_at: string | null
  reason: string
  granted_by: { uuid: string; name: string } | null
  revoked_at: string | null
  revoked_by: { uuid: string; name: string } | null
  revoke_reason: string | null
  created_at: string | null
  /** Phase 17 D5: the plan whose entitlements apply; null = every feature without limits. */
  plan?: { uuid: string; code: string; name: string } | null
  /** Set on the server (the Owner Admin's own advocate access): shown, never changed from the console. */
  system?: boolean
}

export interface AdminAuditEntry {
  uuid: string
  type: string
  properties: Record<string, unknown>
  created_at: string | null
  user: { uuid: string; name: string } | null
  actor: { uuid: string; name: string } | null
}

export const AUDIT_TYPES = [
  'plan_created',
  'plan_updated',
  'plan_activated',
  'plan_deactivated',
  'settings_updated',
  'trial_started',
  'subscription_activated',
  'subscription_extended',
  'complimentary_granted',
  'complimentary_extended',
  'complimentary_changed',
  'complimentary_reactivated',
  'complimentary_revoked',
  'payment_created',
  'payment_succeeded',
  'payment_failed',
  'data_exported',
] as const

export interface AdminSubscriberDetail {
  user: AdminPerson
  access: SubscriptionAccess | null
  subscription: SubscriptionRecord | null
  complimentary: AdminComplimentary[]
  payments: BillingPayment[]
  audit: AdminAuditEntry[]
}

export type AdminPayment = BillingPayment & { user: AdminPerson | null }

export interface ComplimentaryInput {
  type: 'lifetime' | 'temporary'
  expires_at?: string
  reason: string
  /** Phase 17 D5: a plan uuid, `null` = every feature without limits; left out = keep (change) / every feature (grant). */
  plan?: string | null
}
