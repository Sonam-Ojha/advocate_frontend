import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import { apiRequest } from '@/lib/api/client'
import type { BackupsPayload, ErrorGroupDetail, ErrorsPayload, HealthPayload, StoragePayload, SystemSettingsGroup, SystemSettingsPayload } from './types'

/** Phase 19 (W2) query keys, under `['admin-console', 'system', …]` so every console write refreshes them. */
export const systemConsoleKeys = {
  all: ['admin-console', 'system'] as const,
  health: ['admin-console', 'system', 'health'] as const,
  backups: (params: object) => ['admin-console', 'system', 'backups', params] as const,
  errors: (params: object) => ['admin-console', 'system', 'errors', params] as const,
  error: (uuid: string) => ['admin-console', 'system', 'errors', 'item', uuid] as const,
  storage: ['admin-console', 'system', 'storage'] as const,
  settings: (group: SystemSettingsGroup) => ['admin-console', 'system', 'settings', group] as const,
}

export function useSystemHealth() {
  return useQuery({ queryKey: systemConsoleKeys.health, queryFn: () => apiRequest<HealthPayload>('/admin/system/health') })
}

export function useSystemBackups(params: { status?: string; type?: string; page: number }) {
  return useQuery({
    queryKey: systemConsoleKeys.backups(params),
    queryFn: () => apiRequest<BackupsPayload>(`/admin/system/backups${queryString({ ...params, per_page: 20 })}`),
    placeholderData: keepPreviousData,
    // A backup that is running refreshes the list until it is done.
    refetchInterval: (query) => (query.state.data?.in_progress ? 5000 : false),
  })
}

export interface ErrorFilters {
  status?: string
  source?: string
  search?: string
  since_hours?: number | ''
  sort?: string
  page: number
}

export function useSystemErrors(params: ErrorFilters) {
  return useQuery({
    queryKey: systemConsoleKeys.errors(params),
    queryFn: () => apiRequest<ErrorsPayload>(`/admin/system/errors${queryString({ ...params, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useSystemError(uuid: string | undefined) {
  return useQuery({
    queryKey: systemConsoleKeys.error(uuid ?? ''),
    queryFn: () => apiRequest<ErrorGroupDetail>(`/admin/system/errors/${uuid}`),
    enabled: Boolean(uuid),
  })
}

export function useSystemStorage() {
  return useQuery({ queryKey: systemConsoleKeys.storage, queryFn: () => apiRequest<StoragePayload>('/admin/system/storage') })
}

export function useSystemSettings(group: SystemSettingsGroup) {
  return useQuery({ queryKey: systemConsoleKeys.settings(group), queryFn: () => apiRequest<SystemSettingsPayload>(`/admin/system/settings/${group}`) })
}
