import { ArrowDownRight, ArrowRight, ArrowUpRight, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatPercent } from '@/features/admin/business/format'

/**
 * Change against the previous period: an arrow and the percentage, with the direction in words for screen readers.
 * `higherIsBetter: false` (refunds, discounts, failures) colours a rise as a warning sign. Null = nothing to compare with.
 */
export function Comparison({ percent, higherIsBetter = true, testId }: { percent: number | null; higherIsBetter?: boolean; testId?: string }) {
  const { t, i18n } = useTranslation()
  if (percent === null) {
    return (
      <span className="text-xs text-muted" data-testid={testId}>
        {t('adminRevenue.comparison.none')}
      </span>
    )
  }
  const direction = percent > 0 ? 'up' : percent < 0 ? 'down' : 'flat'
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : ArrowRight
  const good = direction === 'flat' ? null : (direction === 'up') === higherIsBetter
  const tone = good === null ? 'text-muted-strong' : good ? 'text-success-strong' : 'text-danger-strong'
  const value = formatPercent(Math.abs(percent), i18n.resolvedLanguage)
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${tone}`} data-testid={testId} data-direction={direction}>
      <Icon size={14} aria-hidden />
      <span aria-hidden>
        {direction === 'up' ? '+' : direction === 'down' ? '−' : ''}
        {value}
      </span>
      <span className="sr-only">{t(`adminRevenue.comparison.${direction}`, { value })}</span>
      <span aria-hidden className="font-normal text-muted">
        {t('adminRevenue.comparison.vsPrevious')}
      </span>
    </span>
  )
}

/** A short explanatory note (basis, exclusions). */
export function Note({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-strong" data-testid={testId}>
      <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
