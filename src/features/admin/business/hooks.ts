import { useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface DateRange {
  from: string
  to: string
}

/**
 * The reporting range of a business page: the typed values and the last valid range, which is the one the reports use
 * (a half-typed or reversed range never reaches the server).
 */
export function useDateRange(initial: () => DateRange) {
  const [range, setRange] = useState(initial)
  const [applied, setApplied] = useState(range)
  const invalid = range.from !== '' && range.to !== '' && range.from > range.to
  const change = (field: keyof DateRange, value: string) => {
    const next = { ...range, [field]: value }
    setRange(next)
    if (next.from && next.to && next.from <= next.to) setApplied(next)
  }
  return { range, applied, invalid, change }
}

/** Provider name in the UI language (unknown keys shown as they are). */
export function useProviderLabel() {
  const { t } = useTranslation()
  return (key: string) => t(`adminBusiness.providers.${key}`, { defaultValue: key })
}

