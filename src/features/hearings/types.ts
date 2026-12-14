/**
 * Hearings and hearing reminders API contract (Phase 07).
 * Keep in sync with backend App\Http\Resources\Hearings\* and
 * docs/HEARINGS_AND_REMINDERS.md.
 */
import type { DeliveryStatus, NotificationChannel } from '@/features/notifications/types'

export const HEARING_STATUSES = ['scheduled', 'held', 'adjourned', 'cancelled'] as const
export type HearingStatus = (typeof HEARING_STATUSES)[number]

/** Outcomes that can be recorded on a scheduled hearing. */
export const OUTCOME_STATUSES = ['held', 'adjourned', 'cancelled'] as const
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number]

/** List scopes of GET /hearings (without from/to). */
export const HEARING_SCOPES = ['upcoming', 'overdue', 'past', 'all'] as const
export type HearingScope = (typeof HEARING_SCOPES)[number]

export interface HearingLink {
  uuid: string
  hearing_date: string
  status: HearingStatus
}

export interface Hearing {
  uuid: string
  case: { uuid: string; title: string; case_number: string | null } | null
  /** YYYY-MM-DD in the practice timezone. */
  hearing_date: string
  /** HH:MM (24-hour) or null. */
  hearing_time: string | null
  court_name: string | null
  courtroom: string | null
  judge_name: string | null
  purpose: string | null
  /** Preparation notes: advocates only (absent for clients). */
  notes?: string | null
  status: HearingStatus
  outcome: string | null
  adjournment_reason: string | null
  outcome_recorded_at: string | null
  previous: HearingLink | null
  next: HearingLink | null
  /** Member the hearing is assigned to (Phase 08; advocates only). */
  assignee?: { uuid: string; name: string } | null
  created_at: string | null
  updated_at: string | null
}

/** GET /hearings?from&to */
export interface HearingRange {
  from: string
  to: string
  items: Hearing[]
}

/** GET /cases/{case}/hearings: history, latest first. */
export interface CaseHearings {
  /** The case's next scheduled hearing. */
  next: string | null
  items: Hearing[]
}

export interface HearingInput {
  hearing_date: string
  hearing_time: string | null
  court_name: string | null
  courtroom: string | null
  judge_name: string | null
  purpose: string | null
  notes: string | null
  /** Member uuid or null (Phase 08). Someone other than yourself needs work.assign. */
  assigned_to?: string | null
  /** Corrections once an outcome is recorded (PATCH only). */
  outcome?: string | null
  adjournment_reason?: string | null
}

export interface NextHearingInput {
  hearing_date: string
  hearing_time: string | null
  purpose: string | null
  courtroom: string | null
}

export interface OutcomeInput {
  status: OutcomeStatus
  outcome: string | null
  adjournment_reason: string | null
  next_hearing?: NextHearingInput
}

export type ReminderStatus = 'pending' | 'queued' | 'sent' | 'skipped' | 'cancelled' | 'failed'
export type ReminderAudience = 'advocate' | 'client'

export interface ReminderDelivery {
  channel: NotificationChannel
  provider: string | null
  status: DeliveryStatus
  error_code: string | null
  sent_at: string | null
}

export interface Reminder {
  uuid: string
  audience: ReminderAudience
  /** Recipient's name. */
  recipient: string | null
  days_before: number
  hearing_date: string
  remind_at: string
  status: ReminderStatus
  skip_reason: string | null
  sent_at: string | null
  deliveries: ReminderDelivery[]
}

export interface ReminderSettingsValues {
  advocate_days: number[]
  client_days: number[]
  /** HH:MM, practice timezone. */
  send_time: string
  client_reminders: boolean
}

export interface ReminderSettingsData {
  settings: ReminderSettingsValues & { customized: boolean; timezone: string }
  defaults: ReminderSettingsValues
  limits: { max_offsets: number; max_days_before: number }
  can_edit: boolean
}
