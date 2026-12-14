/**
 * Phase 16 group A: advocates, verification, clients and deletion requests (mirrors `App\Services\People\PeoplePayloads`).
 * Account-level data and counts only; verification is always manual (`method: 'manual'`).
 */

export const ACCOUNT_STATUSES = ['active', 'suspended', 'deactivated'] as const
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number]

export const VERIFICATION_FILTERS = ['unverified', 'pending', 'verified'] as const
export type AdvocateVerificationState = (typeof VERIFICATION_FILTERS)[number]

/** `SubscriberDirectory::STATUSES` (list filter and row value). */
export const ACCESS_FILTERS = ['complimentary_lifetime', 'complimentary_temporary', 'trial', 'active', 'grace', 'expired', 'none'] as const

export const VERIFICATION_REQUEST_STATUSES = ['submitted', 'needs_info', 'approved', 'rejected', 'cancelled'] as const
export type VerificationRequestStatus = (typeof VERIFICATION_REQUEST_STATUSES)[number]

export const VERIFICATION_DOCUMENT_KINDS = ['enrollment_certificate', 'bar_id_card', 'practice_certificate', 'other'] as const

export const DELETION_STATUSES = ['pending', 'approved', 'declined', 'cancelled'] as const
export type DeletionRequestStatus = (typeof DELETION_STATUSES)[number]

export type PeopleKind = 'advocates' | 'clients'

export interface PersonAccount {
  uuid: string
  name: string
  email: string | null
  phone: string | null
  status: AccountStatus | null
  email_verified: boolean
  phone_verified: boolean
  preferred_locale: string | null
  last_login_at: string | null
  created_at: string | null
}

export interface AdvocateRow extends PersonAccount {
  enrollment_number: string | null
  bar_council: string | null
  verification_status: AdvocateVerificationState
  access_status: string | null
  cases: number | null
  clients: number | null
  has_admin_access: boolean
}

export interface ClientRow extends PersonAccount {
  linked_advocates: number
  open_reports: number
}

export type PersonRow = AdvocateRow | ClientRow

export interface PeopleFilters {
  search?: string
  status?: string
  verification?: string
  access?: string
  reported?: string
  from?: string
  to?: string
  sort?: string
}

export interface PersonRef {
  uuid: string
  name: string
}

export interface SignInEvent {
  uuid: string
  type: string | null
  method: string | null
  channel: string | null
  portal: string | null
  reason: string | null
  occurred_at: string | null
}

export interface AdminNote {
  uuid: string
  body: string
  author: PersonRef | null
  created_at: string | null
}

export interface PersonAuditEntry {
  uuid: string
  action: string
  module: string
  target_type: string | null
  admin: PersonRef | null
  reason: string | null
  changes: { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null } | null
  result: string
  created_at: string | null
}

export interface ModerationSummary {
  open_reports: number
  open_reports_by_reason: Record<string, number>
  reports_total: number
  active_restrictions: number
  restrictions: {
    uuid: string
    kind: string
    reason: string | null
    starts_at: string | null
    ends_at: string | null
    lifted_at: string | null
    active: boolean
  }[]
  restriction_kinds: string[]
}

export interface VerificationDocument {
  uuid: string
  kind: string
  original_name: string
  mime_type: string | null
  size_bytes: number | null
  uploaded_at: string | null
}

export interface VerificationRequest {
  uuid: string
  method: 'manual'
  status: VerificationRequestStatus
  bar_council: string | null
  enrollment_number: string | null
  /** `YYYY-MM-DD` (calendar date; never parse with `new Date`). */
  enrollment_date: string | null
  name_on_roll: string | null
  note: string | null
  info_request: string | null
  info_requested_at: string | null
  decision_reason: string | null
  decided_at: string | null
  cancelled_at: string | null
  reverification: { reason: string | null; required_at: string } | null
  submitted_at: string | null
  /** Null in lists (only the count is sent there). */
  documents: VerificationDocument[] | null
  documents_count?: number
  decided_by?: PersonRef | null
}

export interface AdminVerificationRequest extends VerificationRequest {
  advocate:
    | (PersonAccount & {
        verification_status: AdvocateVerificationState
        profile_enrollment_number: string | null
        profile_bar_council: string | null
      })
    | null
  decided_by: PersonRef | null
}

export interface AdminVerificationDetail extends AdminVerificationRequest {
  history: VerificationRequest[]
}

export interface DeletionRequest {
  uuid: string
  status: DeletionRequestStatus
  reason: string | null
  response: string | null
  requested_at: string | null
  decided_at: string | null
  cancelled_at: string | null
  /** Always false: approval deactivates the account, nothing is erased. */
  erases_data: false
}

export interface AdminDeletionRequest extends DeletionRequest {
  role: string
  account: PersonAccount | null
  decided_by: PersonRef | null
}

interface PersonDetailCommon {
  account: PersonAccount
  has_admin_access: boolean
  sign_in_events: SignInEvent[]
  moderation: ModerationSummary
  notes: AdminNote[]
  audit: PersonAuditEntry[]
  deletion_request: DeletionRequest | null
}

export interface AdvocateDetail extends PersonDetailCommon {
  profile: { enrollment_number: string | null; bar_council: string | null; verification_status: AdvocateVerificationState }
  verification: { method: 'manual'; status: AdvocateVerificationState; requests: VerificationRequest[] }
  subscription: {
    access: {
      enforced: boolean
      mode: 'full' | 'read_only'
      status: string
      plan: { uuid: string; code: string; name: string; billing_cycle: string } | null
      ends_at: string | null
      grace_ends_at: string | null
      days_left: number | null
      complimentary: { type: string; expires_at: string | null } | null
    } | null
    subscription: { uuid: string; status: string; source: string; plan: { name: string } | null; started_at: string | null; ends_at: string | null } | null
  }
  counts: {
    cases: number | null
    cases_active: number | null
    cases_closed: number | null
    cases_archived: number | null
    clients: number | null
    clients_with_portal: number | null
    documents: number
    chambers: number
    statistics_refreshed_at: string | null
  }
}

export interface ClientDetail extends PersonDetailCommon {
  counts: { linked_advocates: number }
}

export type PersonDetail = AdvocateDetail | ClientDetail

export interface BulkResult {
  results: { uuid: string; result: 'done' | 'skipped'; code: string | null }[]
  done: number
  skipped: number
}

/** The advocate's own verification (`GET /account/verification`). */
export interface MyVerificationState {
  method: 'manual'
  status: AdvocateVerificationState
  profile: { enrollment_number: string | null; bar_council: string | null }
  current: VerificationRequest | null
  can_submit: boolean
  history: VerificationRequest[]
  limits: { max_documents: number; max_file_mb: number; types: string[] }
  document_kinds: string[]
}
