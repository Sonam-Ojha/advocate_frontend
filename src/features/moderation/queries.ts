import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '@/lib/api/client'
import type {
  ModAction,
  ModActivity,
  ModAppeal,
  ModAppealList,
  ModModerator,
  ModPriority,
  ModQueueState,
  ModReportList,
  ModCategory,
  ModGuidelines,
  ModOverview,
  ModPage,
  ModPost,
  ModReport,
  ModReportDetail,
  ModUserRecord,
  ReportActionInput,
  UserActionInput,
} from './types'

export const moderationKeys = {
  all: ['moderation'] as const,
  overview: ['moderation', 'overview'] as const,
  reports: (params: object) => ['moderation', 'reports', params] as const,
  report: (uuid: string) => ['moderation', 'report', uuid] as const,
  posts: (params: Record<string, string | number>) => ['moderation', 'posts', params] as const,
  user: (uuid: string) => ['moderation', 'user', uuid] as const,
  history: (params: Record<string, string | number>) => ['moderation', 'history', params] as const,
  guidelines: ['moderation', 'guidelines'] as const,
  categories: ['moderation', 'categories'] as const,
  moderators: ['moderation', 'moderators'] as const,
  activity: (range: { from: string; to: string }) => ['moderation', 'activity', range] as const,
  appeals: (params: Record<string, string | number>) => ['moderation', 'appeals', params] as const,
  appeal: (uuid: string) => ['moderation', 'appeal', uuid] as const,
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== '' && value !== undefined) search.set(key, String(value))
  const text = search.toString()
  return text ? `?${text}` : ''
}

export function useModOverview() {
  return useQuery({ queryKey: moderationKeys.overview, queryFn: () => apiRequest<ModOverview>('/admin/moderation') })
}

