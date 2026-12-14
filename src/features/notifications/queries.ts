import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryString, type ListParams } from '@/features/practice/queries'
import { dashboardKeys } from '@/features/dashboard/queries'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { DeliveryPage, InAppNotification, InAppNotifications, NotificationPreferences, NotificationPreferencesInput } from './types'

export const notificationKeys = {
  preferences: ['account', 'notification-preferences'] as const,
  deliveries: (params: ListParams) => ['account', 'notification-deliveries', params] as const,
  /** The bell (Phase 14): recent in-app notifications and the unread count. */
  inApp: ['account', 'notifications'] as const,
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences,
    queryFn: () => apiRequest<NotificationPreferences>('/account/notification-preferences'),
  })
}

export function useSaveNotificationPreferences() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NotificationPreferencesInput) =>
      apiRequest<NotificationPreferences>('/account/notification-preferences', { method: 'PUT', body: input }),
    onSuccess: (data) => queryClient.setQueryData(notificationKeys.preferences, data),
  })
}

/** Delivery history, newest first (channel, status, page). */
export function useNotificationDeliveries(params: ListParams) {
  return useQuery({
    queryKey: notificationKeys.deliveries(params),
    queryFn: () => apiRequest<DeliveryPage>(`/account/notification-deliveries${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

/** Recent in-app notifications for the header bell (refreshed on focus and when the bell opens). */
export function useInAppNotifications(enabled = true) {
  return useQuery({
    queryKey: notificationKeys.inApp,
    queryFn: async (): Promise<InAppNotifications> => {
      const envelope = await apiEnvelope<InAppNotification[]>('/account/notifications')
      return { items: envelope.data, unread_count: Number(envelope.meta?.unread_count ?? 0) }
    },
    enabled,
    retry: false,
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => apiEnvelope<InAppNotification>(`/account/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: (envelope, id) => {
      queryClient.setQueryData<InAppNotifications>(notificationKeys.inApp, (current) =>
        current
          ? {
              items: current.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
              unread_count: Number(envelope.meta?.unread_count ?? Math.max(0, current.unread_count - 1)),
            }
          : current,
      )
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}

export function useMarkAllInAppRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiRequest<null>('/account/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      queryClient.setQueryData<InAppNotifications>(notificationKeys.inApp, (current) =>
        current ? { items: current.items.map((item) => ({ ...item, read: true })), unread_count: 0 } : current,
      )
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}
