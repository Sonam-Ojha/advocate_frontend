import { formatDate, formatTime } from '@/features/practice/format'
import { notificationHref } from '@/features/notifications/links'
import type { NotificationLink } from '@/features/notifications/types'
import { readJson, removeKey, writeJson } from '@/lib/storage'
import type { SearchItem, SearchPortal, SearchType } from './types'

/** Path of the full results page for a portal. */
export function searchPagePath(portal: SearchPortal, q: string, type: SearchType | null = null): string {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (type) params.set('type', type)
  const text = params.toString()
  return `/${portal}/search${text ? `?${text}` : ''}`
}

/**
 * Where a search result leads (Phase 15): the API sends a `type` and uuids, mapped like notification
 * links (`notificationHref` covers case, client, hearing, task, document, note, advocate, referral,
 * chat / conversation, group, post and library). Unknown types give null (shown, not clickable).
 */
export function searchHref(link: NotificationLink | null | undefined, portal: SearchPortal): string | null {
  return notificationHref(link, portal)
}

/** Splits text into plain and matching parts for every word of the query (case-insensitive). */
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const terms = Array.from(new Set(query.trim().split(/\s+/).filter((term) => term.length > 0)))
  if (!text || terms.length === 0) return [{ text, match: false }]
  const pattern = new RegExp(`(${terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')})`, 'giu')
  return text
    .split(pattern)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: terms.some((term) => term.toLocaleLowerCase() === part.toLocaleLowerCase()) }))
}

// ── Recent searches: on this device only (D5), per account, clearable ───────────

const RECENT_LIMIT = 8
const recentKey = (userUuid: string) => `lw.recentSearches.${userUuid}`

export function readRecentSearches(userUuid: string | null | undefined): string[] {
  if (!userUuid) return []
  const list = readJson<unknown>(recentKey(userUuid), [])
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string').slice(0, RECENT_LIMIT) : []
}

export function addRecentSearch(userUuid: string | null | undefined, query: string): string[] {
  const q = query.trim()
  if (!userUuid || q.length < 2) return readRecentSearches(userUuid)
  const next = [q, ...readRecentSearches(userUuid).filter((item) => item.toLocaleLowerCase() !== q.toLocaleLowerCase())].slice(0, RECENT_LIMIT)
  writeJson(recentKey(userUuid), next)
  return next
}

export function clearRecentSearches(userUuid: string | null | undefined): void {
  if (userUuid) removeKey(recentKey(userUuid))
}

/**
 * The subtitle shown for a result. Hearings carry a practice-timezone calendar date (and time) from the server,
 * formatted here in the UI language like every other hearing date; other types show the server's subtitle.
 */
export function resultSubtitle(item: SearchItem, language: string | undefined): string | null {
  const date = typeof item.meta?.date === 'string' ? item.meta.date : null
  if (item.type === 'hearings' && date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const time = typeof item.meta?.time === 'string' && item.meta.time ? formatTime(item.meta.time, language) : ''
    return time ? `${formatDate(date, language)} · ${time}` : formatDate(date, language)
  }
  return item.subtitle || null
}
