import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { apiBlob, ApiError, apiRequest } from '@/lib/api/client'
import { getRealtimeStatus, realtimeConfigured, subscribeRealtimeStatus } from '@/lib/realtime'
import { appendPage, mergeMessages, prependPage } from './cache'
import { messageForm, Outbox } from './outbox'
import type {
  BlockedPerson,
  ChatSettings,
  Contact,
  ConversationDetail,
  ConversationFilter,
  ConversationSettingsInput,
  Conversation,
  GroupInput,
  GroupInvitation,
  GroupRequest,
  GroupSummary,
  InboxPage,
  MediaItem,
  Message,
  MessagePage,
  MessagesState,
  OutgoingMessage,
  PublicGroup,
  ChatPaginated,
  ReportInput,
  SearchHit,
  TypingState,
  UnreadCounts,
} from './types'

/**
 * Chat is account-level (not practice data): everything lives under ['chat', …].
 * Messages are kept as `MessagesState` (oldest first) and patched by real-time
 * events; a refetch of a loaded conversation only asks for what is newer
 * (`after=`), so older pages stay.
 */
export const chatKeys = {
  all: ['chat'] as const,
  inboxAll: ['chat', 'inbox'] as const,
  inbox: (filter: ConversationFilter, q: string) => ['chat', 'inbox', filter, q] as const,
  unread: ['chat', 'unread'] as const,
  contacts: (q: string) => ['chat', 'contacts', q] as const,
  conversation: (uuid: string) => ['chat', 'conversation', uuid] as const,
  messages: (uuid: string) => ['chat', 'messages', uuid] as const,
  typing: (uuid: string) => ['chat', 'typing', uuid] as const,
  media: (uuid: string, kind: string) => ['chat', 'media', uuid, kind] as const,
  attachment: (uuid: string) => ['chat', 'attachment', uuid] as const,
  search: (q: string) => ['chat', 'search', q] as const,
  settings: ['chat', 'settings'] as const,
  blocks: ['chat', 'blocks'] as const,
  groupsAll: ['chat', 'groups'] as const,
  discover: (q: string) => ['chat', 'groups', 'discover', q] as const,
  group: (uuid: string) => ['chat', 'groups', 'group', uuid] as const,
  groupPhoto: (uuid: string, version: number | null) => ['chat', 'groups', 'photo', uuid, version] as const,
  requests: (uuid: string) => ['chat', 'groups', 'requests', uuid] as const,
  invitations: ['chat', 'groups', 'invitations'] as const,
}

const base = '/chat'
const PAGE = 30

// ── Real-time status (polling fallback) ───────────────────────────────────

/** True while the real-time connection is up; otherwise the open conversation is polled. */
export function useRealtimeConnected(): boolean {
  return useSyncExternalStore(subscribeRealtimeStatus, () => getRealtimeStatus() === 'connected', () => false)
}

/** Refresh interval of the open conversation: 20 s, only without real-time (and only while the tab is visible). */
export const POLL_MS = 20_000

// ── Inbox, unread, contacts ───────────────────────────────────────────────

export function useInbox(filter: ConversationFilter, q: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: chatKeys.inbox(filter, q),
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ filter, page: String(pageParam) })
      if (q.trim() !== '') query.set('q', q.trim())
      return apiRequest<InboxPage>(`${base}/conversations?${query}`)
    },
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.page < last.pagination.last_page ? last.pagination.page + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useChatUnread(enabled = true) {
  return useQuery({ queryKey: chatKeys.unread, queryFn: () => apiRequest<UnreadCounts>(`${base}/unread`), enabled, retry: false })
}

