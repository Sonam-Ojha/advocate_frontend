import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiRequest } from '@/lib/api/client'
import { SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH, type SearchGroups, type SearchPage, type SearchType } from './types'

export const searchKeys = {
  all: ['search'] as const,
  groups: (q: string) => ['search', 'groups', q] as const,
  type: (q: string, type: SearchType, page: number) => ['search', type, q, page] as const,
}

/** Trimmed and cut to the server's limit; empty when shorter than the minimum. */
export function normaliseQuery(raw: string): string {
  const q = raw.trim().slice(0, SEARCH_MAX_LENGTH)
  return q.length >= SEARCH_MIN_LENGTH ? q : ''
}

function query(params: Record<string, string | number>) {
  return new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()
}

/** Up to five results of every type the account may search. */
export function useSearchGroups(q: string, enabled = true) {
  return useQuery({
    queryKey: searchKeys.groups(q),
    queryFn: ({ signal }) => apiRequest<SearchGroups>(`/search?${query({ q })}`, { signal }),
    enabled: enabled && q !== '',
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  })
}

/** One type, paginated (`per_page` ≤ 25). */
export function useSearchType(q: string, type: SearchType | null, page = 1, perPage = 15) {
  return useQuery({
    queryKey: searchKeys.type(q, type ?? 'cases', page),
    queryFn: ({ signal }) => apiRequest<SearchPage>(`/search?${query({ q, type: type ?? '', page, per_page: perPage })}`, { signal }),
    enabled: q !== '' && type !== null,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  })
}
