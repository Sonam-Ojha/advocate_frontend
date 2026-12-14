import { CornerUpLeft, Ellipsis, Flag, Forward, Pencil, Pin, PinOff, RotateCcw, SmilePlus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Menu, type MenuItem } from '@/components/ui'
import { cn } from '@/lib/cn'
import { AttachmentView } from './Attachments'
import { AnnouncementTag, CentreNote, PendingClock, Ticks } from './components'
import { formatMessageTime, systemText } from './format'
import type { Message, OutgoingMessage, ReplyQuote } from './types'

export interface MessageActions {
  me: string | null
  reactions: string[]
  canPin: boolean
  /** Group admins may delete anyone's message. */
  canDeleteAny: boolean
  canSend: boolean
  editMinutes: number
  onReply: (message: Message) => void
  onEdit: (message: Message) => void
  onDelete: (message: Message) => void
  onReact: (message: Message, emoji: string | null) => void
  onPin: (message: Message, pinned: boolean) => void
  onForward: (message: Message) => void
  onReport: (message: Message) => void
}

function canEdit(message: Message, minutes: number, now = Date.now()): boolean {
  if (message.type !== 'text' || message.deleted || !message.created_at) return false
  return now - Date.parse(message.created_at) < minutes * 60_000
}

/** The quoted message above a reply. */
export function ReplyQuoteView({ quote, mine }: { quote: ReplyQuote; mine?: boolean }) {
  const { t } = useTranslation()
  const text = quote.deleted
    ? t('chat.message.deleted')
    : quote.text || (quote.attachment_kind === 'image' ? t('chat.attachments.photo') : quote.attachment_kind === 'audio' ? t('chat.attachments.voice') : quote.attachment_kind ? t('chat.attachments.document') : '')
  return (
    <div className={cn('mb-1.5 rounded-sm border-l-4 border-primary px-2 py-1 text-xs', mine ? 'bg-surface/70' : 'bg-surface-muted')} data-testid="reply-quote">
      <p className="font-semibold text-primary">{quote.sender_name ?? t('chat.unknownPerson')}</p>
      <p className="line-clamp-2 break-words text-muted">{text}</p>
    </div>
  )
}