export function useContacts(q: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.contacts(q),
    queryFn: () => apiRequest<{ items: Contact[] }>(`${base}/contacts${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

function useInvalidateInbox() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll }),
      queryClient.invalidateQueries({ queryKey: chatKeys.unread }),
    ])
}

/** Opens (or returns) the one direct conversation with a person. */
export function useOpenDirect() {
  const invalidate = useInvalidateInbox()
  return useMutation({
    mutationFn: (user: string) => apiRequest<Conversation>(`${base}/conversations/direct`, { method: 'POST', body: { user } }),
    onSuccess: invalidate,
  })
}

/** The case thread: advocates in the selected practice, clients from their portal. */
export function useOpenCaseConversation(as: 'advocate' | 'client') {
  const invalidate = useInvalidateInbox()
  return useMutation({
    mutationFn: (caseUuid: string) =>
      apiRequest<Conversation>(as === 'advocate' ? `${base}/cases/${caseUuid}/conversation` : `${base}/my-cases/${caseUuid}/conversation`, {
        method: 'POST',
      }),
    onSuccess: invalidate,
  })
}

// ── One conversation ──────────────────────────────────────────────────────

export function useConversation(uuid: string) {
  return useQuery({
    queryKey: chatKeys.conversation(uuid),
    queryFn: () => apiRequest<ConversationDetail>(`${base}/conversations/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  })
}

async function fetchMessages(queryClient: QueryClient, uuid: string, me: string | null): Promise<MessagesState> {
  const current = queryClient.getQueryData<MessagesState>(chatKeys.messages(uuid))
  const last = current?.items.at(-1)
  if (current && last) {
    // Catch up from the newest cached message (reconnect, focus, polling): older pages stay loaded.
    try {
      let state = current
      let after = last.uuid
      for (let round = 0; round < 5; round += 1) {
        const page = await apiRequest<MessagePage>(`${base}/conversations/${uuid}/messages?after=${after}&limit=100`)
        state = appendPage(state, page, me)
        const newest = page.items.at(-1)
        if (!page.has_more || !newest) break
        after = newest.uuid
      }
      return state
    } catch (error) {
      if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 422)) throw error
    }
  }
  const page = await apiRequest<MessagePage>(`${base}/conversations/${uuid}/messages?limit=${PAGE}`)
  return { items: mergeMessages([], page.items, me), has_more: page.has_more }
}

export function useMessages(uuid: string, me: string | null) {
  const queryClient = useQueryClient()
  const connected = useRealtimeConnected()
  return useQuery({
    queryKey: chatKeys.messages(uuid),
    queryFn: () => fetchMessages(queryClient, uuid, me),
    enabled: uuid !== '',
    retry: false,
    refetchInterval: connected ? false : POLL_MS,
    refetchIntervalInBackground: false,
  })
}

/** Loads the page before the oldest cached message. */
export function useLoadOlder(uuid: string, me: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const state = queryClient.getQueryData<MessagesState>(chatKeys.messages(uuid))
      const first = state?.items[0]
      if (!state || !first) return
      const page = await apiRequest<MessagePage>(`${base}/conversations/${uuid}/messages?before=${first.uuid}&limit=${PAGE}`)
      queryClient.setQueryData<MessagesState>(chatKeys.messages(uuid), (current) => (current ? prependPage(current, page, me) : current))
    },
  })
}

export function useTyping(uuid: string) {
  return useQuery<TypingState>({ queryKey: chatKeys.typing(uuid), queryFn: () => ({}), staleTime: Infinity, enabled: uuid !== '' })
}

export function useConversationSettings(uuid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ConversationSettingsInput) => apiRequest<Conversation>(`${base}/conversations/${uuid}/settings`, { method: 'PATCH', body: input }),
    onSuccess: (conversation) => {
      queryClient.setQueryData<ConversationDetail>(chatKeys.conversation(uuid), (detail) => (detail ? { ...detail, ...conversation } : detail))
      void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll })
      void queryClient.invalidateQueries({ queryKey: chatKeys.unread })
    },
  })
}

export function useMarkRead(uuid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (message: string | null) =>
      apiRequest<{ unread_count: number; unread: UnreadCounts }>(`${base}/conversations/${uuid}/read`, { method: 'POST', body: message ? { message } : {} }),
    onSuccess: (result) => {
      queryClient.setQueryData(chatKeys.unread, result.unread)
      queryClient.setQueriesData<{ pages: InboxPage[]; pageParams: unknown[] }>({ queryKey: chatKeys.inboxAll }, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                unread: result.unread,
                items: page.items.map((item) => (item.uuid === uuid ? { ...item, unread_count: result.unread_count } : item)),
              })),
            }
          : data,
      )
    },
  })
}

