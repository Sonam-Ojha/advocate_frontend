import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '@/features/auth/context'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { AdminAccount, AdminAuditEntry, AdminAuditFilters, AdminInvitationItem, AdminRolesPayload } from './types'

/** Query keys of the console's own modules (`['admin-console', …]`). */
export const adminConsoleKeys = {
  all: ['admin-console'] as const,
  roles: () => ['admin-console', 'roles'] as const,
  admins: (filters: object) => ['admin-console', 'admins', filters] as const,
  audit: (filters: object) => ['admin-console', 'audit', filters] as const,
}

/** Builds `?a=1&b=2` from the set values only. */
export function queryString(params: object): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export function useAdminRoles(enabled = true) {
  return useQuery({ queryKey: adminConsoleKeys.roles(), queryFn: () => apiRequest<AdminRolesPayload>('/admin/roles'), enabled })
}

export function useAdmins(filters: { search?: string; status?: string; role?: string; page?: number }) {
  return useQuery({
    queryKey: adminConsoleKeys.admins(filters),
    queryFn: () => apiRequest<Paginated<AdminAccount> & { invitations: AdminInvitationItem[] }>(`/admin/admins${queryString(filters)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminAudit(filters: AdminAuditFilters) {
  return useQuery({
    queryKey: adminConsoleKeys.audit(filters),
    queryFn: () => apiRequest<Paginated<AdminAuditEntry> & { modules: string[] }>(`/admin/audit${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

/** A console write: returns the server's (translated) message and refreshes the console lists and `auth/me`. */
export function useAdminWrite<V>(request: (vars: V) => { path: string; method: string; body?: unknown }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: V) => {
      const { path, method, body } = request(vars)
      return (await apiEnvelope<unknown>(path, { method, body })).message
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}
