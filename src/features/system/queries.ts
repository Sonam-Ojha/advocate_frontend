import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '@/lib/api/client'
import type { HealthReport, PublicConfig } from '@/lib/api/types'

export const systemKeys = {
  health: ['system', 'health'] as const,
  config: ['system', 'config'] as const,
}

export function useHealth() {
  return useQuery({
    queryKey: systemKeys.health,
    queryFn: () => apiRequest<HealthReport>('/health'),
    retry: false,
    refetchOnWindowFocus: false,
  })
}

export function usePublicConfig() {
  return useQuery({
    queryKey: systemKeys.config,
    queryFn: () => apiRequest<PublicConfig>('/config'),
    staleTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  })
}
