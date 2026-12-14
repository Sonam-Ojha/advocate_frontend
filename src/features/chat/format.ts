import type { TFunction } from 'i18next'
import { intlLocale } from '@/features/dashboard/format'
import { ApiError } from '@/lib/api/client'
import type { Conversation, MessagePreview, Presence, SystemInfo } from './types'
import { SYSTEM_KINDS } from './types'

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** "4:05 pm" today, "Yesterday", a weekday this week, else "8 Dec" (inbox times). */
export function formatListTime(value: string | null, t: TFunction, language: string | undefined, now: Date = new Date()): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const locale = intlLocale(language)
  if (sameDay(date, now)) return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return t('chat.time.yesterday')
  const days = (now.getTime() - date.getTime()) / 86_400_000
  if (days < 6) return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date)
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(date)
}

/** "4:05 pm" under a message bubble. */
export function formatMessageTime(value: string | null, language: string | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(intlLocale(language), { hour: 'numeric', minute: '2-digit' }).format(date)
}

/** Day separators in a conversation: "Today", "Yesterday", "Tuesday, 8 December 2026". */
export function formatDayLabel(value: string | null, t: TFunction, language: string | undefined, now: Date = new Date()): string {
  if (!value) return ''
  const date = new Date(value)
  if (sameDay(date, now)) return t('chat.time.today')
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return t('chat.time.yesterday')
  return new Intl.DateTimeFormat(intlLocale(language), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

/** Local calendar day key of a timestamp (groups messages under day separators). */
export function dayKey(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

/** "Online" or "Last seen today at 4:05 pm"; empty when the person hides it. */
export function presenceText(presence: Presence | null | undefined, t: TFunction, language: string | undefined, now: Date = new Date()): string {
  if (!presence) return ''
  if (presence.online) return t('chat.presence.online')
  if (!presence.last_seen_at) return ''
  const date = new Date(presence.last_seen_at)
  const time = new Intl.DateTimeFormat(intlLocale(language), { hour: 'numeric', minute: '2-digit' }).format(date)
  if (sameDay(date, now)) return t('chat.presence.lastSeenToday', { time })
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return t('chat.presence.lastSeenYesterday', { time })
  const day = new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' }).format(date)
  return t('chat.presence.lastSeenOn', { date: day, time })
}

/** A server-written line ("Asha added Meera"), translated from its kind and params. */
export function systemText(system: SystemInfo | null, t: TFunction): string {
  if (!system) return ''
  const kind = (SYSTEM_KINDS as readonly string[]).includes(system.kind) ? system.kind : 'unknown'
  return t(`chat.system.${kind}`, { ...system.params })
}

/** One-line preview of the last message in the inbox. */
export function previewText(preview: MessagePreview | null, conversation: Pick<Conversation, 'type'>, t: TFunction): string {
  if (!preview) return t('chat.inbox.noMessages')
  if (preview.system) return systemText(preview.system, t)
  if (preview.deleted) return t('chat.message.deleted')
  let text = preview.text?.trim() || ''
  if (!text) {
    text =
      preview.type === 'voice' || preview.attachment_kind === 'audio'
        ? t('chat.attachments.voice')
        : preview.attachment_kind === 'image'
          ? t('chat.attachments.photo')
          : preview.attachment_kind
            ? t('chat.attachments.document')
            : ''
  }
  if (preview.mine) return t('chat.inbox.you', { text })
  if (conversation.type !== 'direct' && preview.sender_name) return `${preview.sender_name}: ${text}`
  return text
}

/** "0:42" for a voice message length. */
export function formatDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(seconds ?? 0))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** "1 unread" style badge text, capped at 99+. */
export function badgeCount(count: number): string {
  return count > 99 ? '99+' : String(count)
}

/**
 * Message for a form-level alert: validation errors are shown next to their
 * fields; other refusals show the server's (translated) message.
 */
export function errorText(error: unknown, t: TFunction): string | null {
  if (!error) return null
  if (error instanceof ApiError) {
    if (error.code === 'validation_failed' && error.errors) return null
    if (error.code === 'network_error') return t('chat.errors.network')
    return error.message || t('chat.errors.generic')
  }
  return t('chat.errors.generic')
}