export function markDelivered(uuid: string, message: string) {
  return apiRequest<null>(`${base}/conversations/${uuid}/delivered`, { method: 'POST', body: { message } })
}

export function sendTyping(uuid: string) {
  return apiRequest<null>(`${base}/conversations/${uuid}/typing`, { method: 'POST' })
}

export function sendHeartbeat() {
  return apiRequest<null>(`${base}/heartbeat`, { method: 'POST' })
}

function useUpdateCachedMessage(uuid: string, me: string | null) {
  const queryClient = useQueryClient()
  return (message: Message) =>
    queryClient.setQueryData<MessagesState>(chatKeys.messages(uuid), (state) =>
      state ? { ...state, items: mergeMessages(state.items, [message], me) } : state,
    )
}

export function useEditMessage(conversation: string, me: string | null) {
  const update = useUpdateCachedMessage(conversation, me)
  return useMutation({
    mutationFn: ({ message, body }: { message: string; body: string }) => apiRequest<Message>(`${base}/messages/${message}`, { method: 'PATCH', body: { body } }),
    onSuccess: update,
  })
}

export function useDeleteMessage(conversation: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (message: string) => apiRequest<null>(`${base}/messages/${message}`, { method: 'DELETE' }),
    onSuccess: (_data, message) => {
      queryClient.setQueryData<MessagesState>(chatKeys.messages(conversation), (state) =>
        state
          ? { ...state, items: state.items.map((item) => (item.uuid === message ? { ...item, deleted: true, body: null, attachments: [], reactions: [] } : item)) }
          : state,
      )
      void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll })
    },
  })
}

export function useReact(conversation: string, me: string | null) {
  const update = useUpdateCachedMessage(conversation, me)
  return useMutation({
    mutationFn: ({ message, emoji }: { message: string; emoji: string | null }) =>
      emoji === null
        ? apiRequest<Message>(`${base}/messages/${message}/reactions`, { method: 'DELETE' })
        : apiRequest<Message>(`${base}/messages/${message}/reactions`, { method: 'POST', body: { emoji } }),
    onSuccess: update,
  })
}

export function usePinMessage(conversation: string, me: string | null) {
  const update = useUpdateCachedMessage(conversation, me)
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ message, pinned }: { message: string; pinned: boolean }) =>
      apiRequest<Message>(`${base}/messages/${message}/pin`, { method: pinned ? 'POST' : 'DELETE' }),
    onSuccess: (message) => {
      update(message)
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(conversation) })
    },
  })
}

export function useForwardMessage() {
  const invalidate = useInvalidateInbox()
  return useMutation({
    mutationFn: ({ message, conversations }: { message: string; conversations: string[] }) =>
      apiRequest<{ count: number }>(`${base}/messages/${message}/forward`, { method: 'POST', body: { conversations } }),
    onSuccess: invalidate,
  })
}

export function useMedia(uuid: string, kind: 'image' | 'document' | 'audio', enabled = true) {
  return useQuery({
    queryKey: chatKeys.media(uuid, kind),
    queryFn: () => apiRequest<ChatPaginated<MediaItem>>(`${base}/conversations/${uuid}/media?kind=${kind}&per_page=50`),
    enabled: enabled && uuid !== '',
  })
}

/** A protected attachment as a blob (images are shown through an object URL). */
export function useAttachmentBlob(uuid: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.attachment(uuid),
    queryFn: () => apiBlob(`${base}/attachments/${uuid}`),
    enabled,
    staleTime: 10 * 60_000,
    gcTime: 5 * 60_000,
    retry: false,
  })
}

export function downloadAttachment(uuid: string) {
  return apiBlob(`${base}/attachments/${uuid}?download=1`)
}

