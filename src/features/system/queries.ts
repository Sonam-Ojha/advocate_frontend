import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '@/lib/api/client'
import type { PublicConfig } from '@/lib/api/types'

export const systemKeys = {
  config: ['system', 'config'] as const,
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
