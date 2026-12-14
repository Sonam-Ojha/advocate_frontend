/**
 * Subscription and billing contracts (Phase 11, docs/SUBSCRIPTIONS.md; Phase 17, docs/SUBSCRIPTION_MANAGEMENT.md,
 * docs/PAYMENT_ARCHITECTURE.md, docs/BILLING_AND_INVOICES.md).
 * Mirrored in the app (`app/src/features/billing/types.ts`) — keep in sync.
 * Money is always in minor units (paise); dates are ISO 8601 strings. Phase 17 fields are optional so older
 * responses (and the Phase 11 fixtures) still type-check; the server always sends them.
 */
export type BillingCycle = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom'

/** Display order of the plan features (server keys; an unknown key from a newer server is shown after these). */
export const PLAN_FEATURES = [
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
export type PlanFeature = (typeof PLAN_FEATURES)[number]

/** Display order of the plan limits (server keys). */
export const PLAN_LIMITS = [
  'ai_daily_requests',
  'ai_monthly_requests',
  'ai_monthly_tokens',
  'active_cases',
  'clients',
  'storage_mb',
  'upload_mb',
  'chamber_members',
  'junior_advocates',
  'groups',
  'case_referrals_monthly',
] as const
export type PlanLimit = (typeof PLAN_LIMITS)[number]

/** Where an advocate stands right now (computed by the server on every request; Phase 17 adds the last five). */
export type AccessStatus =
  | 'complimentary'
  | 'trial'
  | 'active'
  | 'grace'
  | 'expired'
  | 'none'
  | 'free_launch'
  | 'cancelled'
  | 'suspended'
  | 'refunded'
  | 'pending_payment'

export interface PlanSummary {
  uuid: string
  code: string
  name: string
  billing_cycle: BillingCycle
}

/** `auth/me` → `subscription` and `billing/subscription` → `access`. */
export interface SubscriptionAccess {
  /** False while the Super Admin has not switched enforcement on: nobody is restricted. */
  enforced: boolean
  mode: 'full' | 'read_only'
  status: AccessStatus
  plan: PlanSummary | null
  features: PlanFeature[]
  /** null = no limit. */
  limits: Partial<Record<PlanLimit, number | null>>
  /** End of the trial / paid period; during free launch the date paid mode starts (if scheduled). */
  ends_at: string | null
  grace_ends_at: string | null
  days_left: number | null
  renewal_due: boolean
  /** `plan` = the plan whose entitlements the complimentary access gives (Phase 17; null = every feature). */
  complimentary: { type: 'lifetime' | 'temporary'; expires_at: string | null; plan?: { uuid: string; code: string; name: string } | null } | null
  // Phase 17.
  plan_version?: { uuid: string; version: number } | null
  subscription_status?: string | null
  cancel_at_period_end?: boolean
  /** A downgrade / plan change that starts at the period end. */
  scheduled_change?: { plan: { uuid: string; code: string; name: string } | null; at: string | null } | null
  /** Set while free launch is on; `paid_mode_starts_at` only once the Super Admin has scheduled paid mode. */
  free_launch?: { paid_mode_starts_at: string | null } | null
}

export interface BillingPlan {
  uuid: string
  code: string
  name: string
  description: string | null
  billing_cycle: BillingCycle
  duration_months: number
  price_minor: number
  discount_percent: number
  discount_minor: number
  tax_minor: number
  payable_minor: number
  currency: string
  features: PlanFeature[]
  limits: Partial<Record<PlanLimit, number | null>>
  is_active: boolean
  sort_order: number
  // Phase 17.
  status?: string | null
  visibility?: 'public' | 'invitation' | 'hidden' | string | null
  is_recommended?: boolean
  is_free?: boolean
  duration_unit?: 'months' | 'days'
  duration_days?: number | null
  fixed_discount_minor?: number
  promo_label?: string | null
  available_from?: string | null
  available_until?: string | null
  trial_eligible?: boolean
  trial_days?: number | null
  grace_days?: number | null
  renewal_mode?: string
}

/** `sandbox` = the development gateway: payments are simulated, no money moves. */
export interface PaymentsInfo {
  gateway: string
  available: boolean
  sandbox: boolean
}

export interface PlansResponse {
  plans: BillingPlan[]
  payments: PaymentsInfo
  trial_days: number
  grace_days: number
  // Phase 17: false while plans are hidden / purchases closed (free launch).
  plans_visible?: boolean
  purchases_enabled?: boolean
  free_launch?: boolean
}

export interface SubscriptionRecord {
  uuid: string
  status: string
  source: 'trial' | 'payment' | 'manual' | string
  plan: PlanSummary | null
  started_at: string | null
  current_period_start: string | null
  ends_at: string | null
  trial_started_at: string | null
  // Phase 17.
  plan_version?: { uuid: string; version: number } | null
  cancel_at_period_end?: boolean
  cancel_requested_at?: string | null
  cancelled_at?: string | null
  scheduled_change_at?: string | null
  suspended_at?: string | null
  status_changed_at?: string | null
}

export interface SubscriptionResponse {
  access: SubscriptionAccess | null
  subscription: SubscriptionRecord | null
  payments: PaymentsInfo
  grace_days: number
  reminder_days: number[]
}

/** Answer of the plan-change, cancel, trial and free-plan writes. */
export interface SubscriptionStateResponse {
  access: SubscriptionAccess | null
  subscription: SubscriptionRecord | null
}

export type PaymentStatus = 'created' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded' | 'partially_refunded'

export interface BillingPayment {
  uuid: string
  status: PaymentStatus
  purpose: 'new' | 'renewal' | string
  gateway: string
  plan: { code: string | null; name: string | null; billing_cycle: BillingCycle | null }
  base_minor: number
  discount_minor: number
  tax_minor: number
  amount_minor: number
  currency: string
  failure_code: string | null
  paid_at: string | null
  failed_at: string | null
  created_at: string | null
  invoice: { uuid: string; number: string } | null
  // Phase 17.
  coupon?: { code: string; discount_minor: number } | null
  credit_minor?: number
  refunded_minor?: number
  refund_status?: 'none' | 'partial' | 'full'
  cancelled_at?: string | null
  /** Not paid yet: the advocate may cancel it. */
  can_cancel?: boolean
}

export interface CheckoutResponse {
  payment: BillingPayment
  /** Public values for the gateway's checkout (never a secret). */
  checkout: Record<string, unknown>
  /** Phase 17: true when the same `request_id` returned the payment already started (HTTP 200 instead of 201). */
  reused?: boolean
}

export interface CheckoutInput {
  plan: string
  /** Idempotency key: one per attempt, sent again on a retry of the same attempt. */
  request_id: string
  coupon?: string | null
}

export interface PaymentResponse {
  payment: BillingPayment
  access: SubscriptionAccess | null
}

export interface SimulateResponse extends PaymentResponse {
  outcome: string
}

/** Price breakdown fixed by the server (PlanCatalog::quote). */
export interface PriceQuote {
  base_minor: number
  /** Plan discount (percentage + fixed). */
  discount_minor: number
  /** Coupon discount. */
  extra_discount_minor: number
  /** Unused part of the running period (upgrade proration). */
  credit_minor: number
  net_minor: number
  tax_minor: number
  payable_minor: number
  currency: string
}

export type PlanChangeKind = 'new' | 'renewal' | 'upgrade' | 'downgrade'

/** `POST billing/plan-change/preview`. */
export interface PlanChangePreview {
  kind: PlanChangeKind
  effective: 'immediate' | 'period_end'
  effective_at: string | null
  is_free: boolean
  credit_minor: number
  quote: PriceQuote
  /** Why the plan cannot be taken now (a code), or null. */
  refusal: string | null
  plan: BillingPlan
  version: { uuid: string; version: number }
}

/** `POST billing/quote`. */
export interface QuoteResponse {
  plan: { uuid: string; code: string; name: string }
  kind: PlanChangeKind
  is_free: boolean
  coupon: { code: string; type: string; value: number; discount_minor: number } | null
  quote: PriceQuote
}

export interface PlanInvitation {
  uuid: string
  expires_at: string | null
  plan: BillingPlan
}

export interface UsageEntry {
  used: number | null
  /** null = unlimited. */
  limit: number | null
  remaining: number | null
}

/** `GET billing/usage` (counts only). */
export interface UsageResponse {
  usage: Partial<Record<PlanLimit, UsageEntry>> & Record<string, UsageEntry>
  features: string[]
  status: AccessStatus
  enforced: boolean
}

export type RefundStatus = 'pending' | 'succeeded' | 'failed' | string

export interface BillingRefund {
  uuid: string
  type: 'full' | 'partial' | string
  status: RefundStatus
  amount_minor: number
  currency: string
  credit_note_number: string | null
  requested_at: string | null
  succeeded_at: string | null
  payment: { uuid: string; invoice: string | null }
}

export interface CreditNote {
  uuid: string
  number: string | null
  type: string
  amount_minor: number
  currency: string
  status: string
  succeeded_at: string | null
}

export interface BillingInvoice {
  uuid: string
  number: string
  billed_name: string
  plan_name: string
  billing_cycle: BillingCycle | null
  base_minor: number
  discount_minor: number
  tax_minor: number
  amount_minor: number
  currency: string
  period_start: string
  period_end: string
  issued_at: string
  seller: { name: string; address: string | null; tax_id: string | null; state?: string | null; gstin?: string | null }
  // Phase 17 (docs/BILLING_AND_INVOICES.md).
  title?: 'tax_invoice' | 'invoice_receipt'
  /** False = a payment receipt, not a GST tax invoice. */
  is_tax_invoice?: boolean
  coupon_code?: string | null
  tax_label?: string | null
  tax_percent?: number | null
  payment_status?: PaymentStatus | null
  transaction_reference?: string | null
  credit_notes?: CreditNote[]
}
