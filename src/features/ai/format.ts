import type { TFunction } from 'i18next'
import { getLocale } from '@/config/locales'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime, intlLocale } from '@/features/dashboard/format'
import { ApiError } from '@/lib/api/client'
import { AiTurnFailed, AiTurnStopped } from './stream'
import type { AiAction, AiActionParams, AiLanguage, AiLimitKey, AiMessage } from './types'

/** New conversations answer in the language of each question (Hindi question → Hindi answer). */
export const DEFAULT_AI_LANGUAGE: AiLanguage = 'auto'

/** The UI language as an answer language (Hindi → `hi`, everything else → `en`). */
export function uiAiLanguage(language: string | undefined): AiLanguage {
  return (language ?? 'en').startsWith('hi') ? 'hi' : 'en'
}

/** The `lang` attribute of text in an answer language (none for `auto`: it varies by answer). */
export function aiLang(language: AiLanguage): string | undefined {
  return language === 'auto' ? undefined : language
}

/** The name of an answer language ("Auto", "English", "हिन्दी"). */
export function aiLanguageName(language: AiLanguage, t: TFunction): string {
  return language === 'auto' ? t('ai.languageAuto') : getLocale(language).nativeName
}

/** Translated text for a failed assistant message or connection test (`error_code`). */
export function aiErrorMessage(code: string | null | undefined, t: TFunction): string {
  if (!code) return t('ai.errors.unknown')
  return t(`ai.errors.${code}`, { defaultValue: t('ai.errors.unknown') })
}

export function limitLabel(limit: string | null | undefined, t: TFunction): string {
  return limit ? t(`ai.limits.${limit as AiLimitKey}`, { defaultValue: limit }) : ''
}

/** Requests refused before anything was stored (codes from docs/AI_INTEGRATION.md). */
const REQUEST_ERRORS = ['ai_disabled', 'ai_unavailable', 'ai_consent_required', 'too_many_requests'] as const

/** Phase 10 refusals (docs/LEGAL_AI.md) and Phase 16 `ai_busy` (429), translated as `ai.errors.<code>`. */
const ASSISTANT_REQUEST_ERRORS = ['ai_local_unavailable', 'ai_document_no_text', 'ai_action_invalid', 'ai_busy'] as const

/**
 * Message for a chat request the server refused. Validation errors stay next
 * to the composer (null here); the limit names which limit and when it resets.
 */
export function aiRequestError(error: unknown, t: TFunction, language: string | undefined): string | null {
  if (!error) return null
  // Stopping is the user's choice: the panel shows its own notice.
  if (error instanceof AiTurnStopped) return null
  if (error instanceof AiTurnFailed) return aiErrorMessage(error.errorCode, t)
  if (error instanceof ApiError) {
    if ((ASSISTANT_REQUEST_ERRORS as readonly string[]).includes(error.code)) return t(`ai.errors.${error.code}`)
    if (error.code === 'ai_limit_reached') {
      const meta = error.meta ?? {}
      const resetsAt = typeof meta.resets_at === 'string' ? meta.resets_at : null
      return t('ai.requestErrors.ai_limit_reached', {
        limit: limitLabel(typeof meta.limit === 'string' ? meta.limit : null, t),
        time: resetsAt ? formatDateTime(resetsAt, language) : t('ai.requestErrors.soon'),
      })
    }
    if ((REQUEST_ERRORS as readonly string[]).includes(error.code)) return t(`ai.requestErrors.${error.code}`)
  }
  return formError(error, t('ai.requestErrors.generic'), t('auth.networkError'))
}

export function formatNumber(value: number | null | undefined, language: string | undefined): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat(intlLocale(language)).format(value)
}

/** Estimated cost in US dollars ("—" when unknown). */
export function formatUsd(value: number | null | undefined, language: string | undefined): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat(intlLocale(language), {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: value !== 0 && Math.abs(value) < 1 ? 4 : 2,
  }).format(value)
}

/** Share of a limit used, 0–100 (0 without a limit). */
export function usagePercent(used: number, limit: number | null): number {
  if (limit === null) return 0
  if (limit <= 0) return 100
  return Math.min(100, Math.round((used / limit) * 100))
}

/** "3 / 50" or "3 · no limit". */
export function usageLine(used: number, limit: number | null, language: string | undefined, t: TFunction): string {
  return limit === null
    ? t('ai.usage.noLimitValue', { used: formatNumber(used, language) })
    : t('ai.usage.ofLimit', { used: formatNumber(used, language), limit: formatNumber(limit, language) })
}

/** Label of a prepared task, e.g. "Summarise this case" or "Explain Section 103 of BNS". */
export function actionLabel(action: AiAction, t: TFunction, params?: Partial<AiActionParams> | null): string {
  if (action === 'explain_law' && params?.act && params.section) {
    return t('ai.actions.explain_law_of', { act: params.act, section: params.section })
  }
  return t(`ai.actions.${action}`)
}

/** What a user message shows: its text, or the task it asked for. */
export function userMessageText(message: Pick<AiMessage, 'content' | 'action' | 'params'>, t: TFunction): string {
  if (message.content) return message.content
  return message.action ? actionLabel(message.action, t, message.params) : ''
}
