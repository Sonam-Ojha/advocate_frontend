import type { InvoiceSettings, InvoiceSettingsInput } from './types'

/**
 * Billing and tax settings form (Phase 17 D12). Nothing about GST is hardcoded: the owner types the seller details, tax
 * label and percent; `tax_invoice_ready` must stay off until the tax configuration and requirements are verified. The
 * server checks every field again (GSTIN shape, prefix, the seller details a tax invoice needs).
 */
export interface InvoiceSettingsForm {
  seller_name: string
  seller_address: string
  seller_state: string
  seller_gstin: string
  tax_label: string
  tax_percent: string
  invoice_prefix: string
  tax_invoice_ready: boolean
}

export type InvoiceSettingsError = 'gstin' | 'taxPercent' | 'prefix' | 'taxDetails'

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/
const PREFIX = /^[A-Za-z0-9-]{1,20}$/
const PERCENT = /^\d{1,3}(\.\d{1,2})?$/

export function invoiceSettingsForm(settings: InvoiceSettings): InvoiceSettingsForm {
  return {
    seller_name: settings.seller.name ?? '',
    seller_address: settings.seller.address ?? '',
    seller_state: settings.seller.state ?? '',
    seller_gstin: settings.seller.gstin ?? '',
    tax_label: settings.tax_label ?? '',
    tax_percent: settings.tax_percent === null || settings.tax_percent === undefined ? '' : String(Number(settings.tax_percent)),
    invoice_prefix: settings.invoice_prefix ?? '',
    tax_invoice_ready: settings.tax_invoice_ready,
  }
}

export function validateInvoiceSettings(form: InvoiceSettingsForm): Partial<Record<keyof InvoiceSettingsForm, InvoiceSettingsError>> {
  const errors: Partial<Record<keyof InvoiceSettingsForm, InvoiceSettingsError>> = {}
  const gstin = form.seller_gstin.trim().toUpperCase()
  if (gstin !== '' && !GSTIN.test(gstin)) errors.seller_gstin = 'gstin'
  const percent = form.tax_percent.trim()
  if (percent !== '' && (!PERCENT.test(percent) || Number(percent) > 100)) errors.tax_percent = 'taxPercent'
  const prefix = form.invoice_prefix.trim()
  if (prefix !== '' && !PREFIX.test(prefix)) errors.invoice_prefix = 'prefix'
  if (form.tax_invoice_ready && (gstin === '' || form.seller_name.trim() === '' || form.seller_state.trim() === '')) errors.tax_invoice_ready = 'taxDetails'
  return errors
}

const text = (value: string) => (value.trim() === '' ? null : value.trim())

export function invoiceSettingsPayload(form: InvoiceSettingsForm): InvoiceSettingsInput {
  return {
    seller_name: text(form.seller_name),
    seller_address: text(form.seller_address),
    seller_state: text(form.seller_state),
    seller_gstin: text(form.seller_gstin.toUpperCase()),
    tax_label: text(form.tax_label),
    tax_percent: form.tax_percent.trim() === '' ? null : Number(form.tax_percent.trim()),
    invoice_prefix: text(form.invoice_prefix),
    tax_invoice_ready: form.tax_invoice_ready,
  }
}

/** Reminder days before the end (0 = the expiry day) offered as chips; any other 0–90 day can be added. */
export const REMINDER_DAY_PRESETS = [30, 15, 7, 3, 1, 0] as const
/** Days after a paid period ended offered as chips; any other 1–90 day can be added. */
export const AFTER_EXPIRY_PRESETS = [1, 3, 7, 15, 30] as const

/** Toggles a day in a list (kept sorted: before-expiry days descending, after-expiry ascending). */
export function toggleDay(days: number[], day: number, order: 'desc' | 'asc'): number[] {
  const next = days.includes(day) ? days.filter((value) => value !== day) : [...days, day]
  return next.sort((a, b) => (order === 'desc' ? b - a : a - b))
}

/** A typed day ("14") inside the range, or null. */
export function parseDay(value: string, min: number, max: number): number | null {
  const trimmed = value.trim()
  if (!/^\d{1,2}$/.test(trimmed)) return null
  const day = Number(trimmed)
  return day >= min && day <= max ? day : null
}
