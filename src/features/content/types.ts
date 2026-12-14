/**
 * Phase 16, group C — the user side (advocates and clients): announcements meant for me, my support tickets, my feedback
 * (mirrors the user shapes of `App\Services\{Announcements,SupportTickets,Feedback}\*Payloads`).
 */
import type {
  AnnouncementPriority,
  AnnouncementType,
  FeedbackCategory,
  FeedbackStatus,
  FeedbackType,
  SupportCategory,
  SupportStatus,
  TicketAttachment,
  TicketRating,
} from '@/features/admin/content/types'

export type { FeedbackUserItem } from '@/features/admin/content/types'

/** The website has no client portal (#190): clients use the mobile app, which keeps its own client screens. */
export type ContentPortal = 'advocate'

export interface UserAnnouncement {
  uuid: string
  type: AnnouncementType
  type_label: string
  priority: AnnouncementPriority
  title: string
  body: string
  content_locale: 'en' | 'hi'
  starts_at: string | null
  ends_at: string | null
  published_at: string | null
  requires_acknowledgement: boolean
  dismissible: boolean
  seen_at: string | null
  acknowledged_at: string | null
  /** Phase 18: where it appears (card / banner / one-time pop-up) and an optional https link. */
  placement?: 'card' | 'banner' | 'popup'
  link?: { url: string; label: string } | null
}

export interface UserTicketSummary {
  uuid: string
  number: string
  category: SupportCategory
  subject: string
  status: SupportStatus
  created_at: string | null
  last_activity_at: string | null
  resolved_at: string | null
  closed_at: string | null
}

export interface UserTicketMessage {
  uuid: string
  author: 'you' | 'support'
  body: string
  created_at: string | null
  attachments: TicketAttachment[]
}

export interface UserTicketDetail extends UserTicketSummary {
  can_reply: boolean
  can_reopen: boolean
  reopen_until: string | null
  can_rate: boolean
  rating: TicketRating | null
  messages: UserTicketMessage[]
}

export interface SupportOptions {
  categories: SupportCategory[]
  statuses: SupportStatus[]
  max_files: number
  max_upload_mb: number
  file_types: string[]
  reopen_days: number
}

export interface FeedbackOptions {
  types: FeedbackType[]
  categories: FeedbackCategory[]
  statuses: FeedbackStatus[]
}
