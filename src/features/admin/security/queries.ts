import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import { authKeys } from '@/features/auth/context'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { AdminSessionItem, AlertRule, AlertSeverity, AlertStatus, PersonSessions, SecurityAlert, SecurityAlertList } from './types'

/** Phase 19 console query keys, under `['admin-console', 'security', …]` so every console write refreshes them. */
export const securityKeys = {
  all: ['admin-console', 'security'] as const,
  alerts: (filters: object) => ['admin-console', 'security', 'alerts', filters] as const,
  alert: (uuid: string) => ['admin-console', 'security', 'alerts', 'item', uuid] as const,
  sessions: ['admin-console', 'security', 'sessions'] as const,
  person: (uuid: string) => ['admin-console', 'security', 'people', uuid] as const,
}

export interface AlertFilters {
  status?: AlertStatus | ''
  severity?: AlertSeverity | ''
  rule?: AlertRule | ''
  page: number
}

export function useSecurityAlerts(filters: AlertFilters) {
  return useQuery({
    queryKey: securityKeys.alerts(filters),
    queryFn: () => apiRequest<SecurityAlertList>(`/admin/security/alerts${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useSecurityAlert(uuid: string) {
  return useQuery({ queryKey: securityKeys.alert(uuid), queryFn: () => apiRequest<SecurityAlert>(`/admin/security/alerts/${uuid}`), enabled: Boolean(uuid) })
}

export function useAdminSessions() {
  return useQuery({ queryKey: securityKeys.sessions, queryFn: () => apiRequest<{ items: AdminSessionItem[] }>('/admin/security/sessions') })
}

export function usePersonSessions(uuid: string, enabled = true) {
  return useQuery({ queryKey: securityKeys.person(uuid), queryFn: () => apiRequest<PersonSessions>(`/admin/people/${uuid}/sessions`), enabled: enabled && Boolean(uuid) })
}

/**
 * A security console write: returns the server's (translated) message and refreshes the console data and `auth/me`.
 * Re-authentication is asked for by the API client when the server needs it.
 */
export function useSecurityWrite<V>(request: (vars: V) => { path: string; method?: string; body?: unknown }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: V) => {
      const { path, method = 'POST', body } = request(vars)
      return (await apiEnvelope<unknown>(path, { method, body })).message
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-console'] })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}
