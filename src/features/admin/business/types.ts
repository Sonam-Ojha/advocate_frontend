/**
 * Phase 17 (group D1) Super Admin business analytics: the exact shapes of `GET /admin/analytics/growth|engagement`
 * (docs/BUSINESS_ANALYTICS.md). Aggregates only.
 */
export interface AnalyticsRange {
  from: string
  to: string
  timezone: string
  days: number
}

export const ANALYTICS_ROLES = ['advocate', 'client'] as const
export const VERIFICATION_FILTERS = ['unverified', 'pending', 'verified'] as const

/** Filters of the growth and engagement reports (empty strings are left out of the query). */
export interface UserFilters {
  from: string
  to: string
  role?: string
  state?: string
  plan?: string
  verification?: string
}

// ── User growth (GET /admin/analytics/growth) ──

export interface GrowthDay {
  date: string
  advocates: number
  clients: number
  total: number
}

export interface GrowthMonth {
  month: string
  advocates: number
  clients: number
  total: number
}

export interface StateRow {
  /** Display name; null for the merged `other` row. */
  state: string | null
  key: string
  advocates: number
  new_in_range: number | null
  merged_groups: number | null
}

export type ByState =
  | { status: 'ready'; min_group_size: number; items: StateRow[]; not_given: number }
  | { status: 'unavailable'; reason: string; items: StateRow[] }

export interface GrowthReport {
  range: AnalyticsRange
  filters: { role: string | null; state: string | null; district: null; plan: string | null; verification: string | null }
  label: 'actual'
  totals: {
    registered: number
    advocates: number
    clients: number
    verified_advocates: number
    verification_as_of: 'now'
    new_registrations: number
    new_advocates: number
    new_clients: number
    previous_period_registrations: number
    growth_rate_percent: number | null
  }
  by_day: GrowthDay[]
  by_month: GrowthMonth[]
  conversion: {
    registered: number
    activated: number
    activation_rate_percent: number | null
    advocates_registered: number
    advocates_paid: number
    paid_conversion_rate_percent: number | null
  }
  by_state: ByState
  by_district: { status: 'unavailable'; reason: string; message: string }
}

// ── Engagement (GET /admin/analytics/engagement) ──

export const PLATFORMS = ['web', 'android', 'ios', 'api'] as const
export type UsagePlatform = (typeof PLATFORMS)[number]

export interface CohortPoint {
  week: number
  active_users: number | null
  percent: number | null
}

export interface Cohort {
  week_start: string
  /** Null when the cohort is smaller than the minimum group size (suppressed). */
  users: number | null
  suppressed: boolean
  weeks: CohortPoint[]
}

export interface EngagementReport {
  range: AnalyticsRange
  filters: GrowthReport['filters']
  label: 'actual'
  active_users: number
  dau: number
  wau: number
  mau: number
  as_of: string
  average_dau: number
  stickiness_percent: number | null
  returning_users: number
  new_active_users: number
  by_platform: { platform: UsagePlatform; active_users: number }[]
  by_day: { date: string; active_users: number }[]
  retention: { period: 'week'; week_starts_on: 'monday'; min_group_size: number; cohorts: Cohort[] }
  onboarding: { registered: number; completed: number; dismissed: number; completion_rate_percent: number | null }
  tracking: { retention_days: number }
}

/** `GET /admin/analytics/export?report=…` */
export type AnalyticsExportReport = 'growth' | 'engagement'
