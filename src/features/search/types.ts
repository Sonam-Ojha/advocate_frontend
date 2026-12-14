/**
 * Universal search (Phase 15, D5): `GET /search?q=&type=&page=&per_page=`. Contract in
 * docs/PHASE_15_PLAN.md §3. The server applies every access rule; the client only renders.
 * The app keeps a copy of these types — keep in sync.
 */
import type { Pagination } from '@/features/practice/types'
import type { NotificationLink } from '@/features/notifications/types'

export const ADVOCATE_SEARCH_TYPES = [
  'cases',
  'clients',
  'hearings',
  'tasks',
  'documents',
  'notes',
  'advocates',
  'referrals',
  'chats',
  'groups',
  'posts',
  'library',
] as const

export type SearchType = (typeof ADVOCATE_SEARCH_TYPES)[number]
/** The website has no client portal (#190): clients use the mobile app, which keeps its own client screens. */
export type SearchPortal = 'advocate'

export interface SearchItem {
  type: SearchType
  uuid: string
  title: string
  subtitle: string | null
  meta: Record<string, unknown>
  /** Where the result leads: a `type` plus uuids only (like notification links), or null. */
  link: NotificationLink | null
}

export interface SearchGroup {
  type: SearchType
  total: number
  items: SearchItem[]
}

/** Without `type`: up to 5 results per type. */
export interface SearchGroups {
  query: string
  groups: SearchGroup[]
}

/** With `type`: one type, paginated. */
export interface SearchPage {
  query: string
  type: SearchType
  items: SearchItem[]
  pagination: Pagination
}

export const SEARCH_MIN_LENGTH = 2
export const SEARCH_MAX_LENGTH = 100
export const SEARCH_DEBOUNCE_MS = 300

const SEARCH_TYPES: Record<SearchPortal, readonly SearchType[]> = { advocate: ADVOCATE_SEARCH_TYPES }

export function searchTypesFor(portal: SearchPortal): readonly SearchType[] {
  return SEARCH_TYPES[portal]
}

export function isSearchType(value: string | null | undefined, portal: SearchPortal): value is SearchType {
  return !!value && (searchTypesFor(portal) as readonly string[]).includes(value)
}
