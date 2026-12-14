import { Lock, PowerOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { Badge, Card, DonutChart, EmptyState, GroupedBarChart, type ChartTone, type QueryStateSkeleton } from '@/components/ui'
import { formatMonth } from '@/features/billing/format'
import { QueryState } from '@/features/practice/components'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { feeStatusKey, feeStatusTone, formatMoney, isFeatureDisabled, isNoFinanceAccess } from './format'
import type { Fee, MonthFigures, MyFee } from './types'

/** Section links shown on every finance page (a nav, not tabs: each is its own page). */
export function FinanceNav() {
  const { t } = useTranslation()
  const items = [
    { to: paths.advocate.finance, key: 'dashboard', end: true },
    { to: paths.advocate.fees, key: 'fees' },
    { to: paths.advocate.payments, key: 'payments' },
    { to: paths.advocate.entries(), key: 'entries' },
    { to: paths.advocate.financeReports(), key: 'reports' },
    { to: paths.advocate.financeSettings, key: 'settings' },
  ]
  return (
    <nav
      aria-label={t('finance.nav.label')}
      className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.key}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              '-mb-px flex h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors',
              'focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
              isActive ? 'border-primary text-primary' : 'border-transparent text-muted-strong hover:text-foreground',
            )
          }
        >
          {t(`finance.nav.${item.key}`)}
        </NavLink>
      ))}
    </nav>
  )
}

/**
 * Loading / error state of a finance query. A member without the finance permission and an
 * installation with the module switched off get an honest explanation instead of a retry button.
 */
export function FinanceState({
  query,
  skeleton,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }
  skeleton?: QueryStateSkeleton
}) {
  const { t } = useTranslation()
  if (query.isError && isNoFinanceAccess(query.error)) {
    return (
      <Card data-testid="finance-no-access">
        <EmptyState icon={Lock} tone="neutral" title={t('finance.noAccess.title')} description={t('finance.noAccess.description')} />
      </Card>
    )
  }
  if (query.isError && isFeatureDisabled(query.error)) {
    return (
      <Card>
        <EmptyState icon={PowerOff} tone="neutral" title={t('finance.disabled.title')} description={t('finance.disabled.description')} />
      </Card>
    )
  }
  return <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} skeleton={skeleton} />
}

export function FeeStatusBadge({ fee }: { fee: Pick<Fee, 'status' | 'payment_status'> | Pick<MyFee, 'payment_status'> }) {
  const { t } = useTranslation()
  return (
    <Badge tone={feeStatusTone(fee)} data-testid="fee-status">
      {t(`finance.status.${feeStatusKey(fee)}`)}
    </Badge>
  )
}

/** Label / amount rows (invoice totals, report summaries). The last row can be emphasised. */
export function AmountRows({ rows, className }: { rows: { label: ReactNode; value: ReactNode; strong?: boolean; tone?: 'danger' | 'success' }[]; className?: string }) {
  return (
    <dl className={cn('flex flex-col gap-2 text-sm', className)}>
      {rows.map((row, index) => (
        <div
          key={index}
          className={cn('flex justify-between gap-4', row.strong && 'border-t border-border pt-2 text-base font-semibold text-foreground')}
        >
          <dt className={row.strong ? undefined : 'text-muted'}>{row.label}</dt>
          <dd className={cn('text-right tabular-nums', row.tone === 'danger' ? 'text-danger-strong' : row.tone === 'success' ? 'text-success-strong' : 'text-foreground')}>
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Income and expenses month by month as paired bars (shared dependency-free chart). The legend and a
 * visually hidden data table carry the figures for screen readers.
 */
export function MonthlyChart({ months, currency, title }: { months: MonthFigures[]; currency: string; title?: string }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  // Phase 15: the shared grouped bar chart (themed by tokens, legend and a data table for screen readers).
  return (
    <div data-testid="monthly-chart">
      <GroupedBarChart
        title={title ?? t('finance.dashboard.monthlyTitle')}
        hideTitle
        labels={months.map((month) => formatMonth(month.month, language))}
        series={[
          { name: t('finance.dashboard.income'), values: months.map((month) => month.income_minor), tone: 'success' },
          { name: t('finance.dashboard.expenses'), values: months.map((month) => month.expense_minor), tone: 'danger' },
        ]}
        format={(minor) => formatMoney(Math.round(minor), currency, language)}
      />
    </div>
  )
}

const CATEGORY_TONES: ChartTone[] = ['primary', 'secondary', 'warning', 'accent', 'success', 'danger', 'muted']

/**
 * Amounts by category as a donut (Phase 15): parts of the period's income or expenses, computed by the
 * server. Built-in categories in the UI language, the practice's own categories as typed. The chart has
 * its own data table for screen readers; nothing is shown when there are no amounts.
 */
export function CategoryDonut({
  title,
  description,
  rows,
  currency,
  centerLabel,
  testId,
  hideTitle,
}: {
  title: string
  description?: string
  /** True when the surrounding card already shows the same heading (the caption stays for screen readers). */
  hideTitle?: boolean
  rows: { label: string; amount_minor: number }[]
  currency: string
  centerLabel?: string
  testId?: string
}) {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const data = rows
    .filter((row) => row.amount_minor > 0)
    .map((row, index) => ({ label: row.label, value: row.amount_minor, tone: CATEGORY_TONES[index % CATEGORY_TONES.length] }))
  return (
    <div data-testid={testId}>
      <DonutChart title={title} hideTitle={hideTitle} description={description} data={data} centerLabel={centerLabel} format={(minor) => formatMoney(Math.round(minor), currency, language)} />
    </div>
  )
}

/** A figure with its caption, used in summary strips where a full StatCard is too heavy. */
export function Figure({ label, value, tone, testId }: { label: ReactNode; value: ReactNode; tone?: 'danger' | 'success'; testId?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className={cn('mt-0.5 text-lg font-semibold break-words tabular-nums', tone === 'danger' ? 'text-danger-strong' : tone === 'success' ? 'text-success-strong' : 'text-foreground')}
        data-testid={testId}
      >
        {value}
      </p>
    </div>
  )
}
