import { Check, CheckCheck, Clock, Megaphone, Pin, Users, VolumeX } from 'lucide-react'
import { type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { cn } from '@/lib/cn'
import { useBlobSrc } from './blob'
import { badgeCount, formatListTime, previewText } from './format'
import { useGroupPhoto } from './queries'
import type { Conversation, GroupSummary, MessageStatus } from './types'

const avatarSizes = { sm: 'size-8 text-xs', md: 'size-11 text-sm', lg: 'size-16 text-lg' }

/** Initials (or a group photo) in a round tile; online people get a green dot. */
export function ChatAvatar({
  initials,
  online = false,
  size = 'md',
  group,
  groupUuid,
}: {
  initials: string
  online?: boolean
  size?: 'sm' | 'md' | 'lg'
  group?: Pick<GroupSummary, 'has_photo' | 'photo_version'> | null
  groupUuid?: string
}) {
  const photo = useGroupPhoto(groupUuid ?? '', groupUuid ? group : null)
  const blob = photo.data?.blob
  const image = useBlobSrc<HTMLImageElement>(blob)
  return (
    <span className="relative inline-flex shrink-0" aria-hidden>
      <span
        className={cn(
          'inline-flex items-center justify-center overflow-hidden rounded-pill bg-primary-soft font-semibold text-primary',
          avatarSizes[size],
        )}
      >
        {blob ? <img ref={image} alt="" className="size-full object-cover" /> : initials || '?'}
      </span>
      {online ? <span className="absolute right-0 bottom-0 size-3 rounded-pill border-2 border-surface bg-success" /> : null}
    </span>
  )
}

export function UnreadBadge({ count, label, className }: { count: number; label?: string; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground', className)}
      aria-label={label}
      data-testid="unread-badge"
    >
      {badgeCount(count)}
    </span>
  )
}

/** Sent / delivered / read ticks of my own message. */
export function Ticks({ status }: { status: MessageStatus | null }) {
  const { t } = useTranslation()
  if (!status) return null
  const label = t(`chat.status.${status}`)
  if (status === 'sent') return <Check size={14} aria-label={label} role="img" className="shrink-0" />
  return <CheckCheck size={14} aria-label={label} role="img" className={cn('shrink-0', status === 'read' && 'text-primary')} />
}

export function PendingClock() {
  const { t } = useTranslation()
  return <Clock size={13} aria-label={t('chat.outbox.sending')} role="img" className="shrink-0" />
}

/** One row of the inbox: avatar, title, last message, time and unread count. */
export function ConversationListItem({ conversation, to, active }: { conversation: Conversation; to: string; active?: boolean }) {
  const { t, i18n } = useTranslation()
  const unread = conversation.unread_count
  const online = Boolean(conversation.other?.presence?.online)
  return (
    <NavLink
      to={to}
      data-testid="conversation-row"
      aria-current={active ? 'page' : undefined}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-control px-3 py-2.5 transition-colors',
          isActive || active ? 'bg-primary-soft' : 'hover:bg-surface-muted',
        )
      }
    >
      <ChatAvatar initials={conversation.initials} online={online} group={conversation.group} groupUuid={conversation.group ? conversation.uuid : undefined} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className={cn('min-w-0 flex-1 truncate text-sm text-foreground', unread > 0 ? 'font-semibold' : 'font-medium')}>
            {conversation.title}
          </p>
          <span className={cn('shrink-0 text-xs', unread > 0 ? 'font-semibold text-primary' : 'text-muted')}>
            {formatListTime(conversation.last_message_at ?? conversation.created_at, t, i18n.resolvedLanguage)}
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          {conversation.type === 'group' ? <Users size={13} aria-hidden className="shrink-0 text-muted" /> : null}
          <p className={cn('min-w-0 flex-1 truncate text-sm', unread > 0 ? 'text-foreground' : 'text-muted')} data-testid="last-message">
            {previewText(conversation.last_message, conversation, t)}
          </p>
          {conversation.muted ? <VolumeX size={14} aria-label={t('chat.inbox.muted')} role="img" className="shrink-0 text-muted" /> : null}
          {conversation.pinned ? <Pin size={14} aria-label={t('chat.inbox.pinned')} role="img" className="shrink-0 text-muted" /> : null}
          <UnreadBadge count={unread} label={t('chat.inbox.unreadCount', { count: unread })} />
        </div>
        {conversation.type === 'case' && conversation.case?.case_number ? (
          <p className="mt-0.5 truncate text-xs text-muted">{t('chat.inbox.caseThread', { number: conversation.case.case_number })}</p>
        ) : null}
      </div>
    </NavLink>
  )
}

/** Toggle chips for list filters (wrapping, or one row that scrolls sideways; the selected chip is pressed). */
export function FilterChips<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  scroll = false,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
  /** One row that scrolls sideways (no visible scrollbar; a cut-off chip shows there is more). */
  scroll?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex gap-2', scroll ? 'no-scrollbar -mx-4 overflow-x-auto px-4' : 'flex-wrap', className)}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-8 shrink-0 rounded-pill border px-3 text-xs font-medium whitespace-nowrap transition-colors',
              selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-muted hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function AnnouncementTag() {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-strong">
      <Megaphone size={13} aria-hidden />
      {t('chat.message.announcement')}
    </span>
  )
}

/** Small centred note inside the message list (day separators, notices). */
export function CentreNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('my-2 flex justify-center', className)}>
      <span className="rounded-pill bg-surface px-3 py-1 text-center text-xs text-muted shadow-card">{children}</span>
    </div>
  )
}
