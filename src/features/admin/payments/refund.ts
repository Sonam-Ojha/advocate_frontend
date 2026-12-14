import { parseMoney } from '@/features/finance/calc'

/**
 * The refund form (Phase 17 §15): a full refund sends no amount (the server refunds everything still refundable), a
 * partial one an amount in minor units no larger than `refundable_minor`. A reason (3–500 characters) and the explicit
 * confirmation are required; the server checks all of it again.
 */
export interface RefundForm {
  kind: 'full' | 'partial'
  /** Rupees as typed ("1250.50"). */
  amount: string
  reason: string
  confirmed: boolean
}

export type RefundError = 'amount' | 'amountTooHigh' | 'reason' | 'confirm'

export const emptyRefundForm = (): RefundForm => ({ kind: 'full', amount: '', reason: '', confirmed: false })

/** The amount the refund would return, in minor units; null when a partial amount is not a valid amount. */
export function refundAmount(form: RefundForm, refundableMinor: number): number | null {
  if (form.kind === 'full') return refundableMinor
  const minor = parseMoney(form.amount)
  return minor === null || minor < 1 ? null : minor
}

export function validateRefund(form: RefundForm, refundableMinor: number): Partial<Record<'amount' | 'reason' | 'confirm', RefundError>> {
  const errors: Partial<Record<'amount' | 'reason' | 'confirm', RefundError>> = {}
  const amount = refundAmount(form, refundableMinor)
  if (amount === null || amount < 1) errors.amount = 'amount'
  else if (amount > refundableMinor) errors.amount = 'amountTooHigh'
  const reason = form.reason.trim().length
  if (reason < 3 || reason > 500) errors.reason = 'reason'
  if (!form.confirmed) errors.confirm = 'confirm'
  return errors
}

/** `POST /admin/payments/{uuid}/refunds` body. */
export function refundPayload(form: RefundForm, refundableMinor: number): { amount_minor?: number; reason: string; confirm: true } {
  const body: { amount_minor?: number; reason: string; confirm: true } = { reason: form.reason.trim(), confirm: true }
  if (form.kind === 'partial') {
    const amount = refundAmount(form, refundableMinor)
    if (amount !== null) body.amount_minor = amount
  }
  return body
}
