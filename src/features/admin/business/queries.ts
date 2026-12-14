import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import { apiBlob, apiRequest, saveBlob } from '@/lib/api/client'
import type {
  AiCostFilters,
  AiCostRates,
  AiCostReport,
  AnalyticsExportReport,
  EngagementReport,
  ExpenseFilters,
  ExpenseList,
  ExpenseSummary,
  FeatureFilters,
  FeatureReport,
  GrowthReport,
  ProfitabilityReport,
  UserFilters,
} from './types'

/**
 * Query keys of the Phase 17 business pages (`['admin-console', 'business', …]`): console writes made through
 * `useAdminWrite` invalidate `['admin-console']`, so these refresh with them.
 */
export const businessKeys = {
  all: ['admin-console', 'business'] as const,
  growth: (filters: object) => ['admin-console', 'business', 'growth', filters] as const,
  engagement: (filters: object) => ['admin-console', 'business', 'engagement', filters] as const,
  features: (filters: object) => ['admin-console', 'business', 'features', filters] as const,
  aiCost: (filters: object) => ['admin-console', 'business', 'ai-cost', filters] as const,
  aiRates: ['admin-console', 'business', 'ai-cost', 'rates'] as const,
  expenses: (filters: object) => ['admin-console', 'business', 'expenses', 'list', filters] as const,
  expenseSummary: (filters: object) => ['admin-console', 'business', 'expenses', 'summary', filters] as const,
  profitability: (filters: object) => ['admin-console', 'business', 'profitability', filters] as const,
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

export function useFeatureReport(filters: FeatureFilters) {
  return useQuery({
    queryKey: businessKeys.features(filters),
    queryFn: () => apiRequest<FeatureReport>(`/admin/analytics/features${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

export function useAiCostReport(filters: AiCostFilters) {
  return useQuery({
    queryKey: businessKeys.aiCost(filters),
    queryFn: () => apiRequest<AiCostReport>(`/admin/analytics/ai-cost${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

export function useAiCostRates() {
  return useQuery({ queryKey: businessKeys.aiRates, queryFn: () => apiRequest<AiCostRates>('/admin/analytics/ai-cost/rates') })
}

export function useExpenses(filters: ExpenseFilters) {
  return useQuery({
    queryKey: businessKeys.expenses(filters),
    queryFn: () => apiRequest<ExpenseList>(`/admin/expenses${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useExpenseSummary(filters: { from: string; to: string; category?: string }) {
  return useQuery({
    queryKey: businessKeys.expenseSummary(filters),
    queryFn: () => apiRequest<ExpenseSummary>(`/admin/expenses/summary${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

export function useProfitability(filters: { from: string; to: string }) {
  return useQuery({
    queryKey: businessKeys.profitability(filters),
    queryFn: () => apiRequest<ProfitabilityReport>(`/admin/analytics/profitability${queryString(filters)}`),
    enabled: ready(filters),
    placeholderData: keepPreviousData,
  })
}

/** CSV of an analytics report (needs `analytics.export`; the API client asks for the password again when the server wants it). */
export async function downloadAnalyticsCsv(report: AnalyticsExportReport, filters: object): Promise<void> {
  saveBlob(await apiBlob(`/admin/analytics/export${queryString({ report, ...filters })}`), `analytics-${report.replace('_', '-')}.csv`)
}

/** CSV of the business expenses with the list filters (needs `expenses.export` and a fresh password confirmation). */
export async function downloadExpensesCsv(filters: object): Promise<void> {
  saveBlob(await apiBlob(`/admin/expenses/export${queryString(filters)}`), 'business-expenses.csv')
}
