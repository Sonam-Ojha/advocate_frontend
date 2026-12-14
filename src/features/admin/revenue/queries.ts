import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiRequest, saveBlob } from '@/lib/api/client'
import type { RevenueExportSection, RevenueFilters, RevenuePayment, RevenuePaymentFilters, RevenueReport, SubscriptionMetricsReport } from './types'

/**
 * Query keys of the revenue dashboard and subscription metrics (`['admin-console', 'revenue', …]`): console writes made through
 * `useAdminWrite` invalidate `['admin-console']`, so these refresh with them.
 */
export const revenueKeys = {
  all: ['admin-console', 'revenue'] as const,
  report: (filters: object) => ['admin-console', 'revenue', 'report', filters] as const,
  payments: (filters: object) => ['admin-console', 'revenue', 'payments', filters] as const,
  subscriptions: (filters: object) => ['admin-console', 'revenue', 'subscription-metrics', filters] as const,
}

const ready = (range: { from: string; to: string }) => Boolean(range.from && range.to && range.from <= range.to)

export function useRevenueReport(filters: RevenueFilters) {
  return useQuery({
    queryKey: revenueKeys.report(filters),
    queryFn: () => apiRequest<RevenueReport>(`/admin/analytics/revenue${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

/** The payment records behind the figures (`payments.view`; masked contacts). Only called when `enabled`. */
export function useRevenuePayments(filters: RevenuePaymentFilters, enabled: boolean) {
  return useQuery({
    queryKey: revenueKeys.payments(filters),
    queryFn: () => apiRequest<Paginated<RevenuePayment>>(`/admin/analytics/revenue/payments${queryString({ ...filters, per_page: 20 })}`),
    enabled: enabled && ready(filters),
    placeholderData: keepPreviousData,
  })
}

export function useSubscriptionMetrics(filters: { from: string; to: string; plan?: string }) {
  return useQuery({
    queryKey: revenueKeys.subscriptions(filters),
    queryFn: () => apiRequest<SubscriptionMetricsReport>(`/admin/analytics/subscription-metrics${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

/** Revenue CSV (`analytics.export` + re-auth: `apiBlob` asks for the password again when the server wants it). */
export async function downloadRevenueCsv(section: RevenueExportSection, filters: RevenueFilters): Promise<void> {
  saveBlob(await apiBlob(`/admin/analytics/revenue/export${queryString({ section, ...filters })}`), `revenue-${section}.csv`)
}

/** Subscription metrics CSV (`metric, value, unit, status, reason`; `analytics.export` + re-auth). */
export async function downloadSubscriptionMetricsCsv(filters: { from: string; to: string; plan?: string }): Promise<void> {
  saveBlob(await apiBlob(`/admin/analytics/subscription-metrics/export${queryString(filters)}`), 'subscription-metrics.csv')
}
