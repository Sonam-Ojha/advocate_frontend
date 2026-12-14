import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminConsoleKeys, queryString } from '@/features/admin/queries'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiEnvelope, apiRequest, saveBlob } from '@/lib/api/client'
import type {
  AdminReferral,
  AdminReferralFilters,
  AdminReward,
  ReferralAnalyticsReport,
  ReferralCampaign,
  ReferralCampaignInput,
  ReferralProgramSettings,
  ReferralSettingsInput,
} from './types'

/**
 * Query keys of the platform referral console (`['admin-console', 'referrals', …]`): console writes made through
 * `useAdminWrite` invalidate `['admin-console']`, so these refresh with them.
 */
export const adminReferralKeys = {
  all: ['admin-console', 'referrals'] as const,
  settings: ['admin-console', 'referrals', 'settings'] as const,
  campaigns: ['admin-console', 'referrals', 'campaigns'] as const,
  list: (filters: object) => ['admin-console', 'referrals', 'list', filters] as const,
  rewards: (filters: object) => ['admin-console', 'referrals', 'rewards', filters] as const,
  analytics: (range: object) => ['admin-console', 'referrals', 'analytics', range] as const,
}

export function useReferralSettings() {
  return useQuery({ queryKey: adminReferralKeys.settings, queryFn: () => apiRequest<ReferralProgramSettings>('/admin/referrals/settings') })
}

/** Saves the program settings (the API client asks for the password again when the server needs it). */
export function useSaveReferralSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReferralSettingsInput) => apiEnvelope<ReferralProgramSettings>('/admin/referrals/settings', { method: 'PUT', body: input }),
    onSuccess: (result) => {
      queryClient.setQueryData<ReferralProgramSettings>(adminReferralKeys.settings, (old) => ({ ...result.data, options: result.data.options ?? old?.options }))
      void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
    },
  })
}

export function useReferralCampaigns() {
  return useQuery({ queryKey: adminReferralKeys.campaigns, queryFn: () => apiRequest<{ items: ReferralCampaign[] }>('/admin/referrals/campaigns') })
}

/** Creates a campaign (`POST`) or changes one (`PATCH …/{uuid}`). Campaigns are never deleted. */
export function useSaveCampaign(uuid?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReferralCampaignInput) =>
      apiEnvelope<ReferralCampaign>(uuid ? `/admin/referrals/campaigns/${uuid}` : '/admin/referrals/campaigns', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all }),
  })
}

const ready = (range: { from?: string; to?: string }) => Boolean(range.from && range.to && range.from <= range.to)

export function useReferralAnalytics(range: { from: string; to: string }) {
  return useQuery({
    queryKey: adminReferralKeys.analytics(range),
    queryFn: () => apiRequest<ReferralAnalyticsReport>(`/admin/referrals/analytics${queryString(range)}`),
    enabled: ready(range),
    placeholderData: keepPreviousData,
  })
}

export function useAdminReferrals(filters: AdminReferralFilters & { page?: number }) {
  return useQuery({
    queryKey: adminReferralKeys.list(filters),
    queryFn: () => apiRequest<Paginated<AdminReferral>>(`/admin/referrals${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminRewards(filters: { status?: string; type?: string; page?: number }) {
  return useQuery({
    queryKey: adminReferralKeys.rewards(filters),
    queryFn: () => apiRequest<Paginated<AdminReward>>(`/admin/referrals/rewards${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

/** CSV of the filtered referrals (needs `analytics.export` and a fresh password confirmation). */
export async function downloadReferralsCsv(filters: AdminReferralFilters): Promise<void> {
  saveBlob(await apiBlob(`/admin/referrals/export${queryString(filters)}`), 'platform-referrals.csv')
}
