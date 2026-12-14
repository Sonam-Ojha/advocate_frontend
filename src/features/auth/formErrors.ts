import { ApiError } from '@/lib/api/client'
import i18n from '@/lib/i18n'

/** First server validation message per field (`{ email: '…' }`). */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.errors) return {}
  return Object.fromEntries(Object.entries(error.errors).map(([field, messages]) => [field, messages[0] ?? '']))
}

/**
 * Message for the form-level alert. Validation errors are shown next to the
 * fields, so only other failures (403, 429, network…) produce one here.
 * Server messages are already localized (the client sends Accept-Language).
 */
export function formError(error: unknown, fallback: string, networkMessage: string): string | null {
  if (!error) return null
  if (error instanceof ApiError) {
    if (error.code === 'validation_failed' && error.errors) return null
    if (error.code === 'network_error') return networkMessage
    // Chamber permissions (Phase 08): explained in the UI language.
    if (error.code === 'permission_denied') return i18n.t('chambers.errors.permissionDenied')
    if (error.code === 'practice_unavailable') return i18n.t('chambers.errors.practiceUnavailable')
    return error.message || fallback
  }
  return fallback
}

/** Internal path to return to after sign-in, or null when unsafe/missing. */
export function safeRedirect(value: string | null, allowedPrefix: string): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  return value === allowedPrefix || value.startsWith(`${allowedPrefix}/`) || value.startsWith(`${allowedPrefix}?`) ? value : null
}
