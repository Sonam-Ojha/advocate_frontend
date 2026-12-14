/** `2027-03` → "March 2027" in the reader's language (built from the parts: no time-zone shift). */
export function formatMonth(value: string | null, language: string | undefined): string {
  if (!value) return ''
  const [year, month] = value.split('-').map(Number)
  if (!year || !month) return value
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, 1))
}
