import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import type { Appealable, MyAppeal } from './types'

export const appealKeys = {
  all: ['appeals'] as const,
  list: (page: number) => ['appeals', 'list', page] as const,
  appealable: ['appeals', 'appealable'] as const,
}

export function useMyAppeals(page: number) {
  return useQuery({ queryKey: appealKeys.list(page), queryFn: () => apiRequest<Paginated<MyAppeal>>(`/appeals?page=${page}`), placeholderData: keepPreviousData })
}

export function useAppealable() {
  return useQuery({ queryKey: appealKeys.appealable, queryFn: () => apiRequest<Appealable>('/appeals/appealable') })
}

export function useSendAppeal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { subject_type: 'restriction' | 'action'; subject: string; statement: string }) => apiRequest<MyAppeal>('/appeals', { method: 'POST', body: input }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: appealKeys.all }),
  })
}

export function useWithdrawAppeal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (uuid: string) => apiRequest<MyAppeal>(`/appeals/${uuid}/withdraw`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: appealKeys.all }),
  })
}
