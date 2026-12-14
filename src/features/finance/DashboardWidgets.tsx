import { useTranslation } from 'react-i18next'
import { formatMoney } from './format'
import type { FeesWidgetData } from './types'

function Pair({ label, value, tone }: { label: string; value: string; tone?: 'danger' }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={tone === 'danger' ? 'text-lg font-bold break-words text-danger-strong tabular-nums' : 'text-lg font-bold break-words text-foreground tabular-nums'}>{value}</dd>
    </div>
  )
}

/** Advocate dashboard "Client fees": what clients owe and this month's money in and out. */
export function FeesWidget({ data }: { data: FeesWidgetData }) {
  const { t, i18n } = useTranslation()
  if (!data.can_view) return <p className="text-sm text-muted" data-testid="fees-widget-no-access">{t('finance.widget.noAccess')}</p>
  const money = (minor: number | undefined) => formatMoney(minor ?? 0, data.currency ?? 'INR', i18n.resolvedLanguage)
  return (
    <div className="flex flex-col gap-3" data-testid="fees-widget">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3">
        <Pair label={t('finance.widget.outstanding')} value={money(data.outstanding_minor)} />
        <Pair label={t('finance.status.overdue')} value={money(data.overdue_minor)} tone={(data.overdue_minor ?? 0) > 0 ? 'danger' : undefined} />
        <Pair label={t('finance.widget.receivedThisMonth')} value={money(data.received_this_month_minor)} />
        <Pair label={t('finance.widget.spentThisMonth')} value={money(data.expense_this_month_minor)} />
      </dl>
      <p className="text-xs text-muted">{t('finance.widget.invoices', { count: data.unpaid_count ?? 0, overdue: data.overdue_count ?? 0 })}</p>
    </div>
  )
}
