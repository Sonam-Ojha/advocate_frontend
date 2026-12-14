import { ArrowDownCircle, ArrowUpCircle, Clock, FilePlus2, HandCoins, IndianRupee, PiggyBank, Receipt, Scale, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, FilterBar, PageHeader, Select, StatCard } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { CategoryDonut, FinanceNav, FinanceState, MonthlyChart } from '@/features/finance/components'
import { categoryLabel, formatMoney } from '@/features/finance/format'
import { useFinanceDashboard } from '@/features/finance/queries'
import type { FinanceDashboard, ReportPeriod } from '@/features/finance/types'
import { formatDate } from '@/features/practice/format'
import { paths } from '@/routes/paths'

const PERIODS: Exclude<ReportPeriod, 'custom'>[] = ['month', 'quarter', 'year', 'last_12_months']

/**
 * Advocate: the financial dashboard (Phase 13). Income, expenses, net earnings and what clients owe,
 * month-by-month bars, a case-wise summary and the latest transactions — all computed by the server
 * from recorded payments and entries.
 */
export function FinancePage() {
  const { t } = useTranslation()
  const { can } = useCurrentPractice()
  const [period, setPeriod] = useState<Exclude<ReportPeriod, 'custom'>>('month')
  const query = useFinanceDashboard({ period })
  const manage = can('finances.manage') && (query.data?.can_manage ?? true)

  return (
    <div className="flex flex-col gap-6" data-testid="finance-page">
      <PageHeader
        title={t('finance.title')}
        description={t('finance.description')}
        actions={
          manage && query.data ? (
            <>
              <ButtonLink to={paths.advocate.newEntry('expense')} variant="secondary" icon={ArrowUpCircle}>
                {t('finance.entries.addExpense')}
              </ButtonLink>
              <ButtonLink to={paths.advocate.newFee()} icon={FilePlus2}>
                {t('finance.fees.add')}
              </ButtonLink>
            </>
          ) : undefined
        }
      />
      <FinanceNav />
      {!query.data ? (
        <FinanceState query={query} skeleton="dashboard" />
      ) : (
        <Dashboard data={query.data} period={period} onPeriod={setPeriod} />
      )}
    </div>
  )
}

