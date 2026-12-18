import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminConsoleKeys, queryString } from '@/features/admin/queries'
import { authKeys } from '@/features/auth/context'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type {
  AppSettingsPayload,
  AudienceCounts,
  Campaign,
  CampaignDetail,
  CampaignPerson,
  CampaignStatus,
  FeatureMatrix,
  Integration,
  NotificationTemplate,
} from './types'

/** Phase 18 console query keys, under `['admin-console', 'control', …]` so every console write refreshes them. */
export const controlKeys = {
  all: ['admin-console', 'control'] as const,
  appSettings: ['admin-console', 'control', 'app-settings'] as const,
  matrix: ['admin-console', 'control', 'matrix'] as const,
  campaigns: (params: object) => ['admin-console', 'control', 'campaigns', params] as const,
  campaign: (uuid: string) => ['admin-console', 'control', 'campaigns', 'item', uuid] as const,
  templates: (archived: boolean) => ['admin-console', 'control', 'templates', archived] as const,
  people: (search: string) => ['admin-console', 'control', 'people', search] as const,
  integrations: ['admin-console', 'control', 'integrations'] as const,
}

export function useAppSettings() {
  return useQuery({ queryKey: controlKeys.appSettings, queryFn: () => apiRequest<AppSettingsPayload>('/admin/app-settings') })
}

export function useFeatureMatrix() {
  return useQuery({ queryKey: controlKeys.matrix, queryFn: () => apiRequest<FeatureMatrix>('/admin/features-matrix') })
}

export function useCampaigns(params: { status?: CampaignStatus | ''; search?: string; page: number }) {
  return useQuery({
    queryKey: controlKeys.campaigns(params),
    queryFn: () =>
      apiRequest<Paginated<Campaign> & { summary: Record<CampaignStatus, number>; available_channels: Record<string, boolean> }>(
        `/admin/campaigns${queryString({ ...params, per_page: 20 })}`,
      ),
    placeholderData: keepPreviousData,
  })
}

export function useCampaign(uuid: string | undefined) {
  return useQuery({
    queryKey: controlKeys.campaign(uuid ?? ''),
    queryFn: () => apiRequest<CampaignDetail>(`/admin/campaigns/${uuid}`),
    enabled: Boolean(uuid),
    // A campaign that is sending refreshes its report until it is done.
    refetchInterval: (query) => (query.state.data?.status === 'sending' ? 5000 : false),
  })
}

export function useNotificationTemplates(archived = false) {
  return useQuery({
    queryKey: controlKeys.templates(archived),
    queryFn: () => apiRequest<{ items: NotificationTemplate[] }>(`/admin/notification-templates${queryString({ archived: archived ? 1 : undefined })}`),
  })
}

export function useCampaignPeople(search: string) {
  return useQuery({
    queryKey: controlKeys.people(search),
    queryFn: ({ signal }) => apiRequest<{ items: CampaignPerson[] }>(`/admin/campaigns/people${queryString({ search })}`, { signal }),
    enabled: search.trim().length >= 2,
    staleTime: 30_000,
  })
}

export function useAudienceCounts(body: { audience: string; filters?: object; users?: string[] }, enabled = true) {
  return useQuery({
    queryKey: ['admin-console', 'control', 'audience', body],
    queryFn: () => apiRequest<AudienceCounts>('/admin/campaigns/audience', { method: 'POST', body }),
    enabled,
    staleTime: 15_000,
  })
}

export function useIntegrations() {
  return useQuery({ queryKey: controlKeys.integrations, queryFn: () => apiRequest<{ items: Integration[] }>('/admin/integrations') })
}

/**
 * A Phase 18 console write: returns `{data, message}` from the server and refreshes the console data and `auth/me` (feature
 * labels and switches show there). Re-authentication is asked for by the API client when the server needs it.
 */
export function useControlWrite<V, T = unknown>(request: (vars: V) => { path: string; method: string; body?: unknown }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: V) => {
      const { path, method, body } = request(vars)
      const envelope = await apiEnvelope<T>(path, { method, body })
      return { data: envelope.data, message: envelope.message }
    },
    onSuccess: () => {
      for (const key of [adminConsoleKeys.all, authKeys.me, ['system', 'config']]) void queryClient.invalidateQueries({ queryKey: key })
    },
  })
}
