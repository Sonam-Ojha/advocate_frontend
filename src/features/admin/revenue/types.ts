/**
 * Phase 17 group D2: revenue dashboard (docs/BUSINESS_ANALYTICS.md).
 * Shapes of `GET /admin/analytics/revenue` and `…/revenue/payments`. Money is integer minor units in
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
