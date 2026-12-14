import { useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Ban,
  BellOff,
  BellRing,
  Ellipsis,
  Flag,
  Images,
  Info,
  MessageSquareOff,
  Pin,
  PinOff,
  Search,
  WifiOff,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Button, EmptyState, IconButton, Menu, Skeleton, type MenuItem } from '@/components/ui'
import { ApiError } from '@/lib/api/client'
import { cn } from '@/lib/cn'
import { activeTypers } from './cache'
import { CentreNote, ChatAvatar } from './components'
import { Composer } from './Composer'
import { ConversationSearch, ForwardDialog, MediaLibrary, ReportDialog } from './Dialogs'
import { dayKey, formatDayLabel, presenceText } from './format'
import { MessageBubble, OutgoingBubble, type MessageActions } from './MessageBubble'
import {
  markDelivered,
  useBlock,
  useChatSettings,
  useConversation,
  useConversationSettings,
  useDeleteMessage,
  useEditMessage,
  useLoadOlder,
  useMarkRead,
  useMessages,
  useOutbox,
  usePinMessage,
  useReact,
  useTyping,
} from './queries'
import { useConversationChannel } from './realtime'
import type { ChatLimits, ConversationDetail, Message, MuteOption, ReplyQuote, ReportSubject } from './types'

const DEFAULT_LIMITS: ChatLimits = { max_files: 5, max_upload_mb: 20, max_length: 4000, edit_minutes: 60, voice_max_seconds: 300, types: [] }
const DEFAULT_REACTIONS = ['👍', '❤️', '😂', '😮', '🙏', '✅']

function useOnline(): boolean {
  return useSyncExternalStore(
    (callback) => {
      window.addEventListener('online', callback)
      window.addEventListener('offline', callback)
      return () => {
        window.removeEventListener('online', callback)
        window.removeEventListener('offline', callback)
      }
    },
    () => navigator.onLine !== false,
    () => true,
  )
}

function quoteOf(message: Message): ReplyQuote {
  return {
    uuid: message.uuid,
    sender_name: message.sender?.name ?? null,
    text: message.body,
    deleted: message.deleted,
    attachment_kind: message.attachments[0]?.kind ?? null,
  }
}

interface ConversationViewProps {
  uuid: string
  me: string | null
  /** Phones and tablets: back to the list. */
  onBack?: () => void
  groupInfoPath?: (uuid: string) => string
}

