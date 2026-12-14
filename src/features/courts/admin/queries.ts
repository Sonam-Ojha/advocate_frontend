import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryString, type ListParams } from '@/features/practice/queries'
import { apiRequest } from '@/lib/api/client'
import { courtKeys } from '../queries'
import type { Court } from '../types'
import type {
  AdminCourtUpdate,
  CourtAdminSettings,
  CourtAdminSettingsInput,
  CourtInput,
  CourtOverview,
  CourtProvider,
  CourtProviderInput,
  CourtProvidersData,
  CourtProviderTest,
  CourtReportersData,
  CourtroomInput,
  MasterCourt,
  MasterCourtDetail,
  MasterCourtInput,
  MasterCourtList,
  MasterHierarchy,
  MasterPreview,
  Paginated,
  ReporterStatus,
} from './types'

export const adminCourtKeys = {
  all: ['courts-admin'] as const,
  overview: ['courts-admin', 'overview'] as const,
  providers: ['courts-admin', 'providers'] as const,
  settings: ['courts-admin', 'settings'] as const,
  directory: (params: ListParams) => ['courts-admin', 'directory', params] as const,
  reporters: (params: ListParams) => ['courts-admin', 'reporters', params] as const,
  updates: (page: number) => ['courts-admin', 'updates', page] as const,
}

/** Every admin write can change what advocates see: refresh the console and the advocate-side court queries. */
function useInvalidateAdminCourts() {
  const queryClient = useQueryClient()
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: adminCourtKeys.all }), queryClient.invalidateQueries({ queryKey: courtKeys.all })])
}

export function useCourtOverview() {
  return useQuery({ queryKey: adminCourtKeys.overview, queryFn: () => apiRequest<CourtOverview>('/admin/courts/overview') })
}

export function useCourtProviders() {
  return useQuery({ queryKey: adminCourtKeys.providers, queryFn: () => apiRequest<CourtProvidersData>('/admin/courts/providers') })
}

export function useUpdateCourtProvider(key: string) {
  const invalidate = useInvalidateAdminCourts()
  return useMutation({
    mutationFn: (input: CourtProviderInput) => apiRequest<CourtProvider>(`/admin/courts/providers/${key}`, { method: 'PATCH', body: input }),
    onSuccess: invalidate,
  })
}

export function useTestCourtProvider(key: string) {
  const invalidate = useInvalidateAdminCourts()
  return useMutation({
    mutationFn: () => apiRequest<CourtProviderTest>(`/admin/courts/providers/${key}/test`, { method: 'POST' }),
    onSettled: invalidate,
  })
}

export function useCourtAdminSettings() {
  return useQuery({ queryKey: adminCourtKeys.settings, queryFn: () => apiRequest<CourtAdminSettings>('/admin/courts/settings') })
}

export function useUpdateCourtAdminSettings() {
  const invalidate = useInvalidateAdminCourts()
  return useMutation({
    mutationFn: (input: CourtAdminSettingsInput) => apiRequest<CourtAdminSettings>('/admin/courts/settings', { method: 'PATCH', body: input }),
    onSuccess: invalidate,
  })
}

