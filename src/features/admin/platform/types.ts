/**
 * Phase 16 module group B (web-only): feature control, the complimentary access list and the AI management additions.
 * Contracts: docs/FEATURE_CONTROL.md, docs/COMPLIMENTARY_ACCESS.md, docs/AI_MANAGEMENT.md.
 */

/** Features the server enforces, so the console may switch them (`FeatureGate::CONTROLLABLE`). */
export const CONTROLLABLE_FEATURES = ['ai_assistant', 'billing', 'network', 'court_tracker', 'messaging', 'community'] as const

export type FeatureOverrideScope = 'user' | 'role' | 'plan'
export const OVERRIDE_SCOPES: FeatureOverrideScope[] = ['user', 'role', 'plan']

/** One row of `GET /admin/features`. */
export interface AdminFeature {
  key: string
  name: string
  controllable: boolean
  env_default: boolean
  /** Saved global state; null = the `.env` default applies. */
  setting: boolean | null
  enabled: boolean
  source: 'default' | 'global'
  requires_verification: boolean
  /** Phase 18 (D8): beta = on only for accounts with a user override; coming-soon labels shown where the feature is off. */
  beta: boolean
  coming_soon_en: string | null
  coming_soon_hi: string | null
  overrides: Record<FeatureOverrideScope, { total: number; active: number }>
  updated_at: string | null
  updated_by: { uuid: string; name: string } | null
}

export type FeatureOverrideTarget =
  | { type: 'user'; uuid: string; name: string; email: string | null; roles: string[] }
  | { type: 'role'; role: 'advocate' | 'client' }
  | { type: 'plan'; uuid: string; code: string; name: string }

export interface AdminFeatureOverride {
  uuid: string
  feature: string
  scope: FeatureOverrideScope
  /** null when the account or plan no longer exists. */
  target: FeatureOverrideTarget | null
  enabled: boolean
  active: boolean
  reason: string
  expires_at: string | null
  created_by: { uuid: string; name: string } | null
  created_at: string | null
  updated_at: string | null
}

export interface AdminFeatureChange {
  uuid: string
  feature: string
  change: 'setting' | 'override_added' | 'override_updated' | 'override_removed'
  scope: FeatureOverrideScope | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  reason: string
  admin: { uuid: string; name: string } | null
  created_at: string | null
}

export interface AdminFeaturePreview {
  user: { uuid: string; name: string; roles: string[] }
  features: { key: string; name: string; enabled: boolean; reason: 'disabled' | 'restricted' | 'verification_required' | null; source: string }[]
}

export interface FeatureSettingInput {
  enabled?: boolean | null
  requires_verification?: boolean
  reason: string
}

export interface FeatureOverrideInput {
  scope: FeatureOverrideScope
  target: string
  enabled: boolean
  reason: string
  expires_at?: string
}

/** One account picked through the console search (`GET /admin/search`, advocates and clients only). */
export interface PickedAccount {
  uuid: string
  name: string
  /** `id`: pasted account ID, not looked up (the server checks it). */
  type: 'advocate' | 'client' | 'id'
  subtitle: string | null
}

// ── Complimentary access list ──

export const COMPLIMENTARY_STATUSES = ['active', 'scheduled', 'expired', 'revoked'] as const
export type ComplimentaryStatus = (typeof COMPLIMENTARY_STATUSES)[number]

export interface ComplimentaryRow {
  uuid: string
  type: 'lifetime' | 'temporary'
  status: ComplimentaryStatus
  starts_at: string
  expires_at: string | null
  days_left: number | null
  reason: string
  granted_by: { uuid: string; name: string } | null
  revoked_at: string | null
  revoked_by: { uuid: string; name: string } | null
  revoke_reason: string | null
  created_at: string | null
  advocate: { uuid: string; name: string; email: string | null; phone: string | null; status: string | null } | null
  /** Phase 17 D5 (when the list sends it): the plan whose entitlements apply; null = every feature. */
  plan?: { uuid: string; code: string; name: string } | null
}

export interface ComplimentaryStats {
  active: number
  advocates: number
  lifetime: number
  temporary: number
  expiring_7_days: number
  expiring_30_days: number
  scheduled: number
  expired: number
  revoked: number
}

export interface ComplimentaryFilters {
  search?: string
  status?: string
  type?: string
  expiring_within?: string
  page?: number
}

// ── AI management additions ──

export type AiHealthStatus = 'idle' | 'ok' | 'degraded' | 'failing'

export interface AiProviderHealth {
  provider: string
  label: string
  enabled: boolean
  usable: boolean
  external: boolean
  in_chain: boolean
  status: AiHealthStatus
  calls: number
  succeeded: number
  failed: number
  failure_rate: number
  avg_latency_ms: number | null
  max_latency_ms: number | null
  last_success_at: string | null
  last_error_at: string | null
  last_error_code: string | null
  errors: { error_code: string; total: number }[]
  last_tested_at: string | null
  last_test_status: string | null
  last_test_error: string | null
}

export interface AiHealthReport {
  range: { from: string; to: string; timezone: string }
  thresholds: { degraded: number; failing: number; min_calls: number }
  providers: AiProviderHealth[]
}

export const AI_PROFILE_LIMITS = ['daily_request_limit', 'monthly_request_limit', 'daily_token_limit', 'monthly_token_limit'] as const
export type AiProfileLimit = (typeof AI_PROFILE_LIMITS)[number]

export interface AiComplimentaryLimits extends Record<AiProfileLimit, number | null> {
  enabled: boolean
  saved: boolean
  platform_defaults: Record<AiProfileLimit, number | null>
  updated_at: string | null
}

export interface AiUsageWindow {
  requests: number
  request_limit: number | null
  tokens: number
  token_limit: number | null
  remaining_requests: number | null
  remaining_tokens: number | null
  extra_requests: number
  extra_tokens: number
  resets_at: string
}

export interface AiUsageAdjustment {
  uuid: string
  period: 'day' | 'month'
  period_key: string
  in_force: boolean
  extra_requests: number
  extra_tokens: number
  reason: string
  created_by: { uuid: string; name: string } | null
  created_at: string | null
  cancelled_at: string | null
  cancelled_by: { uuid: string; name: string } | null
  cancel_reason: string | null
}

export interface AdminAiUserUsageDetail {
  user: { uuid: string; name: string; email: string | null }
  range: { from: string; to: string; timezone: string }
  current: { daily: AiUsageWindow; monthly: AiUsageWindow }
  pending: number
  by_day: { date: string; requests: number; attempts: number; failed: number; total_tokens: number }[]
  adjustments: AiUsageAdjustment[]
}

export interface AiAdjustmentInput {
  period: 'day' | 'month'
  extra_requests?: number
  extra_tokens?: number
  reason: string
}
