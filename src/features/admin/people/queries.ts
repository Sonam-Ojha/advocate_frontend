import { keepPreviousData, useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { authKeys } from '@/features/auth/context'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import { adminConsoleKeys, queryString } from '../queries'
import type {
  AdminDeletionRequest,
  AdminVerificationDetail,
  AdminVerificationRequest,
  AdvocateDetail,
  AdvocateRow,
  BulkResult,
  ClientDetail,
  ClientRow,
  PeopleFilters,
  PeopleKind,
} from './types'

/** Under `['admin-console', …]`, so every console write (`useAdminWrite`) refreshes them. */
export const adminPeopleKeys = {
  all: ['admin-console', 'people'] as const,
  list: (kind: PeopleKind, filters: object) => ['admin-console', 'people', kind, 'list', filters] as const,
  detail: (kind: PeopleKind, uuid: string) => ['admin-console', 'people', kind, 'detail', uuid] as const,
  verification: (filters: object) => ['admin-console', 'people', 'verification', 'list', filters] as const,
  verificationRequest: (uuid: string) => ['admin-console', 'people', 'verification', 'detail', uuid] as const,
  deletions: (kind: PeopleKind, filters: object) => ['admin-console', 'people', kind, 'deletions', filters] as const,
}

export const PER_PAGE = 20

export function usePeople(kind: 'advocates', filters: PeopleFilters & { page?: number }): UseQueryResult<Paginated<AdvocateRow>>
export function usePeople(kind: 'clients', filters: PeopleFilters & { page?: number }): UseQueryResult<Paginated<ClientRow>>
export function usePeople(kind: PeopleKind, filters: PeopleFilters & { page?: number }): UseQueryResult<Paginated<AdvocateRow | ClientRow>>
export function usePeople(kind: PeopleKind, filters: PeopleFilters & { page?: number }) {
  return useQuery({
    queryKey: adminPeopleKeys.list(kind, filters),
    queryFn: () => apiRequest<Paginated<AdvocateRow | ClientRow>>(`/admin/${kind}${queryString({ ...filters, per_page: PER_PAGE })}`),
    placeholderData: keepPreviousData,
  })
}

export function usePerson(kind: 'advocates', uuid: string): UseQueryResult<AdvocateDetail>
export function usePerson(kind: 'clients', uuid: string): UseQueryResult<ClientDetail>
export function usePerson(kind: PeopleKind, uuid: string): UseQueryResult<AdvocateDetail | ClientDetail>
export function usePerson(kind: PeopleKind, uuid: string) {
  return useQuery({
    queryKey: adminPeopleKeys.detail(kind, uuid),
    queryFn: () => apiRequest<AdvocateDetail | ClientDetail>(`/admin/${kind}/${uuid}`),
    enabled: uuid !== '',
  })
}

export interface VerificationQueueFilters {
  status?: string
  search?: string
  from?: string
  to?: string
  page?: number
}

export function useVerificationQueue(filters: VerificationQueueFilters) {
  return useQuery({
    queryKey: adminPeopleKeys.verification(filters),
    queryFn: () =>
      apiRequest<Paginated<AdminVerificationRequest> & { counts: Record<string, number>; method: 'manual' }>(
        `/admin/verification${queryString({ ...filters, per_page: PER_PAGE })}`,
      ),
    placeholderData: keepPreviousData,
  })
}

export function useVerificationRequest(uuid: string) {
  return useQuery({
    queryKey: adminPeopleKeys.verificationRequest(uuid),
    queryFn: () => apiRequest<AdminVerificationDetail>(`/admin/verification/${uuid}`),
    enabled: uuid !== '',
  })
}

export function useDeletionRequests(kind: PeopleKind, filters: { status?: string; page?: number }, enabled: boolean) {
  return useQuery({
    queryKey: adminPeopleKeys.deletions(kind, filters),
    queryFn: () =>
      apiRequest<Paginated<AdminDeletionRequest> & { counts: Record<string, number> }>(
        `/admin/${kind}/deletion-requests${queryString({ ...filters, per_page: PER_PAGE })}`,
      ),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** Bulk suspend / restore / sign out (re-auth is handled by the client); returns the per-account results and the message. */
export function useBulkAction(kind: PeopleKind) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: { action: 'suspend' | 'restore' | 'revoke_sessions'; users: string[]; reason: string }) => {
      const result = await apiEnvelope<BulkResult>(`/admin/${kind}/bulk`, { method: 'POST', body: vars })
      return { data: result.data, message: result.message }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}
