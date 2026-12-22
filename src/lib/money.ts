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
