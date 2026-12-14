import { monthLabel, shortDate } from '@/features/admin/business/format'
import type { RevenueBucket, RevenueInterval } from './types'

/**
 * Change against the previous period, as the server computes it (`PaymentFacts::growth`): (current − previous) ÷ previous × 100,
 * one decimal; null when the previous figure is 0 (nothing to compare with). Used only for figures the server returns for both
 * periods but sends no growth for (gross, discounts, refunds, tax, ARPPU).
 */
export function growthPercent(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous <= 0) return null
  return Math.round(((current - previous) * 1000) / previous) / 10
}

/** Chart label of a revenue bucket: the day or week start, the month, "Q1 2026" or the year. */
export function bucketLabel(bucket: RevenueBucket, interval: RevenueInterval, language: string | undefined): string {
  switch (interval) {
    case 'month':
      return monthLabel(bucket.period, language)
    case 'quarter': {
      const [year, quarter] = bucket.period.split('-')
      return `${quarter} ${year}`
    }
    case 'year':
      return bucket.period
    default:
      return shortDate(bucket.start, language)
  }
}
