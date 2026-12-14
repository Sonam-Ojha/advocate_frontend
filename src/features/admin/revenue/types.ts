/**
 * Phase 17 group D2: revenue dashboard and subscription metrics (docs/BUSINESS_ANALYTICS.md "Revenue and subscription metrics").
 * Shapes of `GET /admin/analytics/revenue`, `…/revenue/payments` and `…/subscription-metrics`. Money is integer minor units in
 * `currency`; every figure comes from the server.
 */

export interface AnalyticsRangePayload {
  from: string
  to: string
  timezone: string
  days: number
}

export const REVENUE_INTERVALS = ['day', 'week', 'month', 'quarter', 'year'] as const
export type RevenueInterval = (typeof REVENUE_INTERVALS)[number]

export interface RevenueTotals {
  gross_minor: number
  discounts_minor: number
  tax_minor: number
  collected_minor: number
  payments: number
  refunds_minor: number
  net_minor: number
  net_excluding_tax_minor: number
  paying_users: number
  arppu_minor: number | null
}

export interface RevenueBucket {
  period: string
  start: string
  end: string
  gross_minor: number
  discounts_minor: number
  tax_minor: number
  collected_minor: number
  refunds_minor: number
  net_minor: number
  payments: number
}

export interface RevenueBreakdownRow {
  payments: number
  collected_minor: number
  refunds_minor: number
  net_minor: number
  share_percent: number | null
}

export interface RevenuePlanRow extends RevenueBreakdownRow {
  plan_code: string
  plan_name: string
}

export interface RevenueProviderRow extends RevenueBreakdownRow {
  gateway: string
}

export interface RevenueReport {
  range: AnalyticsRangePayload
  previous_range: AnalyticsRangePayload
  currency: string
  interval: RevenueInterval
  filters: { plan: string | null }
  basis: 'collected_cash'
  refunds_status: 'ready' | 'not_available'
  totals: RevenueTotals
  previous: RevenueTotals
  growth_percent: { collected: number | null; net: number | null; payments: number | null; paying_users: number | null }
  attempts: {
    total: number
    succeeded: number
    failed: number
    cancelled: number
    open: number
    failed_amount_minor: number
    success_rate_percent: number | null
  }
  series: RevenueBucket[]
  by_plan: RevenuePlanRow[]
  by_provider: RevenueProviderRow[]
  test_data: {
    label: 'test'
    gateways: string[]
    payments: number
    gross_minor: number
    collected_minor: number
    refunds_minor: number
    net_minor: number
  }
  other_currencies: { payments: number }
}

export interface RevenueFilters {
  from: string
  to: string
  plan?: string
  interval?: string
}

export const PAYMENT_STATUSES = ['paid', 'partially_refunded', 'refunded', 'failed', 'cancelled', 'pending', 'created'] as const
export const PAYMENT_TEST_FILTERS = ['exclude', 'only', 'include'] as const
export type PaymentTestFilter = (typeof PAYMENT_TEST_FILTERS)[number]

export interface RevenuePayment {
  uuid: string
  account: { uuid: string | null; name: string | null; email: string | null; phone: string | null }
  plan: { code: string | null; name: string | null }
  gateway: string
  test: boolean
  status: string
  purpose: string | null
  base_minor: number
  discount_minor: number
  tax_minor: number
  amount_minor: number
  /** Confirmed refunds of the payment; null when refunds cannot be read. */
  refunded_minor: number | null
  currency: string
  failure_code: string | null
  invoice_number: string | null
  paid_at: string | null
  created_at: string | null
}

export interface RevenuePaymentFilters extends RevenueFilters {
  gateway?: string
  status?: string
  test?: PaymentTestFilter
  page?: number
}

export type RevenueExportSection = 'series' | 'plans' | 'providers'

/** A figure that needs history: `insufficient_data` (value null) carries a reason code. */
export interface Metric {
  value: number | null
  status: 'ready' | 'insufficient_data'
  reason: string | null
}

export interface SubscriptionMetricsReport {
  range: AnalyticsRangePayload
  currency: string
  filters: { plan: string | null }
  at: { start: string; end: string }
  basis: {
    recurring_revenue: string
    new_and_renewed: string
    cancelled_and_expired: string
    trials: string
    refunds: string
  }
  excluded_from_recurring_revenue: string[]
  recurring: {
    mrr_minor: number
    arr_minor: number
    mrr_start_minor: number
    mrr_growth_percent: number | null
    active_paid_subscribers: number
    paid_subscribers_start: number
    series: { month: string; at: string; mrr_minor: number; arr_minor: number; paid_subscribers: number }[]
  }
  collected: { collected_minor: number; refunds_minor: number; net_minor: number; note: string }
  movements: {
    new: number
    renewed: number
    upgraded: number
    other_paid: number
    cancelled: number
    cancel_requests: number
    expired: number
    trials_expired: number
  }
  trials: {
    started: number
    active_at_end: number
    active_basis: string
    converted: number
    conversion: Metric
    note: string
  }
  conversion: { free_to_paid: Metric & { registered: number; converted: number } }
  churn: {
    subscribers_at_start: number
    churned_subscribers: number
    subscriber_churn: Metric
    subscriber_retention: Metric
    revenue_churn: Metric
    net_revenue_retention: Metric
  }
  per_user: {
    advocates: number
    arpu: Metric
    arppu: Metric
    monthly_churn_percent: number | null
    history_months: number
    ltv: Metric & { label: 'estimated' }
  }
  plans: { plan_code: string; plan_name: string | null; paid_subscribers: number; mrr_minor: number; payments_in_range: number; share_percent: number | null }[]
  complimentary: { lifetime_active: number; temporary_active: number; granted_in_range: number }
}
