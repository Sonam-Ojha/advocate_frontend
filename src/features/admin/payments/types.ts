import type { Paginated } from '@/features/practice/types'

/**
 * Phase 17 group B contracts of the Super Admin payments, refunds, invoices, providers and billing settings pages
 * (docs/PAYMENT_ARCHITECTURE.md, docs/BILLING_AND_INVOICES.md; web only). Money is integer minor units (paise); dates are
 * ISO 8601 strings. Contacts arrive masked; gateway keys, order ids and webhook payloads never arrive.
 */
export const PAYMENT_STATUSES = ['created', 'pending', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const REFUND_STATES = ['none', 'partial', 'full'] as const
export type RefundState = (typeof REFUND_STATES)[number]

export const RECONCILIATION_STATUSES = ['unchecked', 'matched', 'mismatch'] as const
export type ReconciliationStatus = (typeof RECONCILIATION_STATUSES)[number]

export const REFUND_STATUSES = ['requested', 'pending', 'succeeded', 'failed'] as const
export type RefundStatus = (typeof REFUND_STATUSES)[number]

export const DISPUTE_STATUSES = ['open', 'under_review', 'won', 'lost', 'closed'] as const
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number]

/** Gateway keys the server knows (`PaymentGateways::DRIVERS`), for the provider filter. */
export const GATEWAYS = ['mock', 'razorpay', 'cashfree'] as const

export const REMINDER_CHANNELS = ['in_app', 'push', 'email', 'sms', 'whatsapp'] as const
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number]

/** Masked account details (PaymentPayloads::person). */
export interface PaymentPerson {
  uuid: string
  name: string
  email: string | null
  phone: string | null
}

export interface AdminPayment {
  uuid: string
  status: PaymentStatus
  purpose: string | null
  gateway: string | null
  platform: string | null
  sandbox: boolean
  /** The provider's payment id (what an admin searches for at the provider). */
  transaction_reference: string | null
  customer: PaymentPerson | null
  plan: { code: string | null; name: string | null; billing_cycle: string | null; version: number | null }
  base_minor: number
  discount_minor: number
  coupon: { code: string; discount_minor: number } | null
  credit_minor: number
  tax_minor: number
  amount_minor: number
  refunded_minor: number
  currency: string
  refund_status: RefundState
  reconciliation: { status: ReconciliationStatus; code: string | null; checked_at: string | null }
  failure_code: string | null
  created_at: string | null
  paid_at: string | null
  failed_at: string | null
  cancelled_at: string | null
  invoice: { uuid: string; number: string } | null
}

export interface PaymentTotals {
  count: number
  paid_minor: number
  refunded_minor: number
}

export type PaymentList = Paginated<AdminPayment> & { totals: PaymentTotals }

export interface PaymentFilters {
  status?: string
  gateway?: string
  plan?: string
  from?: string
  to?: string
  search?: string
  reconciliation?: string
  refund?: string
  page?: number
}

export interface PaymentRefund {
  uuid: string
  type: 'full' | 'partial'
  status: RefundStatus
  amount_minor: number
  currency: string
  gateway: string | null
  provider_reference: string | null
  reason: string | null
  failure_code: string | null
  credit_note_number: string | null
  requested_by: { uuid: string; name: string } | null
  requested_at: string | null
  sent_at: string | null
  succeeded_at: string | null
  failed_at: string | null
  payment?: { uuid: string; amount_minor: number; status: PaymentStatus; customer: PaymentPerson | null }
}

export interface PaymentDispute {
  uuid: string
  status: DisputeStatus
  source: 'webhook' | 'admin' | string
  gateway: string | null
  provider_reference: string | null
  amount_minor: number | null
  currency: string
  reason_code: string | null
  notes: string | null
  opened_at: string | null
  resolved_at: string | null
  payment?: { uuid: string; amount_minor: number; status: PaymentStatus; customer: PaymentPerson | null }
}

export interface PaymentEvent {
  type: string
  outcome: string
  received_at: string | null
}

export interface PaymentDetail {
  payment: AdminPayment
  /** Paid minus requested, pending and succeeded refunds. */
  refundable_minor: number
  refunds: PaymentRefund[]
  disputes: PaymentDispute[]
  coupon_redemption: { status: string; discount_minor: number } | null
  events: PaymentEvent[]
}

export interface ProviderStatus {
  key: string
  configured: boolean
  available: boolean
  sandbox: boolean
  selected: boolean
}

export interface ProvidersPayload {
  providers: ProviderStatus[]
  platforms: { web: string; android: string; ios: string }
  store_billing: { android: string; ios: string }
  webhook_replay_window_minutes: number
}

export interface ReconciliationPayload {
  counts: Record<ReconciliationStatus, number>
  mismatches: Paginated<AdminPayment>
  last_checked_at: string | null
}

export interface InvoiceSeller {
  name: string
  address: string | null
  state: string | null
  gstin: string | null
}

export interface CreditNote {
  uuid: string
  number: string | null
  type: 'full' | 'partial'
  amount_minor: number
  currency: string
  status: RefundStatus
  succeeded_at: string | null
}

export interface AdminInvoice {
  uuid: string
  number: string
  title: 'tax_invoice' | 'invoice_receipt'
  is_tax_invoice: boolean
  billed_name: string | null
  plan_name: string | null
  billing_cycle: string | null
  base_minor: number
  discount_minor: number
  coupon_code: string | null
  tax_minor: number
  tax_label: string
  tax_percent: number | null
  amount_minor: number
  currency: string
  payment_status: PaymentStatus | null
  transaction_reference: string | null
  period_start: string
  period_end: string
  issued_at: string
  seller: InvoiceSeller
  credit_notes: CreditNote[]
  customer: PaymentPerson | null
}

export type AdminInvoiceRow = AdminInvoice & { payment: { uuid: string; gateway: string | null } | null }
export type AdminInvoiceDetail = AdminInvoice & { payment: AdminPayment | null }

export interface InvoiceFilters {
  status?: string
  from?: string
  to?: string
  search?: string
  tax_invoice?: string
  page?: number
}

export interface InvoiceSettings {
  seller: InvoiceSeller
  tax_label: string
  tax_percent: number | string
  invoice_prefix: string
  tax_invoice_ready: boolean
  currency: string
  updated_at: string | null
}

export interface InvoiceSettingsInput {
  seller_name: string | null
  seller_address: string | null
  seller_state: string | null
  seller_gstin: string | null
  tax_label: string | null
  tax_percent: number | null
  invoice_prefix: string | null
  tax_invoice_ready: boolean
}

export interface ReminderSettings {
  reminder_days: number[]
  after_expiry_days: number[]
  /** Always starts with `in_app` (always on, never stored). */
  reminder_channels: string[]
  enforcement_enabled: boolean
  updated_at: string | null
}

export interface ReminderSettingsInput {
  reminder_days: number[]
  after_expiry_days: number[]
  reminder_channels: string[]
}
