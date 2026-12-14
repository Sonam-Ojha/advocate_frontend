/** Phase 19 (W2) console types: system operations (docs/SYSTEM_OPERATIONS.md, docs/BACKUPS.md). Mirrors the Laravel payloads. */

export type CheckStatus = 'ok' | 'warning' | 'critical' | 'not_configured'

export interface HealthCheck {
  status: CheckStatus
  code: string
  value?: number | string | null
}

export interface HealthRun {
  uuid: string
  status: CheckStatus
  trigger: string
  checks: Record<string, HealthCheck>
  changes: Record<string, { from: string | null; to: string }> | null
  duration_ms: number | null
  created_at: string | null
}

export interface HealthPayload {
  latest: HealthRun | null
  history: { uuid: string; status: CheckStatus; trigger: string; created_at: string | null }[]
  checks: string[]
  heartbeat_at: string | null
}

export type BackupStatus = 'queued' | 'running' | 'succeeded' | 'failed'
export type BackupType = 'database' | 'files'
export type VerifyResult = 'ok' | 'missing' | 'checksum_mismatch' | 'integrity_failed'

export interface BackupRun {
  uuid: string
  status: BackupStatus
  type: BackupType
  driver: string | null
  trigger: 'schedule' | 'manual' | string
  triggered_by: { uuid: string; name: string } | null
  size_bytes: number | null
  checksum_sha256: string | null
  error_code: string | null
  started_at: string | null
  finished_at: string | null
  verified_at: string | null
  verify_result: VerifyResult | null
  pruned_at: string | null
  created_at: string | null
}

export interface BackupSettingsSummary {
  enabled: boolean
  hour: number
  retention_days: number
  include_files: boolean
}

export interface BackupsPayload {
  items: BackupRun[]
  pagination: { page: number; per_page: number; total: number; last_page: number }
  settings: BackupSettingsSummary
  in_progress: boolean
  last_success: BackupRun | null
  driver: string
}

export type ErrorSource = 'server' | 'web' | 'app'
export type ErrorStatus = 'open' | 'resolved' | 'ignored'

export interface ErrorGroup {
  uuid: string
  source: ErrorSource
  exception_class: string | null
  message: string
  file: string | null
  line: number | null
  route_name: string | null
  method: string | null
  status_code: number | null
  release: string | null
  count: number
  status: ErrorStatus
  first_seen_at: string | null
  last_seen_at: string | null
  regressed_at: string | null
}

export interface ErrorOccurrence {
  occurred_at: string | null
  route_name: string | null
  method: string | null
  role: string | null
  platform: string | null
  app_version: string | null
}

export interface ErrorGroupDetail extends ErrorGroup {
  status_changed_at: string | null
  status_changed_by: { uuid: string; name: string } | null
  status_note: string | null
  occurrences: ErrorOccurrence[]
  occurrences_24h: number
}

export interface ErrorsPayload {
  items: ErrorGroup[]
  pagination: { page: number; per_page: number; total: number; last_page: number }
  summary: { open: number; new_24h: number; occurrences_24h: number }
}

export interface StorageScan {
  scanned_at: string | null
  disks: Record<string, { files: number; orphans: number; orphan_bytes: number; missing: number; error?: string | null }>
  orphans: number
  orphan_bytes: number
  missing: number
}

export interface StoragePayload {
  volume: { total_bytes: number; free_bytes: number; used_bytes: number; free_percent: number } | null
  areas: Record<string, { files: number; bytes: number }>
  total_bytes: number
  largest_practices: { name: string; documents: number; versions: number; bytes: number }[]
  logs_bytes: number | null
  upload_limits: Record<string, number>
  last_scan: StorageScan | null
}

export type SystemSettingsGroup = 'rate_limits' | 'uploads' | 'security' | 'backups'

export interface SystemSettingField {
  value: number | boolean | null
  default: number | boolean | null
  customized: boolean
  type: 'int' | 'bool'
  updated_at: string | null
  updated_by: { uuid: string; name: string } | null
  critical: boolean
  min?: number
  max?: number
  /** Rate limits only. */
  limiter?: string
  unit?: 'minute' | 'hour'
  refusals_24h?: number
}

export interface SystemSettingsPayload {
  group: SystemSettingsGroup
  fields: Record<string, SystemSettingField>
}