/** Phase 16 adds `priority`, `assignee` (me | unassigned | a moderator's uuid) and `sort` (newest | priority). */
export function useModReports(params: { status: string; type: string; reason: string; page: number; priority?: string; assignee?: string; sort?: string }) {
  return useQuery({
    queryKey: moderationKeys.reports(params),
    queryFn: () => apiRequest<ModReportList>(`/admin/moderation/reports${query(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useModReport(uuid: string) {
  return useQuery({ queryKey: moderationKeys.report(uuid), queryFn: () => apiRequest<ModReportDetail>(`/admin/moderation/reports/${uuid}`), retry: false })
}

export function useModPosts(params: { status: string; q: string; page: number }) {
  return useQuery({
    queryKey: moderationKeys.posts(params),
    queryFn: () => apiRequest<ModPage<ModPost>>(`/admin/moderation/posts${query(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useModUser(uuid: string) {
  return useQuery({ queryKey: moderationKeys.user(uuid), queryFn: () => apiRequest<ModUserRecord>(`/admin/moderation/users/${uuid}`), retry: false })
}

export function useModHistory(params: { page: number; user?: string }) {
  return useQuery({
    queryKey: moderationKeys.history(params),
    queryFn: () => apiRequest<ModPage<ModAction>>(`/admin/moderation/history${query(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useModGuidelines() {
  return useQuery({ queryKey: moderationKeys.guidelines, queryFn: () => apiRequest<ModGuidelines>('/admin/moderation/guidelines') })
}

export function useModCategories() {
  return useQuery({ queryKey: moderationKeys.categories, queryFn: () => apiRequest<{ items: ModCategory[] }>('/admin/moderation/categories') })
}

function useInvalidateAll() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: moderationKeys.all }), queryClient.invalidateQueries({ queryKey: ['community'] })])
}

export function useReportAction(uuid: string) {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (input: ReportActionInput) => apiRequest<ModReport>(`/admin/moderation/reports/${uuid}/action`, { method: 'POST', body: input }),
    onSuccess: invalidate,
  })
}

export function useUserAction(uuid: string) {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (input: UserActionInput) => apiRequest<ModUserRecord>(`/admin/moderation/users/${uuid}/action`, { method: 'POST', body: input }),
    onSuccess: (data) => {
      queryClient.setQueryData(moderationKeys.user(uuid), data)
      void invalidate()
    },
  })
}

export function useLiftRestriction() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ restriction, reason }: { restriction: string; reason: string }) =>
      apiRequest<unknown>(`/admin/moderation/restrictions/${restriction}/lift`, { method: 'POST', body: { reason } }),
    onSuccess: invalidate,
  })
}

export function useSetPost() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ post, removed, reason }: { post: string; removed: boolean; reason: string }) =>
      apiRequest<{ status: string }>(`/admin/moderation/posts/${post}`, { method: 'POST', body: { removed, reason } }),
    onSuccess: invalidate,
  })
}

export function useSetGroup() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ group, closed, reason }: { group: string; closed: boolean; reason: string }) =>
      apiRequest<{ status: string }>(`/admin/moderation/groups/${group}`, { method: 'POST', body: { closed, reason } }),
    onSuccess: invalidate,
  })
}

export function useSaveGuidelines() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { guidelines_en: string; guidelines_hi: string }) => apiRequest<ModGuidelines>('/admin/moderation/guidelines', { method: 'PUT', body: input }),
    onSuccess: (data) => {
      queryClient.setQueryData(moderationKeys.guidelines, data)
      void queryClient.invalidateQueries({ queryKey: ['community'] })
    },
  })
}

export function useSaveCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ uuid, ...input }: { uuid?: string; name_en?: string; name_hi?: string; is_active?: boolean; position?: number }) =>
      apiRequest<{ items: ModCategory[] }>(uuid ? `/admin/moderation/categories/${uuid}` : '/admin/moderation/categories', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: (data) => {
      queryClient.setQueryData(moderationKeys.categories, data)
      void queryClient.invalidateQueries({ queryKey: ['community'] })
    },
  })
}

// ── Phase 16: priority, assignment, moderator activity, appeals ──

/** Active admins who may act on reports (assignment targets). */
export function useModerators(enabled = true) {
  return useQuery({ queryKey: moderationKeys.moderators, queryFn: () => apiRequest<{ items: ModModerator[] }>('/admin/moderation/moderators'), enabled, retry: false })
}

function useQueueWrite<V>(uuid: string, request: (vars: V) => { path: string; method: string; body: unknown }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vars: V) => {
      const { path, method, body } = request(vars)
      return apiRequest<ModQueueState>(path, { method, body })
    },
    onSuccess: (state) => {
      queryClient.setQueryData<ModReport>(moderationKeys.report(uuid), (current) => (current ? { ...current, ...state } : current))
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'reports'] })
      void queryClient.invalidateQueries({ queryKey: moderationKeys.moderators })
    },
  })
}

export function useSetPriority(uuid: string) {
  return useQueueWrite(uuid, (input: { priority: ModPriority; reason?: string }) => ({ path: `/admin/moderation/reports/${uuid}/priority`, method: 'PATCH', body: input }))
}

/** `moderator` null clears the assignment. */
export function useAssignReport(uuid: string) {
  return useQueueWrite(uuid, (moderator: string | null) => ({ path: `/admin/moderation/reports/${uuid}/assign`, method: 'POST', body: { moderator } }))
}

export function useModActivity(range: { from: string; to: string }) {
  return useQuery({
    queryKey: moderationKeys.activity(range),
    queryFn: () => apiRequest<ModActivity>(`/admin/moderation/activity${query(range)}`),
    placeholderData: keepPreviousData,
  })
}

export function useModAppeals(params: { status: string; subject: string; page: number }) {
  return useQuery({
    queryKey: moderationKeys.appeals(params),
    queryFn: () => apiRequest<ModAppealList>(`/admin/moderation/appeals${query(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useModAppeal(uuid: string) {
  return useQuery({ queryKey: moderationKeys.appeal(uuid), queryFn: () => apiRequest<ModAppeal>(`/admin/moderation/appeals/${uuid}`), retry: false })
}

export function useDecideAppeal(uuid: string) {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (input: { decision: 'upheld' | 'overturned'; reason: string }) => apiRequest<ModAppeal>(`/admin/moderation/appeals/${uuid}/decide`, { method: 'POST', body: input }),
    onSuccess: invalidate,
  })
}