export function useAdminDirectory(params: ListParams) {
  return useQuery({
    queryKey: adminCourtKeys.directory(params),
    queryFn: () => apiRequest<Paginated<Court>>(`/admin/courts/directory${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useDirectoryMutations() {
  const invalidate = useInvalidateAdminCourts()
  return {
    addCourt: useMutation({ mutationFn: (input: CourtInput) => apiRequest<Court>('/admin/courts/directory', { method: 'POST', body: input }), onSuccess: invalidate }),
    updateCourt: useMutation({
      mutationFn: ({ uuid, ...input }: CourtInput & { uuid: string }) => apiRequest<Court>(`/admin/courts/directory/${uuid}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
    }),
    addRoom: useMutation({
      mutationFn: ({ court, ...input }: CourtroomInput & { court: string }) =>
        apiRequest<unknown>(`/admin/courts/directory/${court}/courtrooms`, { method: 'POST', body: input }),
      onSuccess: invalidate,
    }),
    updateRoom: useMutation({
      mutationFn: ({ uuid, ...input }: CourtroomInput & { uuid: string }) => apiRequest<Court>(`/admin/courts/courtrooms/${uuid}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
    }),
  }
}

export function useCourtReporters(params: ListParams) {
  return useQuery({
    queryKey: adminCourtKeys.reporters(params),
    queryFn: () => apiRequest<CourtReportersData>(`/admin/courts/reporters${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useReporterMutations() {
  const invalidate = useInvalidateAdminCourts()
  return {
    decide: useMutation({
      mutationFn: ({ uuid, ...input }: { uuid: string; status: ReporterStatus; reason?: string | null }) =>
        apiRequest<unknown>(`/admin/courts/reporters/${uuid}`, { method: 'PUT', body: input }),
      onSuccess: invalidate,
    }),
    clear: useMutation({ mutationFn: (uuid: string) => apiRequest<unknown>(`/admin/courts/reporters/${uuid}`, { method: 'DELETE' }), onSuccess: invalidate }),
  }
}

export function useAdminCourtUpdates(page: number) {
  return useQuery({
    queryKey: adminCourtKeys.updates(page),
    queryFn: () => apiRequest<Paginated<AdminCourtUpdate>>(`/admin/courts/updates${queryString({ page })}`),
    placeholderData: keepPreviousData,
  })
}

export function useRemoveCourtUpdate() {
  const invalidate = useInvalidateAdminCourts()
  return useMutation({ mutationFn: (uuid: string) => apiRequest<unknown>(`/admin/courts/updates/${uuid}`, { method: 'DELETE' }), onSuccess: invalidate })
}

// ── Phase 16: court master data ──

export const masterKeys = {
  all: ['courts-admin', 'master'] as const,
  list: (params: ListParams) => ['courts-admin', 'master', 'list', params] as const,
  hierarchy: (state: string, district: string) => ['courts-admin', 'master', 'hierarchy', state, district] as const,
  court: (uuid: string) => ['courts-admin', 'master', 'court', uuid] as const,
}

/** q, type, state, district, complex, active (1 | 0), source (manual | community | none), page. */
export function useMasterCourts(params: ListParams) {
  return useQuery({
    queryKey: masterKeys.list(params),
    queryFn: () => apiRequest<MasterCourtList>(`/admin/courts/master${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

/** States; a state's districts; a district's complexes (with court counts). */
export function useMasterHierarchy(state: string, district: string) {
  return useQuery({
    queryKey: masterKeys.hierarchy(state, district),
    queryFn: () => apiRequest<MasterHierarchy>(`/admin/courts/master/hierarchy${queryString({ state, district: state ? district : '' })}`),
    placeholderData: keepPreviousData,
  })
}

export function useMasterCourt(uuid: string | null) {
  return useQuery({
    queryKey: masterKeys.court(uuid ?? ''),
    queryFn: () => apiRequest<MasterCourtDetail>(`/admin/courts/master/${uuid}`),
    enabled: Boolean(uuid),
    retry: false,
  })
}

export function useMasterMutations() {
  const invalidate = useInvalidateAdminCourts()
  return {
    create: useMutation({ mutationFn: (input: MasterCourtInput) => apiRequest<MasterCourt>('/admin/courts/master', { method: 'POST', body: input }), onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({ uuid, ...input }: MasterCourtInput & { uuid: string }) => apiRequest<MasterCourt>(`/admin/courts/master/${uuid}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
    }),
    status: useMutation({
      mutationFn: ({ uuid, active, reason }: { uuid: string; active: boolean; reason?: string }) =>
        apiRequest<MasterCourt>(`/admin/courts/master/${uuid}/status`, { method: 'POST', body: { active, ...(reason ? { reason } : {}) } }),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: ({ uuid, reason }: { uuid: string; reason?: string }) =>
        apiRequest<null>(`/admin/courts/master/${uuid}`, { method: 'DELETE', body: reason ? { reason } : {} }),
      onSuccess: invalidate,
    }),
    preview: useMutation({
      mutationFn: (file: File) => {
        const form = new FormData()
        form.append('file', file)
        return apiRequest<MasterPreview>('/admin/courts/master/import-previews', { method: 'POST', body: form })
      },
    }),
    commit: useMutation({
      mutationFn: (preview: string) => apiRequest<{ preview: string; created: number; skipped: number }>(`/admin/courts/master/import-previews/${preview}/commit`, { method: 'POST' }),
      onSuccess: invalidate,
    }),
  }
}