function Dashboard({
  data,
  period,
  onPeriod,
}: {
  data: FinanceDashboard
  period: Exclude<ReportPeriod, 'custom'>
  onPeriod: (period: Exclude<ReportPeriod, 'custom'>) => void
}) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { summary, outstanding } = data
  const money = (minor: number) => formatMoney(minor, summary.currency, language)
  const range = `${formatDate(summary.from, language)} – ${formatDate(summary.to, language)}`

  return (
    <>
      <FilterBar>
        <Select label={t('finance.period.label')} value={period} onChange={(event) => onPeriod(event.target.value as typeof period)} className="lg:min-w-64">
          {PERIODS.map((value) => (
            <option key={value} value={value}>
              {t(`finance.period.${value}`)}
            </option>
          ))}
        </Select>
        <p className="text-sm text-muted sm:self-end sm:pb-3" data-testid="finance-range">
          {range}
        </p>
      </FilterBar>

      <section aria-label={t('finance.dashboard.figures')} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('finance.dashboard.totalIncome')}
          value={<span data-testid="stat-income">{money(summary.income_minor)}</span>}
          icon={ArrowDownCircle}
          tone="success"
          footer={t('finance.dashboard.incomeSplit', { fees: money(summary.fee_income_minor), other: money(summary.other_income_minor) })}
        />
        <StatCard
          label={t('finance.dashboard.totalExpenses')}
          value={<span data-testid="stat-expenses">{money(summary.expense_minor)}</span>}
          icon={ArrowUpCircle}
          tone="danger"
        />
        <StatCard
          label={t('finance.dashboard.net')}
          value={<span data-testid="stat-net">{money(summary.net_minor)}</span>}
          icon={Scale}
          tone={summary.net_minor < 0 ? 'danger' : 'primary'}
          footer={t('finance.dashboard.netHint')}
        />
        <StatCard
          label={t('finance.dashboard.pending')}
          value={<span data-testid="stat-pending">{money(outstanding.outstanding_minor)}</span>}
          icon={Clock}
          tone="warning"
          footer={
            <>
              {outstanding.overdue_minor > 0 ? (
                <Badge tone="danger">{t('finance.dashboard.overdue', { amount: money(outstanding.overdue_minor) })}</Badge>
              ) : null}
              <span>{t('finance.dashboard.unpaidInvoices', { count: outstanding.unpaid_count })}</span>
            </>
          }
        />
      </section>

      {outstanding.advance_minor > 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-strong">
          <PiggyBank size={16} aria-hidden className="shrink-0" />
          {t('finance.dashboard.advanceHeld', { amount: money(outstanding.advance_minor) })}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card role="region" aria-labelledby="finance-monthly" className="min-w-0 xl:col-span-2">
          <CardHeader id="finance-monthly" title={t('finance.dashboard.monthlyTitle')} description={t('finance.dashboard.monthlyDescription')} />
          <CardBody>
            <MonthlyChart months={data.monthly} currency={summary.currency} />
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="finance-expense-categories" className="min-w-0">
          <CardHeader id="finance-expense-categories" title={t('finance.charts.expenseCategoriesTitle')} description={range} />
          <CardBody>
            <CategoryDonut
              title={t('finance.charts.expenseCategoriesTitle')}
              hideTitle
              rows={summary.expense_by_category.map((row) => ({ label: categoryLabel(row, t), amount_minor: row.amount_minor }))}
              currency={summary.currency}
              centerLabel={t('finance.dashboard.totalExpenses')}
              testId="expense-categories-chart"
            />
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="finance-cases" className="overflow-hidden">
          <CardHeader
            id="finance-cases"
            title={t('finance.dashboard.casesTitle')}
            description={t('finance.dashboard.casesDescription')}
            action={
              <Link to={paths.advocate.financeReports()} className="text-sm font-medium text-primary hover:underline">
                {t('finance.dashboard.fullReport')}
              </Link>
            }
          />
          {data.cases.length === 0 ? (
            <EmptyState icon={TrendingUp} tone="neutral" title={t('finance.dashboard.casesEmpty')} />
          ) : (
            <ul className="mt-4 divide-y divide-border border-t border-border" data-testid="finance-cases-list">
              {data.cases.map((row) => (
                <li key={row.case.uuid} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 sm:px-6">
                  <Link to={paths.advocate.case(row.case.uuid)} className="min-w-0 basis-full truncate font-medium text-foreground hover:underline sm:flex-1 sm:basis-0">
                    {row.case.title}
                  </Link>
                  <span className="text-xs text-muted">
                    {t('finance.dashboard.caseReceived', { amount: money(row.received_minor + row.other_income_minor) })}
                  </span>
                  <span className="text-xs text-muted">{t('finance.dashboard.caseSpent', { amount: money(row.expense_minor) })}</span>
                  {row.pending_minor > 0 ? <Badge tone="warning">{t('finance.dashboard.casePending', { amount: money(row.pending_minor) })}</Badge> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card role="region" aria-labelledby="finance-recent" className="overflow-hidden">
          <CardHeader id="finance-recent" title={t('finance.dashboard.recentTitle')} />
          {data.recent.length === 0 ? (
            <EmptyState icon={IndianRupee} tone="neutral" title={t('finance.dashboard.recentEmpty')} description={t('finance.dashboard.recentEmptyHint')} />
          ) : (
            <ul className="mt-4 divide-y divide-border border-t border-border" data-testid="finance-recent-list">
              {data.recent.map((row) => (
                <li key={`${row.kind}-${row.uuid}`}>
                  <Link
                    to={row.kind === 'payment' ? paths.advocate.payment(row.uuid) : paths.advocate.editEntry(row.uuid)}
                    className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none sm:px-6"
                  >
                    {row.kind === 'payment' ? (
                      <Receipt size={18} className="shrink-0 text-success-strong" aria-hidden />
                    ) : row.direction === 'income' ? (
                      <HandCoins size={18} className="shrink-0 text-success-strong" aria-hidden />
                    ) : (
                      <ArrowUpCircle size={18} className="shrink-0 text-danger-strong" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">{row.label}</span>
                      <span className="block truncate text-xs text-muted">
                        {[
                          row.category === 'client_fee' || row.category === 'advance' ? t(`finance.categories.${row.category}`) : categoryLabel(row, t),
                          row.party,
                          row.case,
                          formatDate(row.date, language),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className={row.direction === 'income' ? 'text-sm font-semibold text-success-strong tabular-nums' : 'text-sm font-semibold text-danger-strong tabular-nums'}>
                      {row.direction === 'income' ? '+' : '−'} {money(row.amount_minor)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
