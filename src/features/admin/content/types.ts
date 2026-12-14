/**
 * Phase 16, group C: content and support in the Super Admin console — announcements, support tickets, feedback and CMS
 * pages (mirrors `App\Services\{Announcements,SupportTickets,Feedback,Cms}\*Payloads` admin shapes).
 */

export const ANNOUNCEMENT_TYPES = ['general', 'feature', 'maintenance', 'policy', 'security', 'event', 'promotion'] as const
/** Phase 18: where an announcement appears. */
export const ANNOUNCEMENT_PLACEMENTS = ['card', 'banner', 'popup'] as const
export type AnnouncementPlacement = (typeof ANNOUNCEMENT_PLACEMENTS)[number]
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number]
export const ANNOUNCEMENT_PRIORITIES = ['low', 'normal', 'high', 'critical'] as const
export type AnnouncementPriority = (typeof ANNOUNCEMENT_PRIORITIES)[number]
export const ANNOUNCEMENT_STATES = ['draft', 'scheduled', 'active', 'ended', 'archived'] as const
export type AnnouncementState = (typeof ANNOUNCEMENT_STATES)[number]
export const ANNOUNCEMENT_ROLES = ['advocate', 'client'] as const
export type AnnouncementRole = (typeof ANNOUNCEMENT_ROLES)[number]

export interface PersonRef {
  uuid: string
  name: string
}

export interface AdminAnnouncement {
  uuid: string
  type: AnnouncementType
  priority: AnnouncementPriority
  status: 'draft' | 'published' | 'archived'
  state: AnnouncementState
  title_en: string
  title_hi: string | null
  body_en: string
  body_hi: string | null
  audience: {
    roles: AnnouncementRole[]
    plans: { uuid: string; name: string | null; code: string | null }[]
    verified_only: boolean
  }
  starts_at: string | null
  ends_at: string | null
  requires_acknowledgement: boolean
  dismissible: boolean
  notify: boolean
  placement: AnnouncementPlacement
  link_url: string | null
  link_label_en: string | null
  link_label_hi: string | null
  notification_queued_at: string | null
  published_at: string | null
  published_by: PersonRef | null
  archived_at: string | null
  created_by: PersonRef | null
  created_at: string | null
  updated_at: string | null
}

export interface AnnouncementStats {
  audience_estimate: number
  seen: number
  acknowledged: number
  dismissed: number
}

export interface AdminAnnouncementDetail extends AdminAnnouncement {
  stats?: AnnouncementStats
}

/** What a user receives (one language), as returned by the preview. */
export interface AnnouncementPreviewItem {
  uuid: string
  type: AnnouncementType
  type_label: string
  priority: AnnouncementPriority
  title: string
  body: string
  content_locale: 'en' | 'hi'
}

export interface AnnouncementPreview {
  state: AnnouncementState
  locales: { en: AnnouncementPreviewItem; hi: AnnouncementPreviewItem }
  audience_estimate: number
}

export interface AnnouncementInput {
  type: AnnouncementType
  priority: AnnouncementPriority
  title_en: string
  title_hi: string | null
  body_en: string
  body_hi: string | null
  audience_roles: AnnouncementRole[]
  audience_plans: string[]
  verified_only: boolean
  requires_acknowledgement: boolean
  dismissible: boolean
  notify: boolean
  starts_at: string | null
  ends_at: string | null
  placement: AnnouncementPlacement
  link_url: string | null
  link_label_en: string | null
  link_label_hi: string | null
}

// ── Support tickets ──

export const SUPPORT_CATEGORIES = ['account', 'billing', 'technical', 'verification', 'ai', 'courts', 'other'] as const
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]
export const SUPPORT_STATUSES = ['open', 'assigned', 'in_progress', 'waiting_for_user', 'resolved', 'closed'] as const
export type SupportStatus = (typeof SUPPORT_STATUSES)[number]
/** Statuses an admin may set (`assigned` comes only from an assignment). */
export const SETTABLE_SUPPORT_STATUSES = ['open', 'in_progress', 'waiting_for_user', 'resolved', 'closed'] as const
export const SUPPORT_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number]

export interface TicketAttachment {
  uuid: string
  name: string
  mime_type: string
  size_bytes: number
  kind: 'image' | 'document'
}

export interface TicketRating {
  score: number
  comment: string | null
  rated_at: string
}

export interface AdminTicketSummary {
  uuid: string
  number: string
  category: SupportCategory
  subject: string
  status: SupportStatus
  created_at: string | null
  last_activity_at: string | null
  resolved_at: string | null
  closed_at: string | null
  priority: SupportPriority
  requester: { uuid: string; name: string; email: string | null; role: string | null } | null
  assignee: PersonRef | null
  assigned_at: string | null
  first_response_at: string | null
  rating: number | null
}

