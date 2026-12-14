/**
 * Super Admin AI API contract (Phase 09, docs/AI_INTEGRATION.md). API keys are
 * write-only: the API reports only whether a key exists and where it comes from.
 * Usage endpoints carry counts and account data only — never conversation text.
 * Phase 10 adds the legal reference library (docs/LEGAL_AI.md).
 */

import type { AiLibrarySummary } from './types'

export type ApiKeySource = 'database' | 'environment' | 'none'

export interface AdminAiProvider {
  key: string
  label: string
  enabled: boolean
  configured: boolean
  usable: boolean
  external: boolean
  model: string | null
  effective_model: string | null
  default_model: string | null
  /** Always null for providers without a base URL (mock). */
  base_url: string | null
  effective_base_url: string | null
  default_base_url: string | null
  needs_api_key: boolean
  has_api_key: boolean
  api_key_source: ApiKeySource
  timeout_seconds: number | null
  effective_timeout_seconds: number
  input_price_per_million: number | string | null
  output_price_per_million: number | string | null
  cost_tracking: 'estimate' | 'local' | 'none'
  last_tested_at: string | null
  last_test_status: 'ok' | 'failed' | null
  last_test_error: string | null
  updated_at: string | null
}

/** PATCH /admin/ai/providers/{key}: every field optional; `api_key` is never read back. */
export interface AdminAiProviderInput {
  enabled?: boolean
  model?: string | null
  base_url?: string | null
  api_key?: string
  clear_api_key?: boolean
  timeout_seconds?: number | null
  input_price_per_million?: number | null
  output_price_per_million?: number | null
}

export interface AdminAiTestResult {
  ok: boolean
  error_code: string | null
  model: string | null
  latency_ms: number
  provider: AdminAiProvider
}

export interface AdminAiLimits {
  daily_request_limit: number | null
  monthly_request_limit: number | null
  daily_token_limit: number | null
  monthly_token_limit: number | null
}

export const AI_LIMIT_FIELDS = ['daily_request_limit', 'monthly_request_limit', 'daily_token_limit', 'monthly_token_limit'] as const

export type AiLimitField = (typeof AI_LIMIT_FIELDS)[number]

export interface AdminAiSettings extends AdminAiLimits {
  saved: boolean
  default_provider: string | null
  fallback_providers: string[]
  fallback_enabled: boolean
  max_output_tokens: number
  /** Providers a chat turn tries, in order (enabled and configured only). */
  chain: string[]
  timezone: string
  feature_enabled: boolean
  updated_at: string | null
}

export interface AdminAiSettingsInput extends AdminAiLimits {
  default_provider: string | null
  fallback_providers: string[]
  fallback_enabled: boolean
  max_output_tokens: number
}

export interface AdminAiUsage {
  range: { from: string; to: string; timezone: string }
  totals: {
    requests: number
    attempts: number
    succeeded: number
    failed: number
    fallback_attempts: number
    input_tokens: number
    output_tokens: number
    total_tokens: number
    cost: number | null
    currency: string
    users: number
  }
  by_provider: {
    provider: string
    label: string
    attempts: number
    succeeded: number
    failed: number
    input_tokens: number
    output_tokens: number
    total_tokens: number
    cost: number | null
    cost_source: 'estimate' | 'local' | null
    avg_latency_ms: number | null
  }[]
  errors: { error_code: string; total: number }[]
  by_day: { date: string; requests: number; total_tokens: number }[]
  /** Phase 10: requests and tokens per purpose (chat, case, document, embedding, connection_test). */
  by_purpose?: { purpose: string; requests: number; total_tokens: number }[]
}

/** POST /admin/ai/library (and /catalogue): what was written; an existing entry is updated in place. */
export interface AdminLibraryImportResult {
  imported: AiLibrarySummary[]
  /** Entries that existed before (same as `updated`). */
  replaced: number
  created?: number
  updated?: number
  unchanged?: number
  run?: AdminLibraryRun
}

