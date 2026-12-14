import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import type { CheckStatus, HealthCheck, SystemSettingField } from './types'

export { formatBytes } from '@/features/documents/format'

/** Badge tone of a health status (`not_configured` is fine, shown neutral). */
export const STATUS_TONE: Record<CheckStatus, Tone> = { ok: 'success', warning: 'warning', critical: 'danger', not_configured: 'neutral' }

/** The first 12 characters of a SHA-256, enough to compare by eye with `sha256sum`. */
export function shortChecksum(checksum: string | null): string {
  return checksum ? checksum.slice(0, 12) : '—'
}

/** Plain-English meaning of a check's code (the server's code when there is no text for it). */
export function checkExplanation(t: TFunction, check: HealthCheck): string {
  return t(`adminSystem.health.codes.${check.code}`, { value: check.value ?? '—', defaultValue: check.code })
}

/** A readable name of a check (its key when unknown). */
export function checkName(t: TFunction, name: string): string {
  return t(`adminSystem.health.checks.${name}`, { defaultValue: name })
}

/**
 * Checks a value typed for an int setting against the server's bounds. Returns the problem or null; the server checks again (422).
 */
export function settingProblem(t: TFunction, field: SystemSettingField, raw: string): string | null {
  if (field.type !== 'int') return null
  const min = field.min ?? Number.MIN_SAFE_INTEGER
  const max = field.max ?? Number.MAX_SAFE_INTEGER
  const text = raw.trim()
  const number = Number(text)
  if (text === '' || !/^-?\d+$/.test(text) || !Number.isSafeInteger(number) || number < min || number > max) {
    return t('adminSystem.settings.outOfBounds', { min: field.min, max: field.max })
  }
  return null
}

/** Human label of a rate-limit field: the limiter's name, plus "per network" for the address bucket. */
export function rateLimitName(t: TFunction, key: string, field: SystemSettingField): string {
  const limiter = field.limiter ?? key
  const name = t(`adminSystem.rateLimits.limiters.${limiter}`, { defaultValue: limiter })
  return key.includes('_ip_') ? `${name} (${t('adminSystem.rateLimits.perNetwork')})` : name
}

/** "5 a minute" / "20 an hour". */
export function rateValue(t: TFunction, value: unknown, unit: SystemSettingField['unit']): string {
  return t(unit === 'hour' ? 'adminSystem.rateLimits.perHour' : 'adminSystem.rateLimits.perMinute', { value: String(value ?? '—') })
}
