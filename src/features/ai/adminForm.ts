/** Number from the API as an input value ('' for null; decimals without trailing zeros). */
export function numberInput(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  const number = Number(value)
  return Number.isFinite(number) ? String(number) : ''
}

/** Input value back to the API: empty = null, otherwise a number (NaN stays for validation). */
export function inputNumber(value: string): number | null {
  const text = value.trim()
  return text === '' ? null : Number(text)
}

/** Input value for an optional text field: trimmed, empty = null. */
export function inputText(value: string): string | null {
  const text = value.trim()
  return text === '' ? null : text
}
