/**
 * Legal AI assistant API contract (Phase 09, docs/AI_INTEGRATION.md; Phase 10
 * kinds, actions, sources, citations and the library: docs/LEGAL_AI.md).
 * Keep in sync with backend App\Http\Controllers\Api\V1\Ai\* and the app copy
 * (app/src/features/ai/types.ts).
 */

export type AiLanguage = 'en' | 'hi'

export const AI_LANGUAGES: AiLanguage[] = ['en', 'hi']

/** Why the assistant cannot be used right now (null = available). */
export type AiUnavailableReason = 'disabled' | 'not_configured' | 'consent_required'

export type AiProviderKey = 'claude' | 'openai' | 'ollama' | 'mock'

/** Error codes of failed assistant messages and connection tests (translated by the clients). */
export const AI_ERROR_CODES = [
  'not_configured',
  'authentication_failed',
  'model_not_found',
  'rate_limited',
  'timeout',
  'connection_failed',
  'provider_unavailable',
  'bad_request',
  'refused',
  'empty_response',
  'provider_error',
  // Requests refused before anything was stored (Phase 10).
  'ai_local_unavailable',
  'ai_document_no_text',
  'ai_action_invalid',
  // Phase 16: another turn of the same person holds the usage check (429).
  'ai_busy',
] as const

export type AiErrorCode = (typeof AI_ERROR_CODES)[number]

/** Limit that stopped a request (429 ai_limit_reached, `meta.limit`). */
export type AiLimitKey = 'daily_requests' | 'daily_tokens' | 'monthly_requests' | 'monthly_tokens'

export interface AiUsagePeriod {
  requests: number
  /** null = no limit, 0 = no requests allowed. */
  request_limit: number | null
  tokens: number
  token_limit: number | null
  resets_at: string
  // Phase 16 (optional so an older payload still renders): what is left (null = no limit) and extra allowance in force.
  remaining_requests?: number | null
  remaining_tokens?: number | null
  extra_requests?: number
  extra_tokens?: number
}

export interface AiStatus {
  available: boolean
  reason: AiUnavailableReason | null
  uses_external_provider: boolean
  external_consent_at: string | null
  providers: { provider: string; label: string; external: boolean }[]
  languages: AiLanguage[]
  max_message_length: number
  case_data_shared: boolean
  usage: { daily: AiUsagePeriod; monthly: AiUsagePeriod }
  // Phase 10 (optional so a Phase 09 payload still renders).
  /** A local provider (Ollama) is usable. */
  local_available?: boolean
  /** Case and document conversations can be used (feature on + local provider). */
  case_ai_available?: boolean
  document_search?: AiDocumentSearch
  library?: { acts: number; judgments: number }
  actions?: Partial<Record<AiConversationKind, AiAction[]>>
  streaming?: boolean
}

/** What a conversation is about (Phase 10). Case and document data stay on local providers. */
export type AiConversationKind = 'general' | 'case' | 'document'

export const AI_CONVERSATION_KINDS: AiConversationKind[] = ['general', 'case', 'document']

/** Prepared assistant tasks; each belongs to one kind. */
export type AiAction = 'explain_law' | 'case_summary' | 'court_questions' | 'case_preparation' | 'document_summary' | 'document_analysis'

/** The server's list when GET /ai/status does not send one. */
export const DEFAULT_AI_ACTIONS: Record<AiConversationKind, AiAction[]> = {
  general: ['explain_law'],
  case: ['case_summary', 'court_questions', 'case_preparation'],
  document: ['document_summary', 'document_analysis'],
}

/** `explain_law` only. */
export interface AiActionParams {
  act: string
  section: string
}

/** How the case / document assistant finds passages (embeddings, keyword fallback, none). */
export type AiDocumentSearch = 'semantic' | 'keyword' | 'unavailable'

export interface AiConversationContext {
  case: { uuid: string; title: string; case_number: string | null } | null
  document: { uuid: string; title: string; case_uuid: string | null } | null
}

/** What the model was given for an answer. */
export interface AiSource {
  type: 'case' | 'document' | 'library'
  uuid: string
  title: string
  /** e.g. "Passage 3", "Section 103". */
  label: string
  excerpt: string
  /** Official source of a library entry. */
  url?: string | null
}

/** Where a verified citation was found. */
export interface AiCitationSource {
  type: 'library' | 'document'
  uuid: string
  title: string
  section?: string | null
  heading?: string | null
  citation?: string | null
  url?: string | null
  /** Set when the cited section is no longer in force (`omitted`, `repealed`). */
  section_status?: string | null
}

