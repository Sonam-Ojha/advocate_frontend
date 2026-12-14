/** Community moderation (Phase 14, Super Admin web only). Mirrors Admin\ModerationController. */

export interface ModPerson {
  uuid: string
  name: string
  role: string | null
}

export type ModReportStatus = 'open' | 'actioned' | 'dismissed'
export type ModSubject = 'message' | 'post' | 'comment' | 'user' | 'group'

export interface ModReport extends ModQueueState {
  uuid: string
  type: ModSubject
  subject: string
  reason: string
  details: string | null
  /** A copy of the reported item only (text, file names, sender), taken when it was reported. */
  snapshot: Record<string, unknown> | null
  status: ModReportStatus
  resolution: string | null
  reporter: ModPerson | null
  subject_user: ModPerson | null
  handled_by: string | null
  handled_at: string | null
  created_at: string | null
}
export interface ModRestriction {
  uuid: string
  kind: 'community' | 'messaging' | 'suspension'
  reason: string | null
  active: boolean
  starts_at: string | null
  ends_at: string | null
  lifted_at: string | null
}

export interface ModAction {
  uuid: string
  action: string
  subject_type: string | null
  subject: string | null
  reason: string | null
  properties: Record<string, unknown> | null
  moderator: string | null
  target: ModPerson | null
  created_at: string | null
}

export interface ModUserRecord extends ModPerson {
  status: string
  restrictions: ModRestriction[]
  reports_against: number
  warnings: number
  history: ModAction[]
}

export interface ModReportDetail extends ModReport {
  other_reports: number
  subject_state: string | null
  author_record: ModUserRecord | null
}

export interface ModOverview {
  open_reports: number
  open_by_type: Record<string, number>
  actions_last_7_days: number
  active_restrictions: number
  removed_posts: number
  published_posts: number
  closed_groups: number
}

export interface ModPost {
  uuid: string
  title: string
  body: string
  kind: string
  category: string | null
  status: 'published' | 'removed' | string
  removed_reason: string | null
  author: ModPerson | null
  like_count: number
  comment_count: number
  created_at: string | null
}

export interface ModGuidelines {
  guidelines_en: string | null
  guidelines_hi: string | null
  version: number
  updated_at: string | null
}

export interface ModCategory {
  uuid: string
  slug: string
  name_en: string
  name_hi: string
  position: number
  is_active: boolean
  posts: number
}

export interface ModPage<T> {
  items: T[]
  pagination: { page: number; per_page: number; total: number; last_page: number }
}

export type ReportActionKind = 'dismiss' | 'remove_content' | 'warn' | 'restrict' | 'suspend'

export interface ReportActionInput {
  action: ReportActionKind
  reason: string
  kind?: 'community' | 'messaging'
  days?: number
}

export type UserActionInput = Omit<ReportActionInput, 'action'> & { action: 'warn' | 'restrict' | 'suspend' }

// ── Phase 16: queue priority and assignment, moderator activity, appeals ──

export const REPORT_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const
export type ModPriority = (typeof REPORT_PRIORITIES)[number]

/** Priority and assignment of a report (Phase 16; optional so an earlier payload still renders). */
export interface ModQueueState {
  /** Set by a moderator, else derived from the reason by the server. */
  priority?: ModPriority
  priority_source?: 'moderator' | 'reason'
  assigned_to?: { uuid: string; name: string } | null
  assigned_at?: string | null
}

export interface ModReportCounts {
  status: Record<string, number>
  reason: Record<string, number>
  priority: Record<string, number>
  type: Record<string, number>
  assigned_to_me: number
  unassigned: number
}

export interface ModReportList extends ModPage<ModReport> {
  counts?: ModReportCounts
}

/** An active admin who may act on reports. */
export interface ModModerator {
  uuid: string
  name: string
  open_assigned: number
}

export interface ModActivity {
  from: string
  to: string
  timezone: string
  actions: string[]
  totals: Record<string, number>
  items: { moderator: { uuid: string; name: string } | null; total: number; by_action: Record<string, number>; last_action_at: string }[]
}

export type AppealStatus = 'pending' | 'upheld' | 'overturned' | 'withdrawn'
export const APPEAL_STATUSES: AppealStatus[] = ['pending', 'upheld', 'overturned', 'withdrawn']
export type AppealSubjectType = 'restriction' | 'action'

export interface ModAppealRestriction {
  uuid: string
  kind: ModRestriction['kind']
  reason: string | null
  active: boolean
  starts_at: string | null
  ends_at: string | null
  lifted_at: string | null
  restricted_by?: string | null
}

export interface ModAppealRemoval {
  uuid: string
  action: string
  content_type: string | null
  content: string | null
  reason: string | null
  created_at: string | null
  moderator?: string | null
  content_state?: string | null
  /** The report's own snapshot of the removed item (never the conversation around it). */
  report?: { uuid: string; reason: string; snapshot: Record<string, unknown> | null } | null
}

export interface ModAppeal {
  uuid: string
  status: AppealStatus
  subject_type: AppealSubjectType
  subject: ModAppealRestriction | ModAppealRemoval | null
  statement: string
  appellant: ModPerson | null
  decided_by: { uuid: string; name: string } | null
  decided_at: string | null
  decision_reason: string | null
  withdrawn_at: string | null
  created_at: string | null
  earlier_appeals?: number
}

export interface ModAppealList extends ModPage<ModAppeal> {
  counts: Record<string, number>
}
