import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { BoardItem, BoardPage, BoardStatus } from './types'

export const featureBoardKeys = {
  all: ['feature-board'] as const,
  list: (params: object) => ['feature-board', 'list', params] as const,
}

export function useFeatureBoard(params: { status: BoardStatus | ''; sort: 'top' | 'new'; page: number }) {
  const search = new URLSearchParams({ sort: params.sort, page: String(params.page), per_page: '20' })
  if (params.status) search.set('status', params.status)
  return useQuery({
    queryKey: featureBoardKeys.list(params),
    queryFn: () => apiRequest<BoardPage>(`/feature-board?${search.toString()}`),
    placeholderData: keepPreviousData,
  })
}

/** Vote or take a vote back; the server answers with the item's new count, and the lists are refreshed. */
export function useBoardVote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ uuid, vote }: { uuid: string; vote: boolean }) =>
      (await apiEnvelope<BoardItem>(`/feature-board/${uuid}/vote`, { method: vote ? 'POST' : 'DELETE' })).data,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: featureBoardKeys.all }),
  })
}
