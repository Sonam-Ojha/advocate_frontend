import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '@/features/auth/context'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import { adminConsoleKeys, queryString } from '../queries'
import type {
  AdminFeedbackItem,
  AdminTicketDetail,
  AdminTicketSummary,
  CmsPageDetail,
  CmsPageOverview,
  CmsPreview,
  CmsVersion,
  FeedbackFilters,
  SupportAdminOptions,
  SupportStatistics,
  TicketFilters,
} from './types'

/** Query keys of the content and support modules (inside `['admin-console']`, so every console write refreshes them). */
export const adminContentKeys = {
  all: ['admin-console', 'content'] as const,
  tickets: (filters: object) => ['admin-console', 'content', 'tickets', filters] as const,
  ticket: (uuid: string) => ['admin-console', 'content', 'ticket', uuid] as const,
  supportOptions: () => ['admin-console', 'content', 'support-options'] as const,
  supportStatistics: () => ['admin-console', 'content', 'support-statistics'] as const,
  feedbackList: (filters: object) => ['admin-console', 'content', 'feedback', filters] as const,
  feedbackItem: (uuid: string) => ['admin-console', 'content', 'feedback-item', uuid] as const,
  pages: () => ['admin-console', 'content', 'pages'] as const,
  page: (key: string) => ['admin-console', 'content', 'page', key] as const,
  pagePreview: (key: string, version: string | null) => ['admin-console', 'content', 'page', key, 'preview', version] as const,
  version: (uuid: string) => ['admin-console', 'content', 'version', uuid] as const,
}

export function useAdminTickets(filters: TicketFilters) {
  return useQuery({
    queryKey: adminContentKeys.tickets(filters),
    queryFn: () => apiRequest<Paginated<AdminTicketSummary> & { options: SupportAdminOptions }>(`/admin/support/tickets${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminTicket(uuid: string) {
  return useQuery({ queryKey: adminContentKeys.ticket(uuid), queryFn: () => apiRequest<AdminTicketDetail>(`/admin/support/tickets/${uuid}`) })
}

export function useSupportAdminOptions() {
  return useQuery({ queryKey: adminContentKeys.supportOptions(), queryFn: () => apiRequest<SupportAdminOptions>('/admin/support/options'), staleTime: 60_000 })
}

export function useSupportStatistics() {
  return useQuery({ queryKey: adminContentKeys.supportStatistics(), queryFn: () => apiRequest<SupportStatistics>('/admin/support/statistics') })
}

interface FeedbackOptions {
  types: string[]
  categories: string[]
  statuses: string[]
  priorities: string[]
}

export function useAdminFeedbackList(filters: FeedbackFilters, enabled = true) {
  return useQuery({
    queryKey: adminContentKeys.feedbackList(filters),
    queryFn: () => apiRequest<Paginated<AdminFeedbackItem> & { options: FeedbackOptions }>(`/admin/feedback${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useAdminFeedbackItem(uuid: string) {
  return useQuery({ queryKey: adminContentKeys.feedbackItem(uuid), queryFn: () => apiRequest<AdminFeedbackItem>(`/admin/feedback/${uuid}`) })
}

export function useCmsPages() {
  return useQuery({ queryKey: adminContentKeys.pages(), queryFn: () => apiRequest<{ items: CmsPageOverview[] }>('/admin/cms/pages') })
}

export function useCmsPage(key: string) {
  return useQuery({ queryKey: adminContentKeys.page(key), queryFn: () => apiRequest<CmsPageDetail>(`/admin/cms/pages/${key}`) })
}

export function useCmsPreview(key: string, version: string | null, enabled: boolean) {
  return useQuery({
    queryKey: adminContentKeys.pagePreview(key, version),
    queryFn: () => apiRequest<CmsPreview>(`/admin/cms/pages/${key}/preview${queryString({ version })}`),
    enabled,
  })
}

export function useCmsVersion(uuid: string | null) {
  return useQuery({
    queryKey: adminContentKeys.version(uuid ?? ''),
    queryFn: () => apiRequest<CmsVersion>(`/admin/cms/versions/${uuid}`),
    enabled: Boolean(uuid),
  })
}

/**
 * A content-module write that also returns the server's data (a new draft): the server's
 * translated message and data, then the console lists and `auth/me` are refreshed.
 */
export function useContentWrite<V, T = unknown>(request: (vars: V) => { path: string; method: string; body?: unknown }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: V) => {
      const { path, method, body } = request(vars)
      const envelope = await apiEnvelope<T>(path, { method, body })
      return { data: envelope.data, message: envelope.message }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}
