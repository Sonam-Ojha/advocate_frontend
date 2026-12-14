/** A person's own moderation appeals (Phase 16). Mirrors Community\AppealController (no moderator identity, no report details). */

export type MyAppealStatus = 'pending' | 'upheld' | 'overturned' | 'withdrawn'

export interface MyAppeal {
  uuid: string
  status: MyAppealStatus
  subject_type: 'restriction' | 'action'
  subject: string
  restriction_kind: 'community' | 'messaging' | 'suspension' | null
  content_type: string | null
  statement: string
  decision_reason: string | null
  decided_at: string | null
  withdrawn_at: string | null
  created_at: string | null
}

export interface AppealableRestriction {
  uuid: string
  kind: 'community' | 'messaging' | 'suspension'
  reason: string | null
  starts_at: string | null
  ends_at: string | null
  /** uuid of my appeal that is still waiting, if any. */
  open_appeal: string | null
}

export interface AppealableRemoval {
  uuid: string
  content_type: string | null
  content: string | null
  /** The post's title (for a comment: the title of its post). */
  title: string | null
  reason: string | null
  removed_at: string | null
  open_appeal: string | null
}

export interface Appealable {
  restrictions: AppealableRestriction[]
  removals: AppealableRemoval[]
}

/** Server limits of an appeal statement. */
export const STATEMENT_MIN = 10
export const STATEMENT_MAX = 2000
