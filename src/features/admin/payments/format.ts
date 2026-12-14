import { useTranslation } from 'react-i18next'
import type { Tone } from '@/components/ui'
import { formatMoney } from '@/features/billing/format'
import { formatDateTime } from '@/features/dashboard/format'
import type { DisputeStatus, PaymentStatus, ReconciliationStatus, RefundState, RefundStatus } from './types'

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, Tone> = {
  created: 'neutral',
  pending: 'warning',
  paid: 'success',
  failed: 'danger',
  cancelled: 'neutral',
  refunded: 'accent',
  partially_refunded: 'accent',
}

export const REFUND_STATE_TONE: Record<RefundState, Tone> = { none: 'neutral', partial: 'accent', full: 'accent' }
export const RECONCILIATION_TONE: Record<ReconciliationStatus, Tone> = { unchecked: 'neutral', matched: 'success', mismatch: 'danger' }
export const REFUND_STATUS_TONE: Record<RefundStatus, Tone> = { requested: 'warning', pending: 'warning', succeeded: 'success', failed: 'danger' }
export const DISPUTE_STATUS_TONE: Record<DisputeStatus, Tone> = { open: 'danger', under_review: 'warning', won: 'success', lost: 'danger', closed: 'neutral' }

/** Translated labels under `adminPayments.<section>` (an unknown value, e.g. a new failure code, shows as it is). */
export function usePaymentLabel() {
  const { t, i18n } = useTranslation()
  return (section: string, value: string | null | undefined): string => {
    if (!value) return '—'
    const key = `adminPayments.${section}.${value}`
    return i18n.exists(key) ? t(key) : value
  }
}

/** A `YYYY-MM-DD` date of an ISO time in a timezone (the browser's when none is given); '' for none. */
export function dateIn(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

/** Money of a row in the payment's currency. */
export function useMoney() {
  const { i18n } = useTranslation()
  return (minor: number | null | undefined, currency = 'INR') => (minor === null || minor === undefined ? '—' : formatMoney(minor, currency, i18n.resolvedLanguage))
}

/** "1 Dec 2026, 10:30" or '' — used by the timelines. */
export function useWhen() {
  const { i18n } = useTranslation()
  return (iso: string | null | undefined) => formatDateTime(iso ?? null, i18n.resolvedLanguage)
}
