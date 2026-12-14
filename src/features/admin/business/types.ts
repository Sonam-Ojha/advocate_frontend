/**
 * Phase 17 (group D1) Super Admin business analytics: the exact shapes of `GET /admin/analytics/*` and `/admin/expenses*`
 * (docs/BUSINESS_ANALYTICS.md, docs/AI_COST_MANAGEMENT.md). Aggregates only; money is integer minor units of `currency`.
 */
import type { Paginated } from '@/features/practice/types'

export interface AnalyticsRange {
  from: string
  to: string
  timezone: string
  days: number
}

/** `actual` = counted from rows; `estimated` = derived from admin-entered rates; `recorded` = typed by an admin. */
export type AnalyticsLabel = 'actual' | 'estimated' | 'recorded'

export const ANALYTICS_ROLES = ['advocate', 'client'] as const
export type AnalyticsRole = (typeof ANALYTICS_ROLES)[number]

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

export interface FeatureFilters {
  from: string
  to: string
  role?: string
  plan?: string
  feature?: string
}

export interface AiCostFilters {
  from: string
  to: string
  provider?: string
  plan?: string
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

// ── Feature usage (GET /admin/analytics/features) ──

export const USAGE_FEATURES = [
  'cases',
  'clients',
  'hearings',
  'documents',
  'ai_assistant',
  'legal_knowledge',
  'court_tracker',
  'chat',
  'groups',
  'community',
  'network',
  'case_referrals',
  'finance',
  'dashboard_customization',
  'search',
] as const
export type UsageFeature = (typeof USAGE_FEATURES)[number]

export interface FeatureRow {
  feature: string
  /** Translated by the server (Accept-Language). */
  label: string
  events: number
  user_days: number
  users: number
  adoption_percent: number | null
  events_per_user: number | null
}

export interface FeatureReport {
  range: AnalyticsRange
  filters: { role: string | null; plan: string | null; feature: string | null }
  label: 'actual'
  active_users: number
  features: FeatureRow[]
  most_used: string[]
  least_used: string[]
  by_day: { date: string; events: number; users: number }[]
  /** `plan` null = no paid plan; `other` = plans below the minimum group size, merged. */
  by_plan: { plan: string | null; users: number; events: number }[]
  engagement: {
    feature_users: number
    features_per_user: number | null
    active_days_per_active_user: number | null
    events_per_active_user: number | null
  }
  tracking: { retention_days: number }
}

// ── AI usage and cost (GET /admin/analytics/ai-cost, …/rates) ──

export interface AiCostProviderRow {
  provider: string
  label: string
  requests: number
  succeeded: number
  failed: number
  input_tokens: number
  output_tokens: number
  token_cost_minor: number
  infrastructure_minor: number
  estimated_minor: number
  per_request_minor: number | null
  unpriced_requests: number
  cost_status: 'estimated' | 'not_configured'
}

export interface AiCostModelRow {
  provider: string
  model: string | null
  requests: number
  input_tokens: number
  output_tokens: number
  token_cost_minor: number
  priced: boolean
}

export interface AiCostDay {
  date: string
  requests: number
  input_tokens: number
  output_tokens: number
  token_cost_minor: number
  infrastructure_minor: number
  estimated_minor: number
}

export interface AiCostMonth extends Omit<AiCostDay, 'date'> {
  month: string
}

export interface AiReportedCost {
  label: 'reported'
  currency: string | null
  cost_source: string | null
  requests: number
  /** Major units of `currency`, exactly as recorded with each call. */
  amount: number
}

export interface AiCostReport {
  range: AnalyticsRange
  filters: { provider: string | null; plan: string | null }
  label: 'estimated'
  currency: string
  totals: {
    requests: number
    succeeded: number
    failed: number
    conversation_turns: number
    input_tokens: number
    output_tokens: number
    unpriced_requests: number
  }
  estimated: {
    label: 'estimated'
    currency: string
    token_cost_minor: number
    infrastructure_minor: number
    total_minor: number
    /** Fractional minor units (4 decimals). */
    per_request_minor: number | null
    per_day_minor: number
    paying_users: number
    per_paying_user_minor: number | null
  }
  reported: AiReportedCost[]
  by_provider: AiCostProviderRow[]
  by_model: AiCostModelRow[]
  by_day: AiCostDay[]
  by_month: AiCostMonth[]
  by_plan: { plan: string | null; requests: number; input_tokens: number; output_tokens: number; estimated_minor: number }[]
  thresholds: {
    daily_threshold_minor: number | null
    monthly_threshold_minor: number | null
    days_over: string[]
    months_over: string[]
  }
}

export interface AiModelPrice {
  uuid: string
  provider: string
  model: string | null
  input_minor_per_million: number
  output_minor_per_million: number
  currency: string
  effective_from: string
  effective_until: string | null
  notes: string | null
  created_at: string | null
}

export interface AiInfrastructureCost {
  uuid: string
  provider: string
  label: string
  monthly_amount_minor: number
  currency: string
  effective_from: string
  effective_until: string | null
  notes: string | null
  created_at: string | null
}

export interface AiCostSettings {
  daily_threshold_minor: number | null
  monthly_threshold_minor: number | null
}

export interface AiCostRates {
  currency: string
  providers: string[]
  prices: AiModelPrice[]
  infrastructure: AiInfrastructureCost[]
  settings: AiCostSettings
}

// ── Business expenses (/admin/expenses) ──

export const EXPENSE_CATEGORIES = [
  'hosting',
  'database',
  'storage',
  'ai_providers',
  'sms',
  'email',
  'whatsapp',
  'payment_gateway_fees',
  'software_subscriptions',
  'marketing',
  'other',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]
export type ExpenseStatusFilter = 'active' | 'voided' | 'all'

export interface AdminPersonRef {
  uuid: string
  name: string
}

export interface BusinessExpense {
  uuid: string
  category: string
  category_label: string
  amount_minor: number
  currency: string
  spent_on: string
  vendor: string | null
  reference: string | null
  notes: string | null
  created_by: AdminPersonRef | null
  created_at: string | null
  voided: boolean
  voided_at: string | null
  voided_by: AdminPersonRef | null
  void_reason: string | null
  /** uuid of the voided entry this one corrects. */
  replaces: string | null
  label: 'recorded'
}

export interface ExpenseFilters {
  from: string
  to: string
  category?: string
  status?: ExpenseStatusFilter
  search?: string
  page?: number
}

export type ExpenseList = Paginated<BusinessExpense> & { categories: { value: string; label: string }[]; currency: string }

export interface ExpenseSummary {
  range: AnalyticsRange
  label: 'recorded'
  currency: string
  total_minor: number
  by_category: { category: string; label: string; total_minor: number }[]
  by_month: { month: string; total_minor: number; entries: number; by_category: Record<string, number> }[]
  other_currencies: { currency: string; total_minor: number; entries: number }[]
}

/** Body of POST /admin/expenses (and of …/replace with `reason`). */
export interface ExpenseInput {
  category: string
  amount_minor: number
  spent_on: string
  vendor?: string
  reference?: string
  notes?: string
  reason?: string
}

// ── Profitability (GET /admin/analytics/profitability) ──

export interface ProfitMonth {
  month: string
  gross_revenue_minor: number
  refunds_minor: number
  net_revenue_minor: number
  expenses_minor: number
  operating_profit_minor: number
  ai_estimated_minor: number
  ai_infrastructure_minor: number
  test_revenue_minor: number
}

export interface ProfitabilityReport {
  range: AnalyticsRange
  label: 'estimated'
  /** Translated by the server. */
  disclaimer: string
  currency: string
  totals: {
    gross_revenue_minor: number
    payments: number
    refunds_minor: number
    refunds_status: 'ready' | 'not_available'
    net_revenue_minor: number
    expenses_minor: number
    operating_profit_minor: number
    margin_percent: number | null
    ai_estimated_minor: number
    ai_infrastructure_minor: number
  }
  test_data: { label: 'test'; gateways: string[]; payments: number; gross_minor: number; refunds_minor: number }
  expenses_by_category: { category: string; label: string; total_minor: number }[]
  by_month: ProfitMonth[]
  other_currencies: { payments: number; expenses: { currency: string; total_minor: number; entries: number }[] }
}

/** `GET /admin/analytics/export?report=…` */
export type AnalyticsExportReport = 'growth' | 'engagement' | 'features' | 'ai_cost' | 'profitability'
