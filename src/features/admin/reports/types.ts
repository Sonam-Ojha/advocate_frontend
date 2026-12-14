/**
 * Phase 17 (D18): scheduled business reports (docs/SCHEDULED_REPORTS.md). Shapes of `GET /admin/reports/types`,
 * `…/schedules`, `…/runs`.
 */

export interface ReportTypeInfo {
  type: string
  available: boolean
  /** Why the type cannot run yet (`source_not_built`), null when available. */
  reason: string | null
  /** The module permission the report's data needs (on top of `reports.view`). */
  permission: string
  /** Column keys: the allowed `metrics`. */
  metrics: string[]
}

export interface ReportTypesPayload {
  types: ReportTypeInfo[]
  frequencies: string[]
  formats: string[]
  channels: string[]
  default_timezone: string
}

export type ReportFrequency = 'daily' | 'weekly' | 'monthly' | 'custom'

export interface ReportSchedule {
  uuid: string
  name: string
  type: string
  permission: string
  frequency: ReportFrequency
  days_of_week: number[]
  days_of_month: number[]
  run_time: string
  timezone: string
  format: string
  channel: string
  metrics: string[] | null
  filters: { plan?: string; days_ahead?: number }
  active: boolean
  archived: boolean
  recipient_count: number
  last_run_at: string | null
  next_run_at: string | null
  created_at: string | null
  /** Detail only: who receives it and whether they may receive it now. */
  recipients?: { uuid: string; name: string | null; allowed: boolean }[]
}

export interface ReportScheduleInput {
  name: string
  type?: string
  frequency: ReportFrequency
  days_of_week: number[]
  days_of_month: number[]
  run_time: string
  timezone: string
  recipients: string[]
  format: string
  metrics: string[] | null
  filters: { plan?: string; days_ahead?: number }
  channel: string
  active?: boolean
}

export const RUN_STATUSES = ['queued', 'running', 'completed', 'failed', 'unavailable'] as const
export type ReportRunStatus = (typeof RUN_STATUSES)[number]

export interface ReportRun {
  uuid: string
  schedule: { uuid: string; name: string; type: string } | null
  period_start: string
  period_end: string
  trigger: 'schedule' | 'manual' | string
  status: ReportRunStatus
  format: string
  downloadable: boolean
  file_size: number | null
  row_count: number | null
  error_code: string | null
  recipients_notified: number | null
  recipients_skipped: number | null
  started_at: string | null
  completed_at: string | null
  created_at: string | null
}

export const SCHEDULE_STATUS_FILTERS = ['current', 'active', 'inactive', 'archived', 'all'] as const
export type ScheduleStatusFilter = (typeof SCHEDULE_STATUS_FILTERS)[number]

/** ISO weekdays (1 = Monday … 7 = Sunday). */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const
export const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
/** Types whose data can be limited to one plan code. */
export const PLAN_FILTER_TYPES = ['revenue', 'subscriptions']
