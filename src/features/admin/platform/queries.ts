import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { adminConsoleKeys, queryString } from '@/features/admin/queries'
import type { AdminSearchResult } from '@/features/admin/search'
import { adminAiKeys } from '@/features/ai/adminQueries'
import { authKeys } from '@/features/auth/context'
import { adminBillingKeys } from '@/features/billing/adminQueries'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type {
  AdminAiUserUsageDetail,
  AdminFeature,
  AdminFeatureChange,
  AdminFeatureOverride,
  AdminFeaturePreview,
  AiComplimentaryLimits,
  AiHealthReport,
  ComplimentaryFilters,
  ComplimentaryRow,
  ComplimentaryStats,
  FeatureOverrideScope,
  PickedAccount,
} from './types'

/** Query keys of feature control, the complimentary list and the AI additions (under `['admin-console', 'platform']`). */
export const platformKeys = {
  all: ['admin-console', 'platform'] as const,
  features: ['admin-console', 'platform', 'features'] as const,
  overrides: (key: string, params: object) => ['admin-console', 'platform', 'features', key, 'overrides', params] as const,
  history: (params: object) => ['admin-console', 'platform', 'features', 'history', params] as const,
  preview: (user: string) => ['admin-console', 'platform', 'features', 'preview', user] as const,
  complimentary: ['admin-console', 'platform', 'complimentary'] as const,
  complimentaryList: (filters: object) => ['admin-console', 'platform', 'complimentary', 'list', filters] as const,
  complimentaryStats: ['admin-console', 'platform', 'complimentary', 'stats'] as const,
  aiHealth: (range: object) => ['admin-console', 'platform', 'ai', 'health', range] as const,
  aiComplimentaryLimits: ['admin-console', 'platform', 'ai', 'complimentary-limits'] as const,
  aiUserUsage: (uuid: string) => ['admin-console', 'platform', 'ai', 'user', uuid] as const,
}

// ── Feature control ──

export function useAdminFeatures() {
  return useQuery({
    queryKey: platformKeys.features,
    queryFn: () => apiRequest<{ features: AdminFeature[]; precedence: string[] }>('/admin/features'),
  })
}

export function useFeatureOverrides(key: string, params: { scope?: FeatureOverrideScope | ''; active?: boolean; page: number }) {
  return useQuery({
    queryKey: platformKeys.overrides(key, params),
    queryFn: () =>
      apiRequest<Paginated<AdminFeatureOverride>>(`/admin/features/${key}/overrides${queryString({ scope: params.scope, active: params.active ? 1 : undefined, page: params.page })}`),
    enabled: key !== '',
    placeholderData: keepPreviousData,
  })
}

export function useFeatureHistory(params: { feature?: string; page: number }) {
  return useQuery({
    queryKey: platformKeys.history(params),
    queryFn: () => apiRequest<Paginated<AdminFeatureChange>>(`/admin/features/history${queryString({ ...params, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useFeaturePreview(user: string) {
  return useQuery({
    queryKey: platformKeys.preview(user),
    queryFn: () => apiRequest<AdminFeaturePreview>(`/admin/features/preview${queryString({ user })}`),
    enabled: user !== '',
  })
}

/**
 * Advocate and client accounts through the console search (`GET /admin/search`; the server applies the admin's
 * `advocates.view` / `clients.view` and masks contact details).
 */
export function useAccountSearch(query: string) {
  return useQuery({
    queryKey: ['admin-search', 'accounts', query],
    queryFn: async ({ signal }) => {
      const result = await apiRequest<{ items: AdminSearchResult[] }>(`/admin/search?q=${encodeURIComponent(query)}`, { signal })
      return result.items
        .filter((item): item is AdminSearchResult & { type: 'advocate' | 'client' } => item.type === 'advocate' || item.type === 'client')
        .map<PickedAccount>((item) => ({ uuid: item.uuid, name: item.title, type: item.type, subtitle: item.subtitle }))
    },
    enabled: query.length >= 2,
    staleTime: 30_000,
  })
}

// ── Complimentary access list ──

export function useComplimentaryList(filters: ComplimentaryFilters) {
  return useQuery({
    queryKey: platformKeys.complimentaryList(filters),
    queryFn: () => apiRequest<Paginated<ComplimentaryRow>>(`/admin/complimentary${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useComplimentaryStats() {
  return useQuery({ queryKey: platformKeys.complimentaryStats, queryFn: () => apiRequest<ComplimentaryStats>('/admin/complimentary/stats') })
}

// ── AI management additions ──

export function useAiHealth(range: { from: string; to: string }) {
  return useQuery({
    queryKey: platformKeys.aiHealth(range),
    queryFn: () => apiRequest<AiHealthReport>(`/admin/ai/health${queryString(range)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAiComplimentaryLimits() {
  return useQuery({ queryKey: platformKeys.aiComplimentaryLimits, queryFn: () => apiRequest<AiComplimentaryLimits>('/admin/ai/complimentary-limits') })
}

export function useAiUserUsage(uuid: string) {
  return useQuery({
    queryKey: platformKeys.aiUserUsage(uuid),
    queryFn: () => apiRequest<AdminAiUserUsageDetail>(`/admin/ai/users/${uuid}/usage`),
    enabled: uuid !== '',
  })
}

/**
 * A write of these modules: returns the server's (translated) message and refreshes the console data, `auth/me` and
 * the other lists the change affects (`also`: the AI admin lists, billing admin lists).
 */
export function usePlatformWrite<V>(request: (vars: V) => { path: string; method: string; body?: unknown }, also: QueryKey[] = []) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: V) => {
      const { path, method, body } = request(vars)
      return (await apiEnvelope<unknown>(path, { method, body })).message
    },
    onSuccess: () => {
      for (const key of [adminConsoleKeys.all, authKeys.me, ...also]) void queryClient.invalidateQueries({ queryKey: key })
    },
  })
}

/** Lists that change with an AI limit or adjustment. */
export const AI_ADMIN_KEYS: QueryKey[] = [adminAiKeys.all]
/** Lists that change with a complimentary access change. */
export const BILLING_ADMIN_KEYS: QueryKey[] = [adminBillingKeys.all]
