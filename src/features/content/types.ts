/**
 * Phase 16, group C — the user side (advocates and clients): my support tickets, my feedback
 * (mirrors the user shapes of `App\Services\{SupportTickets,Feedback}\*Payloads`).
 */
import type {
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
