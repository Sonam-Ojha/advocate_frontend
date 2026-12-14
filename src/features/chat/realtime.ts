import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { listenPrivate, onRealtimeReconnect } from '@/lib/realtime'
import { applyConversationEvent, applyTyping, clearTyping, TYPING_MS } from './cache'
import { chatKeys, getOutbox, sendHeartbeat } from './queries'
import type { ConversationEvent, InboxEvent, Message, MessagesState, Reaction, TypingState } from './types'

/**
 * The signed-in person's own channel (`private-user.{uuid}`): inbox changes and
 * group invitations refresh the inbox, the unread badge and the invitations.
 * Mounted once in the portal layout for advocates and clients. Also sends
 * waiting messages when the browser comes back online or the socket reconnects.
 */
export function useChatRealtime(userUuid: string | null, enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || !userUuid) return
    const refreshInbox = () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll })
      void queryClient.invalidateQueries({ queryKey: chatKeys.unread })
    }
    const stopListening = listenPrivate(`user.${userUuid}`, {
      'inbox.updated': (event: InboxEvent) => {
        refreshInbox()
        if (event.removed) void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(event.conversation) })
      },
      'group.invitation': () => {
        void queryClient.invalidateQueries({ queryKey: chatKeys.invitations })
      },
    })
    const flush = () => getOutbox(queryClient, userUuid).flush()
    const stopReconnect = onRealtimeReconnect(() => {
      refreshInbox()
      flush()
    })
    window.addEventListener('online', flush)
    return () => {
      stopListening()
      stopReconnect()
      window.removeEventListener('online', flush)
    }
  }, [enabled, queryClient, userUuid])
}

/** Presence: a heartbeat every minute while the chat is open and the tab visible. */
export function useHeartbeat(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const beat = () => {
      if (document.visibilityState === 'visible') void sendHeartbeat().catch(() => undefined)
    }
    const timer = window.setInterval(beat, 60_000)
    return () => window.clearInterval(timer)
  }, [enabled])
}

interface ConversationChannelOptions {
  me: string | null
  /** Other members (read receipts apply only when there is exactly one). */
  others: number
  /** A message from someone else arrived (mark it read / delivered). */
  onIncoming?: (message: Message) => void
}

/**
 * The open conversation's channel (`private-conversation.{uuid}`): events are
 * merged into the cached messages and typing state; after a reconnect the
 * messages query catches up with `after=`.
 */
export function useConversationChannel(uuid: string, options: ConversationChannelOptions) {
  const queryClient = useQueryClient()
  const ref = useRef(options)
  useEffect(() => {
    ref.current = options
  })

  useEffect(() => {
    if (!uuid) return
    const key = chatKeys.messages(uuid)
    const apply = (event: ConversationEvent) =>
      queryClient.setQueryData<MessagesState>(key, (state) =>
        state ? applyConversationEvent(state, event, { me: ref.current.me, others: ref.current.others }) : state,
      )
    const setTyping = (change: (state: TypingState) => TypingState) =>
      queryClient.setQueryData<TypingState>(chatKeys.typing(uuid), (state) => change(state ?? {}))
    const timers: number[] = []

    const stop = listenPrivate(`conversation.${uuid}`, {
      'message.sent': (event: { message: Message }) => {
        apply({ type: 'message.sent', message: event.message })
        setTyping((state) => clearTyping(state, event.message.sender?.uuid))
        if (event.message.sender && event.message.sender.uuid !== ref.current.me) ref.current.onIncoming?.(event.message)
        void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll })
      },
      'message.updated': (event: { message: Message }) => {
        const cached = queryClient.getQueryData<MessagesState>(key)?.items.find((message) => message.uuid === event.message.uuid)
        apply({ type: 'message.updated', message: event.message })
        // A pin or unpin changes the pinned list in the conversation header.
        if (cached && cached.pinned !== event.message.pinned) void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(uuid) })
      },
      'message.deleted': (event: { message: string }) => apply({ type: 'message.deleted', message: event.message }),
      'reaction.changed': (event: { message: string; reactions: Reaction[] }) =>
        apply({ type: 'reaction.changed', message: event.message, reactions: event.reactions }),
      read: (event: { user: string; message: string | null }) => apply({ type: 'read', user: event.user, message: event.message }),
      delivered: (event: { user: string; message: string | null }) => apply({ type: 'delivered', user: event.user, message: event.message }),
      typing: (event: { user: string; name: string }) => {
        setTyping((state) => applyTyping(state, event, ref.current.me))
        // Re-render once the indicator has expired.
        timers.push(window.setTimeout(() => setTyping((state) => ({ ...state })), TYPING_MS + 50))
      },
    })
    const stopReconnect = onRealtimeReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: key })
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversation(uuid) })
    })
    return () => {
      stop()
      stopReconnect()
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [queryClient, uuid])
}