/** One open conversation: header with actions, messages, typing, composer. */
export function ConversationView({ uuid, me, onBack, groupInfoPath }: ConversationViewProps) {
  const { t, i18n } = useTranslation()
  const detail = useConversation(uuid)
  const messages = useMessages(uuid, me)
  const settings = useChatSettings()
  const typing = useTyping(uuid)
  const outbox = useOutbox(me)
  const pending = useSyncExternalStore(outbox.subscribe, () => outbox.forConversation(uuid), () => outbox.forConversation(uuid))
  const markRead = useMarkRead(uuid)
  const online = useOnline()
  const queryClient = useQueryClient()

  const [replyTo, setReplyTo] = useState<ReplyQuote | null>(null)
  const [editing, setEditing] = useState<Message | null>(null)
  const [forwarding, setForwarding] = useState<Message | null>(null)
  const [reporting, setReporting] = useState<{ type: ReportSubject; id: string; name?: string } | null>(null)
  const [panel, setPanel] = useState<'media' | 'search' | null>(null)
  const [deleting, setDeleting] = useState<Message | null>(null)

  const edit = useEditMessage(uuid, me)
  const remove = useDeleteMessage(uuid)
  const react = useReact(uuid, me)
  const pin = usePinMessage(uuid, me)
  const conversationSettings = useConversationSettings(uuid)
  const block = useBlock()

  const data = detail.data
  const others = data ? data.members.filter((member) => member.uuid !== me).length : 0
  const items = useMemo(() => messages.data?.items ?? [], [messages.data])
  const last = items.at(-1)

  // Mark read when the newest message is someone else's and the tab is visible.
  const lastRead = useRef<string | null>(null)
  const readUpTo = useCallback(
    (message: Message | undefined) => {
      if (!message || message.sender?.uuid === me || lastRead.current === message.uuid) return
      if (document.visibilityState !== 'visible') {
        void markDelivered(uuid, message.uuid).catch(() => undefined)
        return
      }
      lastRead.current = message.uuid
      markRead.mutate(message.uuid)
    },
    [markRead, me, uuid],
  )
  useEffect(() => {
    readUpTo(last)
  }, [last, readUpTo])
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') readUpTo(queryClient.getQueryData<{ items: Message[] }>(['chat', 'messages', uuid])?.items.at(-1))
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [queryClient, readUpTo, uuid])

  useConversationChannel(uuid, { me, others, onIncoming: (message) => readUpTo(message) })

  // Scroll: stay at the bottom when new messages arrive (unless the reader scrolled up).
  const scroller = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)
  const previousFirst = useRef<string | null>(null)
  const previousHeight = useRef(0)
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    const first = items[0]?.uuid ?? null
    if (previousFirst.current && first !== previousFirst.current && element.scrollHeight > previousHeight.current) {
      // Older page added above: keep the reader's place.
      element.scrollTop += element.scrollHeight - previousHeight.current
    } else if (atBottom.current) {
      element.scrollTop = element.scrollHeight
    }
    previousFirst.current = first
    previousHeight.current = element.scrollHeight
  }, [items, pending])

  const loadOlder = useLoadOlder(uuid, me)
  const limits = settings.data?.limits ?? DEFAULT_LIMITS

  if (detail.isError) {
    const notFound = detail.error instanceof ApiError && (detail.error.status === 404 || detail.error.status === 403)
    return (
      <div className="flex h-full flex-col items-center justify-center p-6">
        <EmptyState
          icon={MessageSquareOff}
          title={notFound ? t('chat.conversation.notFound') : t('chat.errors.load')}
          description={notFound ? t('chat.conversation.notFoundHint') : undefined}
          action={
            onBack ? (
              <Button variant="secondary" icon={ArrowLeft} onClick={onBack}>
                {t('chat.backToList')}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => void detail.refetch()}>
                {t('chat.retry')}
              </Button>
            )
          }
        />
      </div>
    )
  }

  const typers = activeTypers(typing.data).filter(Boolean)
  const group = data?.type === 'group'
  const canSend = Boolean(data?.can.send) && !data?.blocked && !data?.closed
  const actions: MessageActions = {
    me,
    reactions: settings.data?.reactions ?? DEFAULT_REACTIONS,
    canPin: Boolean(data?.can.pin),
    canDeleteAny: Boolean(data?.can.manage),
    canSend,
    editMinutes: limits.edit_minutes,
    onReply: (message) => {
      setEditing(null)
      setReplyTo(quoteOf(message))
    },
    onEdit: (message) => {
      setReplyTo(null)
      setEditing(message)
    },
    onDelete: (message) => setDeleting(message),
    onReact: (message, emoji) => react.mutate({ message: message.uuid, emoji }),
    onPin: (message, pinned) => pin.mutate({ message: message.uuid, pinned }),
    onForward: (message) => setForwarding(message),
    onReport: (message) => setReporting({ type: 'message', id: message.uuid }),
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-background" aria-label={data?.title ?? t('chat.conversation.label')} data-testid="conversation-view">
      <Header
        data={data}
        me={me}
        typers={typers}
        onBack={onBack}
        groupInfoPath={groupInfoPath}
        onPanel={setPanel}
        onReport={setReporting}
        onSettings={(input) => conversationSettings.mutate(input)}
        onBlock={(user, blocked) => block.mutate({ user, blocked })}
      />
      {data && data.pinned_messages.length > 0 ? (
        <div className="flex items-center gap-2 border-b border-border bg-surface px-4 py-2 text-sm" data-testid="pinned-bar">
          <Pin size={14} aria-hidden className="shrink-0 text-primary" />
          <p className="min-w-0 flex-1 truncate text-foreground">
            <span className="font-medium">{t('chat.pinned.label', { count: data.pinned_messages.length })}: </span>
            {data.pinned_messages[0].body ?? t('chat.attachments.document')}
          </p>
        </div>
      ) : null}
      {conversationSettings.error || block.error || remove.error || pin.error || react.error ? (
        <Alert tone="danger" role="alert" className="mx-4 mt-2">
          {[conversationSettings.error, block.error, remove.error, pin.error, react.error].find((error) => error instanceof ApiError)?.message ?? t('chat.errors.generic')}
        </Alert>
      ) : null}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6" onScroll={(event) => {
        const element = event.currentTarget
        atBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80
      }} aria-live="polite" aria-relevant="additions" data-testid="message-list">
        {messages.isPending ? (
          <MessageSkeleton label={t('chat.loading')} />
        ) : messages.isError ? (
          <Alert tone="danger" role="alert">
            {t('chat.errors.load')}
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => void messages.refetch()}>
              {t('chat.retry')}
            </Button>
          </Alert>
        ) : (
          <div className="flex flex-col gap-2">
            {messages.data?.has_more ? (
              <div className="flex justify-center">
                <Button variant="ghost" size="sm" loading={loadOlder.isPending} onClick={() => loadOlder.mutate()}>
                  {t('chat.conversation.loadOlder')}
                </Button>
              </div>
            ) : null}
            {items.length === 0 && pending.length === 0 ? <CentreNote>{t('chat.conversation.empty')}</CentreNote> : null}
            {items.map((message, index) => {
              const day = dayKey(message.created_at)
              const newDay = index === 0 || dayKey(items[index - 1].created_at) !== day
              const previous = items[index - 1]
              const showSender = data?.type !== 'direct' && (newDay || previous?.sender?.uuid !== message.sender?.uuid || previous?.type === 'system')
              return (
                <Fragment key={message.uuid}>
                  {newDay ? <CentreNote>{formatDayLabel(message.created_at, t, i18n.resolvedLanguage)}</CentreNote> : null}
                  <MessageBubble message={message} showSender={showSender} actions={actions} />
                </Fragment>
              )
            })}
            {pending.map((message) => (
              <OutgoingBubble
                key={message.client_message_id}
                message={message}
                onRetry={() => outbox.retry(message.client_message_id)}
                onDiscard={() => outbox.discard(message.client_message_id)}
              />
            ))}
          </div>
        )}
      </div>

      {deleting ? (
        <div className="border-t border-border bg-surface px-3 py-2">
          <DeleteConfirm
            onCancel={() => setDeleting(null)}
            onConfirm={() => {
              remove.mutate(deleting.uuid)
              setDeleting(null)
            }}
          />
        </div>
      ) : null}
      {typers.length > 0 ? (
        <p className="px-4 pb-1 text-xs text-muted italic" role="status" data-testid="typing">
          {typers.length === 1 ? t('chat.typing.one', { name: typers[0] }) : t('chat.typing.many', { count: typers.length })}
        </p>
      ) : null}
      {!online ? (
        <p className="flex items-center gap-2 border-t border-border bg-warning-soft px-4 py-2 text-xs text-foreground" role="status">
          <WifiOff size={14} aria-hidden className="shrink-0 text-warning-strong" />
          {t('chat.outbox.offline')}
        </p>
      ) : null}

      {!data ? null : canSend ? (
        <Composer
          conversation={uuid}
          limits={limits}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          editing={editing}
          onCancelEdit={() => setEditing(null)}
          onSaveEdit={(message, body) => edit.mutateAsync({ message: message.uuid, body })}
          canAnnounce={group && data.can.manage}
          onSend={(input) => {
            atBottom.current = true
            outbox.enqueue(input)
          }}
        />
      ) : (
        <p className="border-t border-border bg-surface px-4 py-3 text-center text-sm text-muted" role="note" data-testid="composer-closed">
          {data.closed ? t('chat.conversation.closed') : data.blocked ? t('chat.conversation.blocked') : t('chat.conversation.adminsOnly')}
        </p>
      )}

      <ForwardDialog message={forwarding} from={uuid} onClose={() => setForwarding(null)} />
      <ReportDialog target={reporting} onClose={() => setReporting(null)} />
      <MediaLibrary conversation={uuid} open={panel === 'media'} onClose={() => setPanel(null)} />
      <ConversationSearch conversation={uuid} open={panel === 'search'} onClose={() => setPanel(null)} />
    </section>
  )
}