/**
 * What the library knows about the act a citation names, whether or not the citation was
 * verified: its official page, whether its text is in the library, and if it was repealed.
 */
export interface AiLawNote {
  uuid: string
  title: string
  url?: string | null
  text_status: AiLibraryTextStatus
  status?: AiLawStatus | null
  commenced_on?: string | null
  repealed_on?: string | null
  repealed_by?: string | null
}

/** A legal reference found in an answer, checked against the library and the case's documents. */
export interface AiCitation {
  text: string
  kind: 'statute' | 'judgment'
  status: 'verified' | 'not_verified'
  act?: string | null
  section?: string | null
  /** Only when verified. */
  source?: AiCitationSource | null
  law?: AiLawNote | null
}

export interface AiConversation {
  uuid: string
  title: string
  language: AiLanguage
  /** Phase 10; missing = general. */
  kind?: AiConversationKind
  context?: AiConversationContext
  message_count: number
  last_message_at: string | null
  created_at: string | null
}

export interface AiMessage {
  uuid: string
  role: 'user' | 'assistant'
  /** null for a failed assistant message. */
  content: string | null
  status: 'completed' | 'failed'
  error_code: string | null
  provider: string | null
  provider_label: string | null
  model: string | null
  used_fallback: boolean
  input_tokens: number | null
  output_tokens: number | null
  // Phase 10 (optional so a Phase 09 payload still renders).
  /** A prepared task; a user message with an action may have no content. */
  action?: AiAction | null
  params?: Partial<AiActionParams> | null
  sources?: AiSource[]
  citations?: AiCitation[]
  verification?: { verified: number; not_verified: number }
  /** Only part of a long document was read. */
  partial?: boolean
  created_at: string | null
}

/** GET /ai/conversations/{uuid}; also the answer of a chat turn (the two new messages). */
export interface AiConversationDetail {
  conversation: AiConversation
  messages: AiMessage[]
}

/** One question or prepared task in a conversation. */
export interface AiTurnInput {
  content?: string
  action?: AiAction
  params?: AiActionParams
}

/** POST /ai/conversations: the first turn plus what the conversation is about. */
export interface AiStartInput extends AiTurnInput {
  language: AiLanguage
  kind?: AiConversationKind
  case?: string
  document?: string
}

/** Legal reference library (Phase 10): acts and judgments imported from official sources. */
export type AiLibraryKind = 'act' | 'judgment'
/** `link_only`: the library holds the official link and facts of an act, not its text. */
export type AiLibraryTextStatus = 'imported' | 'link_only'
export type AiLawStatus = 'in_force' | 'repealed'
export type AiLibraryOrigin = 'manual' | 'catalogue' | 'sc_open_data' | 'hc_open_data'

export interface AiLibrarySummary {
  uuid: string
  kind: AiLibraryKind
  title: string
  short_name: string | null
  citations: string[]
  court: string | null
  decided_on: string | null
  year: number | null
  source_url: string | null
  sections_count: number
  updated_at?: string | null
  // Knowledge base extension (optional so an earlier payload still renders).
  text_status?: AiLibraryTextStatus
  origin?: AiLibraryOrigin
  status?: AiLawStatus | null
  act_number?: string | null
  enacted_on?: string | null
  commenced_on?: string | null
  repealed_on?: string | null
  repealed_by?: string | null
  status_note?: string | null
  case_number?: string | null
  bench?: string | null
  license?: string | null
  attribution?: string | null
  version?: number
  fetched_at?: string | null
  verified_at?: string | null
  /** Split into passages with embeddings for retrieval. */
  indexed?: boolean
}

export interface AiLibrarySection {
  number: string
  heading: string | null
  text: string
  /** `in_force` | `omitted` | `repealed`. */
  status?: string
  effective_from?: string | null
  note?: string | null
}

export interface AiLibraryAmendment {
  title: string
  act_number: string | null
  year: number | null
  enacted_on: string | null
  effective_on: string | null
  sections: string[]
  note: string | null
  source_url: string | null
}

export interface AiLibraryEntry extends AiLibrarySummary {
  aliases: string[]
  summary: string | null
  sections: AiLibrarySection[]
  /** Judgment text; advocates get the beginning (`body_truncated`), the rest is at the source. */
  body?: string | null
  body_truncated?: boolean
  amendments?: AiLibraryAmendment[]
}