export type AdminLibraryRunType = 'file' | 'catalogue' | 'sc_open_data' | 'hc_open_data' | 'update_check' | 'reindex'
export type AdminLibraryRunStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed'

/** One import, update check or indexing run, with what it really wrote. */
export interface AdminLibraryRun {
  uuid: string
  type: AdminLibraryRunType
  params: Record<string, string | number | null>
  status: AdminLibraryRunStatus
  requested: number
  created: number
  updated: number
  unchanged: number
  failed: number
  /** Items that were not imported, with a stable reason code. */
  errors: { item: string | null; code: string }[]
  started_at: string | null
  finished_at: string | null
  created_at: string | null
}

/** GET /admin/ai/library/overview */
export interface AdminLibraryOverview {
  acts: { with_text: number; link_only: number; repealed: number }
  judgments: { total: number; by_court: { court: string; total: number }[] }
  index: { sources: number; indexed: number; passages: number; embedded: number; embedding_model: string | null; embeddings_available: boolean }
  catalogue: { acts: number; in_library: number; verified_on: string | null }
  active_run: AdminLibraryRun | null
  /** Phase 16: entries per publication status. */
  publication?: Partial<Record<LibraryPublication, number>>
}

/** GET /admin/ai/library/import-options */
export interface AdminLibraryImportOptions {
  sources: ('sc_open_data' | 'hc_open_data')[]
  high_courts: { code: string; name: string }[]
  years: { min: number; max: number }
  max_per_run: number
  license: string
}

/** POST /admin/ai/library/imports */
export interface AdminLibraryJudgmentImport {
  type: 'sc_open_data' | 'hc_open_data'
  year: number
  limit: number
  offset?: number
  court?: string
  bench?: string
  min_size_kb?: number
}

export interface AdminAiUserUsage {
  user: { uuid: string; name: string; email: string | null; phone: string | null }
  requests: number
  total_tokens: number
  cost: number | null
  last_used_at: string | null
  /** The user's own limits (null = platform default). */
  limit_overrides: AdminAiLimits
  /** Effective limits (override ?? platform default; null = no limit). */
  limits: AdminAiLimits
  external_consent_at: string | null
}

// ── Phase 16: publication workflow of the legal library (web only) ──

/** Only `published` entries are used by the assistant (retrieval, citation checks) and shown to advocates. */
export type LibraryPublication = 'draft' | 'published' | 'archived'
export const LIBRARY_PUBLICATIONS: LibraryPublication[] = ['draft', 'published', 'archived']

/** Admin-only fields of a library entry (optional so an earlier payload still renders). */
export interface AdminLibraryWorkflowFields {
  publication_status?: LibraryPublication
  published_at?: string | null
  archived_at?: string | null
  title_hi?: string | null
  summary_hi?: string | null
  category?: string | null
}

/** GET /admin/ai/library/categories (labels translated by the server). */
export interface AdminLibraryCategories {
  items: { key: string; label: string; entries: number }[]
  uncategorised: number
}

export type LibraryPreviewOutcome = 'new' | 'update' | 'duplicate' | 'invalid'

export interface AdminLibraryPreviewRow {
  row: number
  kind: string | null
  title: string | null
  outcome: LibraryPreviewOutcome
  /** Translated by the server. */
  reasons: string[]
  reason_codes?: string[]
  entry: { uuid: string; title: string; version: number; publication_status: LibraryPublication; text_status: string } | null
}

/** POST /admin/ai/library/import-previews: nothing is written until the same admin commits it before it expires. */
export interface AdminLibraryPreview {
  uuid: string
  counts: Partial<Record<LibraryPreviewOutcome | 'total', number>>
  rows: AdminLibraryPreviewRow[]
  expires_at: string
  expired: boolean
  committed_at: string | null
  result: { created: number; updated: number; unchanged: number; publication: LibraryPublication } | null
}

export interface AdminLibraryCommitResult {
  preview: string
  publication: LibraryPublication
  created: number
  updated: number
  unchanged: number
}
