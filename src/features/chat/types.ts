/**
 * Chat, groups and reports (Phase 14). Mirrors backend ChatPayloads, ConversationController,
 * MessageController, GroupController and ChatSettingsController (docs/MESSAGING_AND_COMMUNITY.md).
 * Self-contained so the mobile app can copy this file as is — keep the two copies in sync.
 */

export interface ChatPagination {
  page: number
  per_page: number
  total: number
  last_page: number
}

export interface ChatPaginated<T> {
  items: T[]
  pagination: ChatPagination
}

export type PersonRole = 'advocate' | 'client' | 'other'

/** Null when the person hides it (or the viewer does), or for the viewer themself. */
export interface Presence {
  online: boolean
  last_seen_at: string | null
}

export interface Person {
  uuid: string
  name: string
  initials: string
  role: PersonRole
  presence: Presence | null
}

export type ContactRelation = 'client' | 'connection' | 'chamber' | 'advocate'

export interface Contact extends Person {
  relation: ContactRelation
}

export type ConversationType = 'direct' | 'case' | 'group'
export type ConversationFilter = 'all' | 'unread' | 'direct' | 'case' | 'group' | 'archived'
export const CONVERSATION_FILTERS: ConversationFilter[] = ['all', 'unread', 'direct', 'case', 'group', 'archived']

export type GroupVisibility = 'public' | 'private'
export type GroupPosting = 'everyone' | 'admins'
export type MemberRole = 'owner' | 'admin' | 'member'

export interface GroupSummary {
  visibility: GroupVisibility | null
  posting: GroupPosting | null
  join_approval: boolean
  description: string | null
  /** Null when the viewer is not (or no longer) a member. */
  my_role: MemberRole | null
  member_count: number
  has_photo: boolean
  photo_version: number | null
  chamber: { uuid: string; name: string } | null
  /** `active` or `closed` (closed by a moderator). */
  status: string | null
}

export type MessageType = 'text' | 'file' | 'voice' | 'system'
export type AttachmentKind = 'image' | 'document' | 'audio'

export const SYSTEM_KINDS = [
  'group_created',
  'group_renamed',
  'member_joined',
  'member_added',
  'member_left',
  'member_removed',
  'admin_added',
  'admin_removed',
  'owner_changed',
] as const
export type SystemKind = (typeof SYSTEM_KINDS)[number]

export interface SystemInfo {
  kind: string
  params: Record<string, string>
}

export interface MessagePreview {
  uuid: string
  type: MessageType
  text: string | null
  deleted: boolean
  mine: boolean
  sender_name: string | null
  attachment_kind: AttachmentKind | null
  system: SystemInfo | null
  created_at: string | null
}

export interface Conversation {
  uuid: string
  type: ConversationType
  title: string
  initials: string
  /** Direct conversations: the other person (with presence). */
  other: Person | null
  case: { uuid: string; title: string; case_number: string | null } | null
  group: GroupSummary | null
  unread_count: number
  muted: boolean
  muted_until: string | null
  archived: boolean
  pinned: boolean
  last_message: MessagePreview | null
  last_message_at: string | null
  closed: boolean
  created_at: string | null
}

export interface UnreadCounts {
  conversations: number
  messages: number
}

export interface InboxPage extends ChatPaginated<Conversation> {
  unread: UnreadCounts
}

export interface ConversationMember extends Person {
  member_role: MemberRole
}

export interface ConversationDetail extends Conversation {
  members: ConversationMember[]
  pinned_messages: Message[]
  can: { send: boolean; manage: boolean; pin: boolean }
  /** Direct conversations: either person blocked the other. */
  blocked: boolean
}

export interface Attachment {
  uuid: string
  kind: AttachmentKind
  name: string
  extension: string
  mime_type: string
  size_bytes: number
  duration_seconds: number | null
}

export interface Reaction {
  emoji: string
  count: number
  /** Uuids of the people who reacted. */
  users: string[]
}

export interface ReplyQuote {
  uuid: string
  sender_name: string | null
  text: string | null
  deleted: boolean
  attachment_kind: AttachmentKind | null
}

/** Ticks of my own messages; null for other people's messages and system lines. */
export type MessageStatus = 'sent' | 'delivered' | 'read'