function DeleteConfirm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t('chat.delete.question')} className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 text-sm text-foreground">{t('chat.delete.question')}</span>
      <Button variant="danger" size="sm" onClick={onConfirm}>
        {t('chat.delete.confirm')}
      </Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('chat.cancel')}
      </Button>
    </div>
  )
}

function MessageSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      {[0, 1, 2, 3, 4].map((index) => (
        <div key={index} className={cn('flex', index % 2 ? 'justify-end' : 'justify-start')}>
          <Skeleton className={cn('h-12 rounded-card', index % 2 ? 'w-1/2' : 'w-2/3')} />
        </div>
      ))}
    </div>
  )
}

interface HeaderProps {
  data: ConversationDetail | undefined
  me: string | null
  typers: string[]
  onBack?: () => void
  groupInfoPath?: (uuid: string) => string
  onPanel: (panel: 'media' | 'search') => void
  onReport: (target: { type: ReportSubject; id: string; name?: string }) => void
  onSettings: (input: { pinned?: boolean; archived?: boolean; mute?: MuteOption | null }) => void
  onBlock: (user: string, blocked: boolean) => void
}

function Header({ data, me, typers, onBack, groupInfoPath, onPanel, onReport, onSettings, onBlock }: HeaderProps) {
  const { t, i18n } = useTranslation()
  const [confirmBlock, setConfirmBlock] = useState(false)
  if (!data) {
    return (
      <header className="flex h-16 items-center gap-3 border-b border-border bg-surface px-3">
        {onBack ? <IconButton icon={ArrowLeft} label={t('chat.backToList')} onClick={onBack} /> : null}
        <Skeleton className="size-11 rounded-pill" />
        <Skeleton className="h-4 w-40" />
      </header>
    )
  }
  const other = data.type === 'direct' ? data.members.find((member) => member.uuid !== me) ?? data.other : null
  const subtitle =
    typers.length > 0
      ? t('chat.typing.short')
      : data.type === 'direct'
        ? presenceText(other?.presence, t, i18n.resolvedLanguage)
        : data.type === 'group'
          ? t('chat.conversation.members', { count: data.group?.member_count ?? data.members.length })
          : data.case?.case_number
            ? t('chat.inbox.caseThread', { number: data.case.case_number })
            : t('chat.conversation.caseThread')

  const items: (MenuItem | null)[] = [
    { key: 'pin', label: data.pinned ? t('chat.settings.unpin') : t('chat.settings.pin'), icon: data.pinned ? PinOff : Pin, onSelect: () => onSettings({ pinned: !data.pinned }) },
    ...(data.muted
      ? [{ key: 'unmute', label: t('chat.settings.unmute'), icon: BellRing, onSelect: () => onSettings({ mute: null }) }]
      : (['8h', '1w', 'always'] as MuteOption[]).map((option) => ({ key: `mute-${option}`, label: t(`chat.settings.mute.${option}`), icon: BellOff, onSelect: () => onSettings({ mute: option }) }))),
    { key: 'archive', label: data.archived ? t('chat.settings.unarchive') : t('chat.settings.archive'), icon: data.archived ? ArchiveRestore : Archive, onSelect: () => onSettings({ archived: !data.archived }) },
    { key: 'media', label: t('chat.media.title'), icon: Images, onSelect: () => onPanel('media') },
    { key: 'search', label: t('chat.search.inConversation'), icon: Search, onSelect: () => onPanel('search') },
    data.type === 'direct' && other ? { key: 'block', label: data.blocked ? t('chat.settings.unblock') : t('chat.settings.block'), icon: Ban, danger: !data.blocked, onSelect: () => (data.blocked ? onBlock(other.uuid, false) : setConfirmBlock(true)) } : null,
    data.type === 'direct' && other ? { key: 'report', label: t('chat.report.person'), icon: Flag, danger: true, onSelect: () => onReport({ type: 'user', id: other.uuid, name: other.name }) } : null,
    data.type === 'group' ? { key: 'report', label: t('chat.report.group'), icon: Flag, danger: true, onSelect: () => onReport({ type: 'group', id: data.uuid, name: data.title }) } : null,
  ]

  return (
    <header className="flex flex-col border-b border-border bg-surface">
      <div className="flex h-16 items-center gap-2 px-2 sm:px-4">
        {onBack ? <IconButton icon={ArrowLeft} label={t('chat.backToList')} onClick={onBack} /> : null}
        <ChatAvatar initials={data.initials} online={Boolean(other?.presence?.online)} group={data.group} groupUuid={data.type === 'group' ? data.uuid : undefined} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-foreground" data-testid="conversation-title">
            {data.type === 'group' && groupInfoPath ? (
              <Link to={groupInfoPath(data.uuid)} className="hover:underline">
                {data.title}
              </Link>
            ) : (
              data.title
            )}
          </h2>
          <p className={cn('truncate text-xs', typers.length > 0 || other?.presence?.online ? 'text-primary' : 'text-muted')} data-testid="conversation-subtitle">
            {subtitle}
          </p>
        </div>
        {data.type === 'group' && groupInfoPath ? (
          <Link
            to={groupInfoPath(data.uuid)}
            aria-label={t('chat.groups.info')}
            title={t('chat.groups.info')}
            className="inline-flex size-11 items-center justify-center rounded-control text-muted hover:bg-primary-soft hover:text-primary"
          >
            <Info size={20} aria-hidden />
          </Link>
        ) : null}
        <Menu label={t('chat.conversation.actions')} trigger={<Ellipsis size={20} aria-hidden />} items={items} />
      </div>
      {confirmBlock && other ? (
        <div className="border-t border-border px-4 py-2">
          <ConfirmBlock
            name={other.name}
            onCancel={() => setConfirmBlock(false)}
            onConfirm={() => {
              setConfirmBlock(false)
              onBlock(other.uuid, true)
            }}
          />
        </div>
      ) : null}
    </header>
  )
}

function ConfirmBlock({ name, onConfirm, onCancel }: { name: string; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t('chat.block.question', { name })} className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 text-sm text-foreground">{t('chat.block.question', { name })}</span>
      <Button variant="danger" size="sm" onClick={onConfirm}>
        {t('chat.settings.block')}
      </Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('chat.cancel')}
      </Button>
    </div>
  )
}

