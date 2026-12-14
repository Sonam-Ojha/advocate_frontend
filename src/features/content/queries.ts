import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { queryString } from '@/features/admin/queries'
import type { PublicPage } from '@/features/admin/content/types'
import type { Paginated } from '@/features/practice/types'
import { usePublicConfig } from '@/features/system/queries'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { FeedbackOptions, FeedbackUserItem, SupportOptions, UserAnnouncement, UserTicketDetail, UserTicketSummary } from './types'

/** Query keys of the user side of announcements, support and feedback. */
export const contentKeys = {
  announcements: ['announcements'] as const,
  support: ['support'] as const,
  supportOptions: ['support', 'options'] as const,
  tickets: (filters: object) => ['support', 'tickets', filters] as const,
  ticket: (uuid: string) => ['support', 'ticket', uuid] as const,
  feedback: ['feedback'] as const,
  feedbackList: (page: number) => ['feedback', 'list', page] as const,
  feedbackItem: (uuid: string) => ['feedback', 'item', uuid] as const,
  publicPages: (locale: string) => ['public-pages', locale] as const,
  publicPage: (key: string, locale: string) => ['public-pages', key, locale] as const,
}

// ── Announcements ──

export function useMyAnnouncements(enabled = true) {
  return useQuery({
    queryKey: contentKeys.announcements,
    queryFn: () => apiRequest<{ items: UserAnnouncement[] }>('/announcements'),
    enabled,
    staleTime: 5 * 60_000,
  })
}

/** seen / acknowledge / dismiss; refreshes the list (a dismissed announcement leaves it). */
export function useAnnouncementReceipt() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ uuid, action }: { uuid: string; action: 'seen' | 'acknowledge' | 'dismiss' }) =>
      (await apiEnvelope<UserAnnouncement | null>(`/announcements/${uuid}/${action}`, { method: 'POST' })).message,
    onSuccess: (_message, { action }) => {
      if (action !== 'seen') void queryClient.invalidateQueries({ queryKey: contentKeys.announcements })
    },
  })
}

/** Marks the given announcements seen, once each per page load. */
export function useMarkSeen(items: UserAnnouncement[]) {
  const { mutate } = useAnnouncementReceipt()
  const marked = useRef(new Set<string>())
  const key = items
    .filter((item) => !item.seen_at)
    .map((item) => item.uuid)
    .join(',')
  useEffect(() => {
    if (!key) return
    for (const uuid of key.split(',')) {
      if (marked.current.has(uuid)) continue
      marked.current.add(uuid)
      mutate({ uuid, action: 'seen' })
    }
  }, [key, mutate])
}

// ── Support tickets ──

export function useSupportOptions() {
  // Phase 19 (D6): the support attachment limit set in the console (`app.uploads.support`) wins when the server sends it.
  const mb = usePublicConfig().data?.app?.uploads?.support
  return useQuery({
    queryKey: contentKeys.supportOptions,
    queryFn: () => apiRequest<SupportOptions>('/support/options'),
    staleTime: 5 * 60_000,
    select: (data) => (typeof mb === 'number' && mb > 0 ? { ...data, max_upload_mb: mb } : data),
  })
}

export function useMyTickets(filters: { status?: string; page?: number }) {
  return useQuery({
    queryKey: contentKeys.tickets(filters),
    queryFn: () => apiRequest<Paginated<UserTicketSummary> & { options: SupportOptions }>(`/support/tickets${queryString(filters)}`),
    placeholderData: keepPreviousData,
  })
}

export function useMyTicket(uuid: string) {
  return useQuery({ queryKey: contentKeys.ticket(uuid), queryFn: () => apiRequest<UserTicketDetail>(`/support/tickets/${uuid}`) })
}

/** Builds the multipart body of a ticket or a reply (`files[]`). */
export function ticketForm(fields: Record<string, string>, files: File[]): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  for (const file of files) form.append('files[]', file)
  return form
}

/** A support write (create, reply, reopen, rate): returns the ticket and the server's message; refreshes my tickets. */
export function useSupportWrite<V>(request: (vars: V) => { path: string; body?: FormData | object }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (vars: V) => {
      const { path, body } = request(vars)
      const envelope = await apiEnvelope<UserTicketDetail>(path, { method: 'POST', body })
      return { ticket: envelope.data, message: envelope.message }
    },
    onSuccess: ({ ticket }) => {
      queryClient.setQueryData(contentKeys.ticket(ticket.uuid), ticket)
      void queryClient.invalidateQueries({ queryKey: ['support', 'tickets'] })
    },
  })
}

// ── Feedback ──

export function useMyFeedback(page: number) {
  return useQuery({
    queryKey: contentKeys.feedbackList(page),
    queryFn: () => apiRequest<Paginated<FeedbackUserItem> & { options: FeedbackOptions }>(`/feedback${queryString({ page })}`),
    placeholderData: keepPreviousData,
  })
}

export function useMyFeedbackItem(uuid: string) {
  return useQuery({ queryKey: contentKeys.feedbackItem(uuid), queryFn: () => apiRequest<FeedbackUserItem>(`/feedback/${uuid}`) })
}

export function useSendFeedback() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { type: string; category: string; title: string; description: string }) => {
      const envelope = await apiEnvelope<FeedbackUserItem>('/feedback', { method: 'POST', body: input })
      return { item: envelope.data, message: envelope.message }
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: contentKeys.feedback }),
  })
}

// ── Public pages ──

/** Published pages (titles only) in a language; drafts never come from this endpoint. */
export function usePublicPages(locale: string, enabled = true) {
  return useQuery({
    queryKey: contentKeys.publicPages(locale),
    queryFn: () => apiRequest<{ items: Omit<PublicPage, 'body'>[] }>(`/pages${queryString({ locale })}`),
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function usePublicPage(key: string, locale: string) {
  return useQuery({
    queryKey: contentKeys.publicPage(key, locale),
    queryFn: () => apiRequest<PublicPage>(`/pages/${key}${queryString({ locale })}`),
    staleTime: 5 * 60_000,
  })
}
