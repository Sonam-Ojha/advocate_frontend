/**
 * Advocate community (Phase 14). Mirrors backend CommunityPayloads and CommunityController
 * (docs/MESSAGING_AND_COMMUNITY.md). Self-contained so the mobile app can copy it — keep in sync.
 */

export interface CommunityPagination {
  page: number
  per_page: number
  total: number
  last_page: number
}

export interface CommunityCategory {
  uuid: string
  slug: string
  /** In the request language. */
  name: string
  name_en: string
  name_hi: string
  position: number
  is_active: boolean
}

export const POST_KINDS = ['discussion', 'question', 'knowledge'] as const
export type PostKind = (typeof POST_KINDS)[number]

export type FeedScope = 'all' | 'following' | 'bookmarked' | 'mine'
export type FeedSort = 'latest' | 'trending' | 'top'

/** Name, headline, city and the platform's verified badge (never a phone or email). */
export interface CommunityAuthor {
  uuid: string
  name: string
  initials: string
  role: 'advocate' | 'client' | 'other'
  presence: null | { online: boolean; last_seen_at: string | null }
  headline: string | null
  city: string | null
  /** Only from the platform's advocate verification. */
  verified: boolean
}

export interface CommunityAdvocate extends CommunityAuthor {
  posts: number
  followers: number
  following: number
  followed_by_me: boolean
  me: boolean
}

export interface PostAttachment {
  uuid: string
  kind: 'image' | 'document' | 'audio'
  name: string
  extension: string
  mime_type: string
  size_bytes: number
}

export interface CommunityPost {
  uuid: string
  kind: PostKind
  title: string
  /** Cut to 400 characters in lists (`truncated`), whole on the detail. */
  body: string
  truncated: boolean
  category: CommunityCategory
  author: CommunityAuthor | null
  mine: boolean
  status: 'published' | 'removed' | string
  /** Only for the author of a removed post. */
  removed_reason: string | null
  like_count: number
  comment_count: number
  bookmark_count: number
  liked: boolean
  bookmarked: boolean
  answered: boolean
  /** Detail only: uuid of the accepted comment. */
  accepted_comment: string | null
  attachments: PostAttachment[]
  edited: boolean
  created_at: string | null
  last_activity_at: string | null
}

export interface CommunityComment {
  uuid: string
  /** Uuid of the comment this replies to (one level). */
  parent: string | null
  body: string
  author: CommunityAuthor | null
  mine: boolean
  like_count: number
  liked: boolean
  edited: boolean
  created_at: string | null
}

export interface CommunityOverview {
  categories: CommunityCategory[]
  guidelines: { text: string | null; version: number }
  limits: { max_title: number; max_body: number; max_comment: number; max_files: number }
  me: CommunityAdvocate
}

export interface FeedParams {
  category?: string
  kind?: PostKind | ''
  q?: string
  author?: string
  scope?: FeedScope
  sort?: FeedSort
  page?: number
}

export interface FeedPage {
  items: CommunityPost[]
  pagination: CommunityPagination
}

export interface PostInput {
  category: string
  kind: PostKind
  title: string
  body: string
  files?: File[]
  /** The author confirms the post identifies no client or case (required). */
  no_client_details: boolean
}