export function useChatSearch(q: string) {
  const term = q.trim()
  return useQuery({
    queryKey: chatKeys.search(term),
    queryFn: () => apiRequest<{ items: SearchHit[] }>(`${base}/search?q=${encodeURIComponent(term)}`),
    enabled: term.length >= 2,
    placeholderData: keepPreviousData,
  })
}

// ── Settings, blocks, reports ─────────────────────────────────────────────

export function useChatSettings(enabled = true) {
  return useQuery({ queryKey: chatKeys.settings, queryFn: () => apiRequest<ChatSettings>(`${base}/settings`), staleTime: 5 * 60_000, enabled })
}

export function useSaveChatSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<Pick<ChatSettings, 'last_seen_visibility' | 'read_receipts'>>) =>
      apiRequest<ChatSettings>(`${base}/settings`, { method: 'PUT', body: input }),
    onSuccess: (data) => queryClient.setQueryData(chatKeys.settings, data),
  })
}

export function useBlocks(enabled = true) {
  return useQuery({ queryKey: chatKeys.blocks, queryFn: () => apiRequest<{ items: BlockedPerson[] }>(`${base}/blocks`), enabled })
}

export function useBlock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ user, blocked }: { user: string; blocked: boolean }) =>
      blocked ? apiRequest<null>(`${base}/blocks`, { method: 'POST', body: { user } }) : apiRequest<null>(`${base}/blocks/${user}`, { method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: chatKeys.blocks }),
        queryClient.invalidateQueries({ queryKey: ['chat', 'conversation'] }),
      ]),
  })
}

export function useReport() {
  return useMutation({
    mutationFn: (input: ReportInput) => apiRequest<{ uuid: string }>('/reports', { method: 'POST', body: input }),
  })
}

// ── Outgoing messages (offline queue) ─────────────────────────────────────

let outbox: Outbox | null = null
let outboxClient: QueryClient | null = null
let outboxMe: string | null = null

function sendOutgoing(message: OutgoingMessage): Promise<Message> {
  return apiRequest<Message>(`${base}/conversations/${message.conversation}/messages`, { method: 'POST', body: messageForm(message) })
}

/** The page's single outbox, bound to the current query client and user. */
export function getOutbox(queryClient: QueryClient, me: string | null): Outbox {
  outboxClient = queryClient
  outboxMe = me
  if (!outbox) {
    outbox = new Outbox(sendOutgoing, (message, outgoing) => {
      outboxClient?.setQueryData<MessagesState>(chatKeys.messages(outgoing.conversation), (state) =>
        state ? { ...state, items: mergeMessages(state.items, [message], outboxMe) } : state,
      )
      void outboxClient?.invalidateQueries({ queryKey: chatKeys.inboxAll })
    })
  }
  return outbox
}

export function useOutbox(me: string | null): Outbox {
  return getOutbox(useQueryClient(), me)
}

/** Sign-out (and tests): unsent messages are dropped, never stored. */
export function clearOutbox(): void {
  outbox = null
  outboxClient = null
  outboxMe = null
}

// ── Groups ────────────────────────────────────────────────────────────────

function useInvalidateGroups() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chatKeys.groupsAll }),
      queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll }),
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversation'] }),
    ])
}

export function useCreateGroup() {
  const invalidate = useInvalidateGroups()
  return useMutation({
    mutationFn: (input: GroupInput) => apiRequest<Conversation>(`${base}/groups`, { method: 'POST', body: input }),
    onSuccess: invalidate,
  })
}

