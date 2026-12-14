/**
 * Super Admin court tracker console (Phase 12): /admin/courts/*. Web-only (no admin screens in the app).
 * Account-level data and counts only — never a case, a CNR number or a party.
 */
import type { Paginated } from '@/features/practice/types'
import type { Court, CourtDataSource, Courtroom, CourtroomUpdate, CourtType, OfficialServices, PersonRef, ProviderRef, ReportingState } from '../types'

export type ReportingMode = 'all' | 'approved'

export interface CourtOverview {
  feature_enabled: boolean
  today: string
  provider: ProviderRef | null
  directory: { courts: number; courtrooms: number; inactive_courts: number }
  board: { reports_today: number; rooms_today: number; reporters_today: number; reports_30_days: number }
  reporters: { approved: number; blocked: number }
  tracking: { cases_with_court_record: number; cause_list_entries_today: number }
  provider_requests_30_days: { succeeded: number; failed: number }
  official: OfficialServices
}

export interface CourtProvider {
  key: string
  label: string
  source: CourtDataSource
  /** Development sandbox: invented data, never offered in production. */
  sandbox: boolean
  enabled: boolean
  configured: boolean
  usable: boolean
  has_base_url: boolean
  base_url: string | null
  effective_base_url: string | null
  default_base_url: string | null
  needs_api_key: boolean
  /** The key itself is never returned. */
  has_api_key: boolean
  api_key_source: 'database' | 'environment' | null
  timeout_seconds: number | null
  effective_timeout_seconds: number
  last_tested_at: string | null
  last_test_status: string | null
  last_test_error: string | null
  updated_at: string | null
}

export interface CourtProvidersData {
  active: string | null
  providers: CourtProvider[]
}

export interface CourtProviderInput {
  enabled?: boolean
  base_url?: string | null
  /** Write-only. */
  api_key?: string
  clear_api_key?: boolean
  timeout_seconds?: number | null
}

export interface CourtProviderTest {
  ok: boolean
  error_code: string | null
  latency_ms: number | null
  provider: CourtProvider
}

export interface CourtAdminSettings {
  saved: boolean
  reporting_mode: ReportingMode
  approaching_items: number
  stale_minutes: number
  timezone: string
  updated_at: string | null
}

export type CourtAdminSettingsInput = Partial<Pick<CourtAdminSettings, 'reporting_mode' | 'approaching_items' | 'stale_minutes'>>

export interface CourtInput {
  name?: string
  type?: CourtType
  city?: string | null
  state?: string | null
  is_active?: boolean
}

export interface CourtroomInput {
  name?: string
  judge_name?: string | null
  is_active?: boolean
}

export type ReporterStatus = 'approved' | 'blocked'

export interface CourtReporterRow {
  uuid: string
  name: string
  email: string | null
  phone: string | null
  decision: { status: ReporterStatus; reason: string | null; decided_by: PersonRef | null; decided_at: string | null } | null
  state: ReportingState
  reports: number
  last_report_at: string | null
}

export type CourtReportersData = Paginated<CourtReporterRow> & { reporting_mode: ReportingMode }

export interface AdminCourtUpdate extends CourtroomUpdate {
  board_date: string
  courtroom: Courtroom
}

export type { Court, Paginated }

// ── Phase 16: court master data (admin-typed or CSV; never fetched from a court website) ──

export const MASTER_FIELDS = ['name', 'type', 'state', 'district', 'city', 'complex_name', 'establishment_code', 'address', 'pincode'] as const
export type MasterField = (typeof MASTER_FIELDS)[number]

export interface MasterCourt {
  uuid: string
  name: string
  type: CourtType
  state: string | null
  district: string | null
  city: string | null
  complex_name: string | null
  establishment_code: string | null
  address: string | null
  pincode: string | null
  /** `manual` (admin or advocate typed) or `community`; null for older rows. */
  source: CourtDataSource | null
  is_active: boolean
  courtrooms_count: number
  updated_at: string | null
}

/** What refers to a court (counts only; never which case or whose). */
export interface MasterCourtUsage {
  courtrooms: number
  cause_list_items: number
  board_updates: number
  cases: number
  hearings: number
}

export interface MasterCourtDetail extends MasterCourt {
  usage: MasterCourtUsage
  can_delete: boolean
}

export type MasterCourtList = Paginated<MasterCourt> & { counts: { total: number; active: number; inactive: number } }

export interface MasterHierarchy {
  level: 'state' | 'district' | 'complex'
  items: { value: string | null; courts: number; active: number }[]
}

export type MasterCourtInput = Partial<Record<Exclude<MasterField, 'type'>, string | null>> & { type?: CourtType }

export type MasterPreviewOutcome = 'new' | 'duplicate' | 'invalid'

export interface MasterPreviewRow {
  line: number
  data: Partial<Record<MasterField, string>>
  outcome: MasterPreviewOutcome
  /** Translated by the server. */
  reasons: string[]
  fields?: string[]
  reason_codes?: string[]
  court?: { uuid: string; name: string; is_active: boolean }
}

export interface MasterPreview {
  uuid: string
  columns: string[]
  counts: Partial<Record<MasterPreviewOutcome | 'total', number>>
  rows: MasterPreviewRow[]
  expires_at: string
  expired: boolean
  committed_at: string | null
  result: { created: number; skipped: number } | null
}
