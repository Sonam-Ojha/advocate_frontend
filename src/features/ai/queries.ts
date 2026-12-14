import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import { EMPTY_LIVE_ANSWER, isStreamedTurnError, runAiTurn, turnConversation, type LiveAnswer } from './stream'
import type { AiConversation, AiConversationDetail, AiLanguage, AiLibraryEntry, AiStartInput, AiStatus, AiTurnInput } from './types'

/** Every AI query lives under ['ai'] (the Super Admin queries too, see adminQueries.ts). */
export const aiKeys = {
  all: ['ai'] as const,
  status: ['ai', 'status'] as const,
  lists: ['ai', 'conversations'] as const,
  list: (params: ListParams) => ['ai', 'conversations', params] as const,
  conversation: (uuid: string) => ['ai', 'conversation', uuid] as const,
  /** Reference library entry opened from a verified citation (Phase 10). */
  libraryEntry: (uuid: string, section: string) => ['ai', 'library', uuid, section] as const,
}

export function useAiStatus() {
  return useQuery({ queryKey: aiKeys.status, queryFn: () => apiRequest<AiStatus>('/ai/status') })
}

/** After a chat turn or a change: conversation lists, status (usage) and the dashboards. */
function useInvalidateAi() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: aiKeys.lists }),
      queryClient.invalidateQueries({ queryKey: aiKeys.status }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ])
}

/** Confirm (`true`) or withdraw (`false`) that messages may go to an external provider. */
export function useAiConsent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (accept: boolean) =>
      apiRequest<AiStatus>('/ai/consent', accept ? { method: 'POST', body: { accepted: true } } : { method: 'DELETE' }),
    onSuccess: (status) => {
      queryClient.setQueryData(aiKeys.status, status)
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}

/** search, kind, case, document, page → newest activity first. */
export function useAiConversations(params: ListParams) {
  return useQuery({
    queryKey: aiKeys.list(params),
    queryFn: () => apiRequest<Paginated<AiConversation>>(`/ai/conversations${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAiConversation(uuid: string) {
  return useQuery({
    queryKey: aiKeys.conversation(uuid),
    queryFn: () => apiRequest<AiConversationDetail>(`/ai/conversations/${uuid}`),
    enabled: uuid !== '',
  })
}

/**
 * The answer as it streams in, and the stop button: one AbortController per
 * turn; leaving the page stops reading too (the server still stores the answer).
 */
function useLiveAnswer() {
  const [live, setLive] = useState<LiveAnswer>(EMPTY_LIVE_ANSWER)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  const begin = useCallback(() => {
    controller.current?.abort()
    const next = new AbortController()
    controller.current = next
    setLive(EMPTY_LIVE_ANSWER)
    return next.signal
  }, [])
  const stop = useCallback(() => controller.current?.abort(), [])
  return { live, setLive, begin, stop }
}

/** The JSON body of a turn: only the fields that are set (a plain question stays `{content}`). */
function turnBody<T extends object>(input: T): Partial<T> {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value !== '')) as Partial<T>
}

/**
 * Starts a conversation with its first question or prepared task (streamed:
 * `live` holds the answer so far, `stop()` stops reading).
 */
export function useStartAiConversation() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateAi()
  const { live, setLive, begin, stop } = useLiveAnswer()
  const mutation = useMutation({
    mutationFn: (input: AiStartInput) => runAiTurn('/ai/conversations', turnBody(input), begin(), { onUpdate: setLive }),
    onSuccess: (turn) => {
      queryClient.setQueryData(aiKeys.conversation(turn.conversation.uuid), turn)
      void invalidate()
    },
    onError: (error) => {
      // A refused turn (limit, consent) changes nothing but the status may be stale;
      // a stopped or failed stream did store the question.
      if (turnConversation(error)) void invalidate()
      else void queryClient.invalidateQueries({ queryKey: aiKeys.status })
    },
  })
  return { ...mutation, live, stop }
}

/** Sends a question or task in an existing conversation; appends both new messages to the cache. */
export function useSendAiMessage(uuid: string) {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateAi()
  const { live, setLive, begin, stop } = useLiveAnswer()
  const mutation = useMutation({
    mutationFn: (input: AiTurnInput) => runAiTurn(`/ai/conversations/${uuid}/messages`, turnBody(input), begin(), { onUpdate: setLive }),
    onSuccess: (turn) => {
      queryClient.setQueryData<AiConversationDetail>(aiKeys.conversation(uuid), (old) => ({
        conversation: turn.conversation,
        messages: [...(old?.messages ?? []), ...turn.messages],
      }))
      void invalidate()
    },
    onError: (error) => {
      if (isStreamedTurnError(error)) {
        void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(uuid) })
        void invalidate()
      } else {
        void queryClient.invalidateQueries({ queryKey: aiKeys.status })
      }
    },
  })
  return { ...mutation, live, stop }
}

/** Read-only library entry (advocates) — one section when `section` is given. */
export function useAiLibraryEntry(uuid: string, section: string, enabled = true) {
  return useQuery({
    queryKey: aiKeys.libraryEntry(uuid, section),
    queryFn: () => apiRequest<AiLibraryEntry>(`/ai/library/${uuid}${queryString({ section })}`),
    enabled: enabled && uuid !== '',
    staleTime: 5 * 60_000,
  })
}

export function useUpdateAiConversation(uuid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { title?: string; language?: AiLanguage }) =>
      apiRequest<AiConversation>(`/ai/conversations/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: (conversation) => {
      queryClient.setQueryData<AiConversationDetail>(aiKeys.conversation(uuid), (old) => (old ? { ...old, conversation } : old))
      void queryClient.invalidateQueries({ queryKey: aiKeys.lists })
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}

export function useDeleteAiConversation() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateAi()
  return useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/ai/conversations/${uuid}`, { method: 'DELETE' }),
    onSuccess: (_data, uuid) => {
      queryClient.removeQueries({ queryKey: aiKeys.conversation(uuid) })
      void invalidate()
    },
  })
}