export function useUpdateGroup(uuid: string) {
  const invalidate = useInvalidateGroups()
  return useMutation({
    mutationFn: (input: Partial<Omit<GroupInput, 'chamber' | 'members'>>) => apiRequest<Conversation>(`${base}/groups/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: invalidate,
  })
}

export function useGroupPhoto(uuid: string, group: Pick<GroupSummary, 'has_photo' | 'photo_version'> | null | undefined) {
  return useQuery({
    queryKey: chatKeys.groupPhoto(uuid, group?.photo_version ?? null),
    queryFn: () => apiBlob(`${base}/groups/${uuid}/photo`),
    enabled: Boolean(group?.has_photo),
    staleTime: 10 * 60_000,
    retry: false,
  })
}

export function useGroupPhotoUpload(uuid: string) {
  const invalidate = useInvalidateGroups()
  const upload = useMutation({
    mutationFn: (photo: File) => {
      const form = new FormData()
      form.append('photo', photo)
      return apiRequest<GroupSummary>(`${base}/groups/${uuid}/photo`, { method: 'POST', body: form })
    },
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: () => apiRequest<GroupSummary>(`${base}/groups/${uuid}/photo`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { upload, remove }
}

export function useDiscoverGroups(q: string, page: number) {
  return useQuery({
    queryKey: [...chatKeys.discover(q), page],
    queryFn: () => apiRequest<ChatPaginated<PublicGroup>>(`${base}/groups/discover?page=${page}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`),
    placeholderData: keepPreviousData,
  })
}

export function usePublicGroup(uuid: string) {
  return useQuery({ queryKey: chatKeys.group(uuid), queryFn: () => apiRequest<PublicGroup>(`${base}/groups/${uuid}`), enabled: uuid !== '', retry: false })
}

export function useJoinGroup() {
  const invalidate = useInvalidateGroups()
  return useMutation({
    mutationFn: ({ group, message }: { group: string; message?: string }) =>
      apiRequest<{ status: 'joined' | 'requested' }>(`${base}/groups/${group}/join`, { method: 'POST', body: message ? { message } : {} }),
    onSuccess: invalidate,
  })
}

export function useGroupRequests(uuid: string, enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.requests(uuid),
    queryFn: () => apiRequest<{ items: GroupRequest[] }>(`${base}/groups/${uuid}/requests`),
    enabled: enabled && uuid !== '',
  })
}

export function useDecideRequest(uuid: string) {
  const invalidate = useInvalidateGroups()
  return useMutation({
    mutationFn: ({ request, approve }: { request: string; approve: boolean }) =>
      apiRequest<null>(`${base}/groups/${uuid}/requests/${request}`, { method: 'POST', body: { approve } }),
    onSuccess: invalidate,
  })
}

export function useInviteMembers(uuid: string) {
  const invalidate = useInvalidateGroups()
  return useMutation({
    mutationFn: (users: string[]) => apiRequest<{ count: number }>(`${base}/groups/${uuid}/members`, { method: 'POST', body: { users } }),
    onSuccess: invalidate,
  })
}

export function useGroupInvitations(enabled = true) {
  return useQuery({
    queryKey: chatKeys.invitations,
    queryFn: () => apiRequest<{ items: GroupInvitation[] }>(`${base}/group-invitations`),
    enabled,
  })
}

export function useAnswerInvitation() {
  const invalidate = useInvalidateGroups()
  return useMutation({
    mutationFn: ({ invitation, accept }: { invitation: string; accept: boolean }) =>
      apiRequest<{ conversation: string | null }>(`${base}/group-invitations/${invitation}`, { method: 'POST', body: { accept } }),
    onSuccess: invalidate,
  })
}

export function useMemberActions(uuid: string) {
  const invalidate = useInvalidateGroups()
  const setRole = useMutation({
    mutationFn: ({ user, role }: { user: string; role: 'admin' | 'member' }) =>
      apiRequest<null>(`${base}/groups/${uuid}/members/${user}`, { method: 'PATCH', body: { role } }),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: (user: string) => apiRequest<null>(`${base}/groups/${uuid}/members/${user}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  const transfer = useMutation({
    mutationFn: (user: string) => apiRequest<null>(`${base}/groups/${uuid}/transfer`, { method: 'POST', body: { user } }),
    onSuccess: invalidate,
  })
  const leave = useMutation({
    mutationFn: () => apiRequest<null>(`${base}/groups/${uuid}/leave`, { method: 'POST' }),
    onSuccess: invalidate,
  })
  return { setRole, remove, transfer, leave }
}

/** True when the browser can show real-time updates (key configured). */
export function realtimeAvailable(): boolean {
  return realtimeConfigured()
}
