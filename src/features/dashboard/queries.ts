import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '@/lib/api/client'
import type { AdvocateDashboardData } from './types'

export const dashboardKeys = {
  all: ['dashboard'] as const,
  advocate: ['dashboard', 'advocate'] as const,
  client: ['dashboard', 'client'] as const,
}

export function useAdvocateDashboard() {
  return useQuery({
    queryKey: dashboardKeys.advocate,
    queryFn: () => apiRequest<AdvocateDashboardData>('/dashboard/advocate'),
  })
}

/** Marks every notification as read, then refreshes the dashboards. */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiRequest<null>('/account/notifications/read-all', { method: 'POST' }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
        // The header bell (Phase 14).
        queryClient.invalidateQueries({ queryKey: ['account', 'notifications'] }),
      ]),
  })
}
