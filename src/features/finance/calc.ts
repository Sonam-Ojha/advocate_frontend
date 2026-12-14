/**
 * Fee arithmetic in integer minor units (paise), the same rules as the server's FeeMath
 * (half-up rounding). The server's figures are the ones that count: this is only the live
 * preview in the fee form, so the two must agree.
 */

export interface DraftItem {
  /** Quantity as typed ("1", "2.5"); at most two decimals count. */
  quantity: string
  /** Rate in rupees as typed ("5000", "1250.50"). */
  rate: string
}

export interface FeeTotals {
  lines: number[]
  subtotal_minor: number
  discount_minor: number
  tax_minor: number
  total_minor: number
}

const MONEY = /^\d{1,9}(\.\d{1,2})?$/

/** "1250.5" → 125050. Null when the text is not a plain amount with at most two decimals. */
export function parseMoney(text: string): number | null {
  const value = text.trim().replace(/,/g, '')
  if (!MONEY.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

/** 125050 → "1250.50" for an amount field ("1250" when there are no paise). */
export function moneyInput(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return ''
  const whole = Math.trunc(minor / 100)
  const fraction = Math.abs(minor % 100)
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, '0')}`
}

/** Quantity in hundredths ("2.5" → 250); null when it is not a positive number with at most two decimals. */
export function parseQuantity(text: string): number | null {
  const value = text.trim() === '' ? '1' : text.trim()
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return hundredths > 0 ? hundredths : null
}

/** Half-up division of non-negative integers. */
function divideRound(numerator: number, denominator: number): number {
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator)
}

/** One line: quantity × rate. */
export function lineAmount(quantityHundredths: number, rateMinor: number): number {
  return divideRound(quantityHundredths * rateMinor, 100)
}

/** Tax rate in basis points ("18" → 1800, "2.5" → 250); 0 for an empty or invalid value. */
export function taxBasisPoints(percent: string): number {
  const value = percent.trim()
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return 0
  const [whole, fraction = ''] = value.split('.')
  return Math.min(10_000, Number(whole) * 100 + Number(fraction.padEnd(2, '0')))
}

/** Totals of a fee being typed; lines that are not valid yet count as zero. */
export function feeTotals(items: DraftItem[], discount: string, taxPercent: string): FeeTotals {
  const lines = items.map((item) => {
    const quantity = parseQuantity(item.quantity)
    const rate = parseMoney(item.rate)
    return quantity === null || rate === null ? 0 : lineAmount(quantity, rate)
  })
  const subtotal = lines.reduce((sum, line) => sum + line, 0)
  const discountMinor = Math.min(parseMoney(discount) ?? 0, subtotal)
  const taxMinor = divideRound((subtotal - discountMinor) * taxBasisPoints(taxPercent), 10_000)
  return { lines, subtotal_minor: subtotal, discount_minor: discountMinor, tax_minor: taxMinor, total_minor: subtotal - discountMinor + taxMinor }
}