/** One message: system line, deleted placeholder or a bubble with its actions. */
export function MessageBubble({ message, showSender, actions }: { message: Message; showSender: boolean; actions: MessageActions }) {
  const { t, i18n } = useTranslation()
  const [picking, setPicking] = useState(false)
  if (message.type === 'system') return <CentreNote>{systemText(message.system, t)}</CentreNote>

  const mine = message.sender?.uuid === actions.me && actions.me !== null
  const myReaction = message.reactions.find((reaction) => actions.me !== null && reaction.users.includes(actions.me))?.emoji ?? null
  const time = formatMessageTime(message.created_at, i18n.resolvedLanguage)

  const items: (MenuItem | null)[] = message.deleted
    ? []
    : [
        actions.canSend ? { key: 'reply', label: t('chat.actions.reply'), icon: CornerUpLeft, onSelect: () => actions.onReply(message) } : null,
        actions.canSend ? { key: 'react', label: t('chat.actions.react'), icon: SmilePlus, onSelect: () => setPicking(true) } : null,
        mine && actions.canSend && canEdit(message, actions.editMinutes) ? { key: 'edit', label: t('chat.actions.edit'), icon: Pencil, onSelect: () => actions.onEdit(message) } : null,
        { key: 'forward', label: t('chat.actions.forward'), icon: Forward, onSelect: () => actions.onForward(message) },
        actions.canPin ? { key: 'pin', label: message.pinned ? t('chat.actions.unpin') : t('chat.actions.pin'), icon: message.pinned ? PinOff : Pin, onSelect: () => actions.onPin(message, !message.pinned) } : null,
        mine || actions.canDeleteAny ? { key: 'delete', label: t('chat.actions.delete'), icon: Trash2, danger: true, onSelect: () => actions.onDelete(message) } : null,
        !mine ? { key: 'report', label: t('chat.actions.report'), icon: Flag, danger: true, onSelect: () => actions.onReport(message) } : null,
      ]

  return (
    <div className={cn('group flex w-full gap-1', mine ? 'justify-end' : 'justify-start')} data-testid="message" data-mine={mine || undefined}>
      {mine && items.some(Boolean) ? (
        <div className="self-center opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <Menu label={t('chat.actions.menu')} trigger={<Ellipsis size={18} aria-hidden />} items={items} align="right" triggerClassName="size-8" />
        </div>
      ) : null}
      <div className={cn('flex max-w-[85%] flex-col sm:max-w-[70%]', mine ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'min-w-0 rounded-card px-3 py-2 shadow-card',
            mine ? 'rounded-br-sm bg-primary-soft text-foreground' : 'rounded-bl-sm border border-border bg-surface text-foreground',
            message.announcement && 'border-accent/40 ring-1 ring-accent/30',
          )}
        >
          {showSender && !mine && message.sender ? <p className="mb-0.5 text-xs font-semibold text-primary">{message.sender.name}</p> : null}
          {message.announcement ? <AnnouncementTag /> : null}
          {message.forwarded && !message.deleted ? (
            <p className="mb-1 flex items-center gap-1 text-xs text-muted italic">
              <Forward size={12} aria-hidden />
              {t('chat.message.forwarded')}
            </p>
          ) : null}
          {message.reply_to && !message.deleted ? <ReplyQuoteView quote={message.reply_to} mine={mine} /> : null}
          {message.deleted ? (
            <p className="text-sm text-muted italic">{t('chat.message.deleted')}</p>
          ) : (
            <>
              {message.attachments.length > 0 ? (
                <div className="mb-1 flex flex-col gap-2">
                  {message.attachments.map((attachment) => (
                    <AttachmentView key={attachment.uuid} attachment={attachment} mine={mine} />
                  ))}
                </div>
              ) : null}
              {message.body ? <p className="text-sm leading-6 break-words whitespace-pre-wrap">{message.body}</p> : null}
            </>
          )}
          <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-muted">
            {message.pinned ? <Pin size={11} aria-label={t('chat.inbox.pinned')} role="img" /> : null}
            {message.edited && !message.deleted ? <span>{t('chat.message.edited')}</span> : null}
            <time dateTime={message.created_at ?? undefined}>{time}</time>
            {mine && !message.deleted ? <Ticks status={message.status} /> : null}
          </div>
        </div>
        {message.reactions.length > 0 ? (
          <ul className="-mt-1.5 flex flex-wrap gap-1 px-2" aria-label={t('chat.reactions.label')}>
            {message.reactions.map((reaction) => {
              const minePicked = reaction.emoji === myReaction
              return (
                <li key={reaction.emoji}>
                  <button
                    type="button"
                    disabled={!actions.canSend}
                    onClick={() => actions.onReact(message, minePicked ? null : reaction.emoji)}
                    aria-pressed={minePicked}
                    aria-label={t('chat.reactions.count', { emoji: reaction.emoji, count: reaction.count })}
                    className={cn(
                      'flex h-6 items-center gap-1 rounded-pill border px-2 text-xs shadow-card',
                      minePicked ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-foreground',
                    )}
                  >
                    <span aria-hidden>{reaction.emoji}</span>
                    <span>{reaction.count}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
        {picking ? (
          <div role="group" aria-label={t('chat.reactions.pick')} className="mt-1 flex items-center gap-1 rounded-pill border border-border bg-surface p-1 shadow-raised">
            {actions.reactions.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={t('chat.reactions.reactWith', { emoji })}
                aria-pressed={emoji === myReaction}
                onClick={() => {
                  setPicking(false)
                  actions.onReact(message, emoji === myReaction ? null : emoji)
                }}
                className={cn('flex size-9 items-center justify-center rounded-pill text-lg hover:bg-surface-muted', emoji === myReaction && 'bg-primary-soft')}
              >
                {emoji}
              </button>
            ))}
            <button type="button" aria-label={t('chat.reactions.close')} onClick={() => setPicking(false)} className="flex size-9 items-center justify-center rounded-pill text-muted hover:bg-surface-muted">
              <X size={16} aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
      {!mine && items.some(Boolean) ? (
        <div className="self-center opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <Menu label={t('chat.actions.menu')} trigger={<Ellipsis size={18} aria-hidden />} items={items} align="left" triggerClassName="size-8" />
        </div>
      ) : null}
    </div>
  )
}

/** A message still on its way (offline queue): sending, waiting for a connection, or failed with Retry. */
export function OutgoingBubble({ message, onRetry, onDiscard }: { message: OutgoingMessage; onRetry: () => void; onDiscard: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex w-full justify-end" data-testid="outgoing-message" data-status={message.status}>
      <div className="flex max-w-[85%] flex-col items-end sm:max-w-[70%]">
        <div className={cn('rounded-card rounded-br-sm px-3 py-2 shadow-card', message.status === 'failed' ? 'border border-danger/30 bg-danger-soft' : 'bg-primary-soft opacity-80')}>
          {message.reply_to ? <ReplyQuoteView quote={message.reply_to} mine /> : null}
          {message.files.length > 0 ? (
            <ul className="mb-1 flex flex-col gap-1">
              {message.files.map((file, index) => (
                <li key={index} className="text-xs text-muted">
                  {message.voice ? t('chat.attachments.voice') : file.name}
                </li>
              ))}
            </ul>
          ) : null}
          {message.body ? <p className="text-sm leading-6 break-words whitespace-pre-wrap text-foreground">{message.body}</p> : null}
          <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-muted">
            {message.status === 'sending' ? (
              <>
                <PendingClock />
                <span>{t('chat.outbox.sending')}</span>
              </>
            ) : message.status === 'queued' ? (
              <span>{t('chat.outbox.queued')}</span>
            ) : (
              <span className="font-medium text-danger-strong">{t('chat.outbox.failed')}</span>
            )}
          </div>
        </div>
        {message.status === 'failed' ? (
          <div className="mt-1 flex flex-col items-end gap-1">
            {message.error ? <p className="text-xs text-danger-strong" role="alert">{message.error}</p> : null}
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" icon={RotateCcw} onClick={onRetry}>
                {t('chat.outbox.retry')}
              </Button>
              <Button size="sm" variant="ghost" onClick={onDiscard}>
                {t('chat.outbox.discard')}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

