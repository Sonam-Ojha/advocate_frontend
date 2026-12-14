import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import { formatMoney } from '@/features/billing/format'
import { ApiError } from '@/lib/api/client'
import type { CategoryAmount, Fee, FeePaymentStatus, FinanceCategory, FinanceEntry, MyFee, PeriodParams, RecentTransaction, ReportPeriod } from './types'

export { formatMoney }

export const PAYMENT_STATUS_TONES: Record<FeePaymentStatus, Tone> = {
  unpaid: 'neutral',
  partially_paid: 'primary',
  paid: 'success',
  overdue: 'danger',
}

/** The one status a fee shows: draft / cancelled, otherwise how far it is paid. */
export function feeStatusKey(fee: Pick<Fee, 'status' | 'payment_status'> | Pick<MyFee, 'payment_status'>): string {
  if ('status' in fee && fee.status !== 'issued') return fee.status
  return fee.payment_status ?? 'unpaid'
}

export function feeStatusTone(fee: Pick<Fee, 'status' | 'payment_status'> | Pick<MyFee, 'payment_status'>): Tone {
  if ('status' in fee && fee.status === 'draft') return 'warning'
  if ('status' in fee && fee.status === 'cancelled') return 'neutral'
  return PAYMENT_STATUS_TONES[fee.payment_status ?? 'unpaid']
}

/** A built-in category in the UI language, or the practice's own category name as typed. */
export function categoryLabel(
  item: Pick<FinanceEntry, 'category' | 'custom_category'> | Pick<CategoryAmount, 'category' | 'custom_category'> | Pick<RecentTransaction, 'category' | 'custom_category'>,
  t: TFunction,
): string {
  const custom = item.custom_category
  if (custom) return typeof custom === 'string' ? custom : custom.name
  return t(`finance.categories.${item.category as FinanceCategory}`, { defaultValue: item.category })
}

/** The query (`?period=…`) for a period choice; a custom range is usable only with both dates. */
export function periodParams(period: ReportPeriod, from: string, to: string): PeriodParams | null {
  if (period !== 'custom') return { period }
  return from && to && from <= to ? { period, from, to } : null
}

/** Whether a failed finance request means "no permission in this practice" (403 `permission_denied`). */
export function isNoFinanceAccess(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === 'permission_denied'
}

/** Whether the module is switched off on this installation (404 `feature_disabled`). */
export function isFeatureDisabled(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'feature_disabled'
}

/** File size in KB / MB for a bill or a referral document. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** A random UUID for one payment attempt (the server uses it to refuse a double submission). */
export function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Older browsers on plain http: RFC 4122 version 4 from getRandomValues.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