export interface Message {
  uuid: string
  /** Only on my own messages (null in broadcasts). */
  client_message_id: string | null
  type: MessageType
  body: string | null
  deleted: boolean
  edited: boolean
  forwarded: boolean
  announcement: boolean
  pinned: boolean
  system: SystemInfo | null
  sender: Person | null
  reply_to: ReplyQuote | null
  attachments: Attachment[]
  reactions: Reaction[]
  status: MessageStatus | null
  created_at: string | null
  edited_at: string | null
}

export interface MessagePage {
  /** Oldest first. */
  items: Message[]
  has_more: boolean
  receipts: { read: string | null; delivered: string | null } | null
}

/** What the website keeps in the TanStack cache for one conversation's messages. */
export interface MessagesState {
  items: Message[]
  /** Older messages exist on the server. */
  has_more: boolean
}

export interface MediaItem extends Attachment {
  message: string | null
  sender_name: string | null
  created_at: string | null
}

export interface SearchHit {
  message: MessagePreview
  conversation: { uuid: string; type: ConversationType; title: string | null }
}

export type LastSeenVisibility = 'everyone' | 'contacts' | 'nobody'

export interface ChatLimits {
  max_files: number
  max_upload_mb: number
  max_length: number
  edit_minutes: number
  voice_max_seconds: number
  /** Accepted file extensions. */
  types: string[]
}

export interface ChatSettings {
  last_seen_visibility: LastSeenVisibility
  read_receipts: boolean
  /** The emoji people can react with. */
  reactions: string[]
  limits: ChatLimits
}

export interface BlockedPerson extends Person {
  blocked_at: string | null
}

export type MuteOption = '8h' | '1w' | 'always'

export interface ConversationSettingsInput {
  pinned?: boolean
  archived?: boolean
  mute?: MuteOption | null
}

// ── Groups ────────────────────────────────────────────────────────────────

export type GroupStatusForMe = 'member' | 'invited' | 'requested' | 'none'

/** What anyone who can see a group may know (no messages). */
export interface PublicGroup extends GroupSummary {
  uuid: string
  name: string
  initials: string
  created_at: string | null
  my_status: GroupStatusForMe
}

export interface GroupInput {
  name: string
  description?: string | null
  visibility: GroupVisibility
  join_approval?: boolean
  posting?: GroupPosting
  chamber?: string | null
  members?: string[]
}

export interface GroupRequest {
  uuid: string
  type: 'invite' | 'request'
  message: string | null
  user: Person
  created_at: string | null
}

export interface GroupInvitation {
  uuid: string
  group: PublicGroup
  invited_by: Person | null
  created_at: string | null
}

// ── Reports ───────────────────────────────────────────────────────────────

export const REPORT_REASONS = ['spam', 'harassment', 'confidential', 'misinformation', 'inappropriate', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export type ReportSubject = 'message' | 'post' | 'comment' | 'user' | 'group'

export interface ReportInput {
  type: ReportSubject
  id: string
  reason: ReportReason
  details?: string | null
}

// ── Real-time events (docs/MESSAGING_AND_COMMUNITY.md §3) ────────────────

export type ConversationEvent =
  | { type: 'message.sent'; message: Message }
  | { type: 'message.updated'; message: Message }
  | { type: 'message.deleted'; message: string }
  | { type: 'reaction.changed'; message: string; reactions: Reaction[] }
  | { type: 'read'; user: string; message: string | null }
  | { type: 'delivered'; user: string; message: string | null }
  | { type: 'typing'; user: string; name: string }

export interface InboxEvent {
  conversation: string
  unread_count?: number
  removed?: boolean
}

/** People typing in a conversation: user uuid → name and when the event arrived (ms). */
export type TypingState = Record<string, { name: string; at: number }>

// ── Outgoing messages (offline queue, D9) ────────────────────────────────

export type OutgoingStatus = 'sending' | 'queued' | 'failed'

export interface OutgoingMessage {
  /** Made once per message and resent on every retry. */
  client_message_id: string
  conversation: string
  body: string
  files: File[]
  reply_to: ReplyQuote | null
  voice: boolean
  duration: number | null
  announcement: boolean
  status: OutgoingStatus
  /** The server's (translated) reason for a failed send. */
  error: string | null
  created_at: string
}
