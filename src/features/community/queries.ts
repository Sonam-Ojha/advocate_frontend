import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiBlob, apiRequest } from '@/lib/api/client'
import type { CommunityAdvocate, CommunityAuthor, CommunityComment, CommunityOverview, CommunityPost, FeedPage, FeedParams, PostInput } from './types'

/** Community data is account-level: everything lives under ['community', …]. */
export const communityKeys = {
  all: ['community'] as const,
  overview: ['community', 'overview'] as const,
  feed: (params: FeedParams) => ['community', 'feed', params] as const,
  post: (uuid: string) => ['community', 'post', uuid] as const,
  comments: (uuid: string) => ['community', 'comments', uuid] as const,
  advocate: (uuid: string) => ['community', 'advocate', uuid] as const,
  following: ['community', 'following'] as const,
  file: (uuid: string) => ['community', 'file', uuid] as const,
}

function feedQuery(params: FeedParams): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && !(key === 'scope' && value === 'all') && !(key === 'sort' && value === 'latest') && !(key === 'page' && value === 1)) {
      search.set(key, String(value))
    }
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export function useCommunityOverview() {
  return useQuery({ queryKey: communityKeys.overview, queryFn: () => apiRequest<CommunityOverview>('/community'), staleTime: 5 * 60_000 })
}

export function useFeed(params: FeedParams) {
  return useQuery({
    queryKey: communityKeys.feed(params),
    queryFn: () => apiRequest<FeedPage>(`/community/posts${feedQuery(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function usePost(uuid: string) {
  return useQuery({ queryKey: communityKeys.post(uuid), queryFn: () => apiRequest<CommunityPost>(`/community/posts/${uuid}`), enabled: uuid !== '', retry: false })
}

export function useComments(uuid: string) {
  return useQuery({
    queryKey: communityKeys.comments(uuid),
    queryFn: () => apiRequest<{ items: CommunityComment[] }>(`/community/posts/${uuid}/comments`),
    enabled: uuid !== '',
  })
}

export function useCommunityAdvocate(uuid: string | undefined) {
  return useQuery({
    queryKey: communityKeys.advocate(uuid ?? ''),
    queryFn: () => apiRequest<CommunityAdvocate>(`/community/advocates/${uuid}`),
    enabled: Boolean(uuid),
    retry: false,
  })
}

export function useFollowing() {
  return useQuery({ queryKey: communityKeys.following, queryFn: () => apiRequest<{ items: CommunityAuthor[] }>('/community/following') })
}

export function usePostFile(uuid: string, enabled: boolean) {
  return useQuery({ queryKey: communityKeys.file(uuid), queryFn: () => apiBlob(`/community/files/${uuid}`), enabled, staleTime: 10 * 60_000, retry: false })
}

export function downloadPostFile(uuid: string) {
  return apiBlob(`/community/files/${uuid}?download=1`)
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: communityKeys.all })
}

export function useCreatePost() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: PostInput) => {
      const form = new FormData()
      form.append('category', input.category)
      form.append('kind', input.kind)
      form.append('title', input.title)
      form.append('body', input.body)
      if (input.no_client_details) form.append('no_client_details', '1')
      for (const file of input.files ?? []) form.append('files[]', file, file.name)
      return apiRequest<CommunityPost>('/community/posts', { method: 'POST', body: form })
    },
    onSuccess: invalidate,
  })
}

export function useUpdatePost(uuid: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (input: Omit<PostInput, 'files'>) =>
      apiRequest<CommunityPost>(`/community/posts/${uuid}`, { method: 'PATCH', body: { ...input, no_client_details: input.no_client_details ? 1 : 0 } }),
    onSuccess: invalidate,
  })
}

export function useDeletePost() {
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (uuid: string) => apiRequest<null>(`/community/posts/${uuid}`, { method: 'DELETE' }), onSuccess: invalidate })
}

/** Like / bookmark: the cached post is updated at once from the answer. */
export function usePostReaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ post, kind, on }: { post: string; kind: 'like' | 'bookmark'; on: boolean }) =>
      apiRequest<{ liked?: boolean; count?: number; bookmarked?: boolean; like_count?: number }>(`/community/posts/${post}/${kind}`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: communityKeys.all }),
  })
}

export function useAddComment(post: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ body, parent }: { body: string; parent?: string | null }) =>
      apiRequest<CommunityComment>(`/community/posts/${post}/comments`, { method: 'POST', body: parent ? { body, parent } : { body } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: communityKeys.all }),
  })
}

export function useCommentActions(post: string) {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: communityKeys.all })
  const update = useMutation({
    mutationFn: ({ comment, body }: { comment: string; body: string }) => apiRequest<CommunityComment>(`/community/comments/${comment}`, { method: 'PATCH', body: { body } }),
    onSuccess: invalidate,
  })
  const remove = useMutation({ mutationFn: (comment: string) => apiRequest<null>(`/community/comments/${comment}`, { method: 'DELETE' }), onSuccess: invalidate })
  const like = useMutation({
    mutationFn: ({ comment, on }: { comment: string; on: boolean }) => apiRequest<unknown>(`/community/comments/${comment}/like`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: communityKeys.comments(post) }),
  })
  const accept = useMutation({
    mutationFn: (comment: string | null) => apiRequest<CommunityPost>(`/community/posts/${post}/accept`, { method: 'POST', body: { comment } }),
    onSuccess: (data) => {
      queryClient.setQueryData(communityKeys.post(post), data)
      void invalidate()
    },
  })
  return { update, remove, like, accept }
}

export function useFollow() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ advocate, on }: { advocate: string; on: boolean }) =>
      apiRequest<CommunityAdvocate>(`/community/advocates/${advocate}/follow`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (data) => {
      queryClient.setQueryData(communityKeys.advocate(data.uuid), data)
      void queryClient.invalidateQueries({ queryKey: communityKeys.following })
      void queryClient.invalidateQueries({ queryKey: ['community', 'feed'] })
    },
  })
}
