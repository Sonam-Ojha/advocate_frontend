import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import { apiBlob, apiRequest, saveBlob } from '@/lib/api/client'
import type { AnalyticsExportReport, EngagementReport, GrowthReport, UserFilters } from './types'

/**
 * Query keys of the Phase 17 business pages (`['admin-console', 'business', …]`): console writes made through
 * `useAdminWrite` invalidate `['admin-console']`, so these refresh with them.
 */
export const businessKeys = {
  all: ['admin-console', 'business'] as const,
  growth: (filters: object) => ['admin-console', 'business', 'growth', filters] as const,
  engagement: (filters: object) => ['admin-console', 'business', 'engagement', filters] as const,
}

const ready = (range: { from: string; to: string }) => Boolean(range.from && range.to && range.from <= range.to)

export function useGrowthReport(filters: UserFilters) {
  return useQuery({
    queryKey: businessKeys.growth(filters),
    queryFn: () => apiRequest<GrowthReport>(`/admin/analytics/growth${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

export function useEngagementReport(filters: UserFilters) {
  return useQuery({
    queryKey: businessKeys.engagement(filters),
    queryFn: () => apiRequest<EngagementReport>(`/admin/analytics/engagement${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

/** CSV of an analytics report (needs `analytics.export`; the API client asks for the password again when the server wants it). */
export async function downloadAnalyticsCsv(report: AnalyticsExportReport, filters: object): Promise<void> {
  saveBlob(await apiBlob(`/admin/analytics/export${queryString({ report, ...filters })}`), `analytics-${report.replace('_', '-')}.csv`)
}