export interface AdminTicketMessage {
  uuid: string
  internal: boolean
  author_kind: 'user' | 'admin' | string
  author: PersonRef | null
  body: string
  created_at: string | null
  attachments: TicketAttachment[]
}

export interface AdminTicketEvent {
  uuid: string
  type: string
  actor_kind: string
  actor: PersonRef | null
  properties: Record<string, unknown>
  created_at: string | null
}

export interface AdminTicketDetail extends Omit<AdminTicketSummary, 'rating'> {
  rating: TicketRating | null
  messages: AdminTicketMessage[]
  events: AdminTicketEvent[]
}

export interface SupportAdminOptions {
  categories: SupportCategory[]
  statuses: SupportStatus[]
  priorities: SupportPriority[]
  assignees: PersonRef[]
}

export interface SupportFigures {
  created: number
  open: number
  resolved: number
  average_first_response_seconds: number | null
  average_resolution_seconds: number | null
}

export interface SupportStatistics {
  from: string
  to: string
  timezone: string
  open_now: number
  unassigned_now: number
  totals: SupportFigures
  by_category: (SupportFigures & { category: SupportCategory })[]
}

export interface TicketFilters {
  search?: string
  status?: string
  priority?: string
  category?: string
  assignee?: string
  unassigned?: number
  page?: number
}

// ── Feedback ──

export const FEEDBACK_TYPES = ['bug', 'feature_request', 'improvement', 'other'] as const
export type FeedbackType = (typeof FEEDBACK_TYPES)[number]
export const FEEDBACK_CATEGORIES = ['general', 'cases', 'documents', 'hearings', 'ai', 'courts', 'billing', 'messaging', 'community', 'network', 'mobile_app', 'other'] as const
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]
export const FEEDBACK_STATUSES = ['new', 'under_review', 'planned', 'in_development', 'completed', 'rejected'] as const
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]

export interface FeedbackUserItem {
  uuid: string
  type: FeedbackType
  category: FeedbackCategory
  title: string
  description: string
  status: FeedbackStatus
  is_duplicate: boolean
  admin_response: string | null
  responded_at: string | null
  status_changed_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface AdminFeedbackEvent {
  uuid: string
  type: string
  actor: PersonRef | null
  properties: Record<string, unknown>
  created_at: string | null
}

export interface AdminFeedbackItem extends FeedbackUserItem {
  priority: SupportPriority
  internal_note: string | null
  duplicate_of: { uuid: string; title: string } | null
  duplicates_count: number
  requester: { uuid: string; name: string; email: string | null; role: string | null } | null
  events?: AdminFeedbackEvent[]
}

export interface FeedbackFilters {
  search?: string
  status?: string
  type?: string
  category?: string
  priority?: string
  duplicates?: string
  page?: number
}

// ── CMS pages ──

export const CMS_PAGE_KEYS = ['faq', 'help', 'about', 'contact', 'privacy', 'terms', 'instructions', 'disclaimer'] as const
export type CmsPageKey = (typeof CMS_PAGE_KEYS)[number]

export interface CmsVersionSummary {
  uuid: string
  key: CmsPageKey
  version: number
  status: 'draft' | 'published' | 'archived'
  title_en: string
  title_hi: string | null
  has_hindi: boolean
  change_note: string | null
  based_on_version: number | null
  created_by: PersonRef | null
  updated_by: PersonRef | null
  published_by: PersonRef | null
  published_at: string | null
  archived_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface CmsVersion extends CmsVersionSummary {
  body_en: string
  body_hi: string | null
}

export interface CmsPageOverview {
  key: CmsPageKey
  is_policy: boolean
  published: CmsVersionSummary | null
  draft: CmsVersionSummary | null
  versions: number
}

export interface CmsPageDetail {
  key: CmsPageKey
  is_policy: boolean
  published: CmsVersion | null
  draft: CmsVersion | null
  versions: CmsVersionSummary[]
}

/** The public shape of a page (one language). */
export interface PublicPage {
  key: CmsPageKey
  title: string
  body: string
  content_locale: 'en' | 'hi'
  requested_locale: 'en' | 'hi'
  version: number
  published_at: string | null
}

export interface CmsPreview {
  uuid: string
  status: string
  locales: { en: PublicPage; hi: PublicPage }
}

export interface CmsDraftInput {
  title_en: string
  title_hi: string | null
  body_en: string
  body_hi: string | null
  change_note: string | null
}
