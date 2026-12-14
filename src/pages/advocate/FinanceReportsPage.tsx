import { FileSpreadsheet, FileText, History, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, FilterBar, Input, PageHeader, Pagination, Select, TabPanel, Tabs } from '@/components/ui'
import { formatMonth } from '@/features/billing/format'
import { formatDateTime } from '@/features/dashboard/format'
import { AmountRows, CategoryDonut, Figure, FinanceNav, FinanceState, MonthlyChart } from '@/features/finance/components'
import { categoryLabel, formatMoney, periodParams } from '@/features/finance/format'
import { useExportReport, useFinanceAudit, useFinanceReport, useFinanceSettings, useOutstanding } from '@/features/finance/queries'
import { REPORT_PERIODS, type CategoryAmount, type FinanceReport, type PeriodParams, type ReportPeriod } from '@/features/finance/types'
import { formatDate, todayIso } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

type Tab = 'summary' | 'outstanding' | 'audit'
const TABS: Tab[] = ['summary', 'outstanding', 'audit']

/** Advocate: income and expense reports (monthly, yearly, custom), client-wise outstanding and the audit log. */
export function FinanceReportsPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'summary'
  const setTab = (value: Tab) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === 'summary') next.delete('tab')
        else next.set('tab', value)
        return next
      },
      { replace: true },
    )
  const label = t('finance.reports.tabsLabel')

  return (
    <div className="flex flex-col gap-6" data-testid="finance-reports">
      <PageHeader title={t('finance.reports.title')} description={t('finance.reports.description')} />
      <FinanceNav />
      <Tabs
        label={label}
        value={tab}
        onChange={setTab}
        items={[
          { value: 'summary', label: t('finance.reports.tabs.summary') },
          { value: 'outstanding', label: t('finance.reports.tabs.outstanding') },
          { value: 'audit', label: t('finance.reports.tabs.audit') },
        ]}
      />
      <TabPanel label={label} value={tab} className="flex flex-col gap-6">
        {tab === 'summary' ? <SummaryTab /> : null}
        {tab === 'outstanding' ? <OutstandingTab /> : null}
        {tab === 'audit' ? <AuditTab /> : null}
      </TabPanel>
    </div>
  )
}

function SummaryTab() {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<ReportPeriod>('year')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const chosen = periodParams(period, from, to)
  // Until both dates of a custom range are in, keep showing the last valid report.
  const [applied, setApplied] = useState<PeriodParams>({ period: 'year' })
  const choose = (nextPeriod: ReportPeriod, nextFrom: string, nextTo: string) => {
    setPeriod(nextPeriod)
    setFrom(nextFrom)
    setTo(nextTo)
    const next = periodParams(nextPeriod, nextFrom, nextTo)
    if (next) setApplied(next)
  }
  const query = useFinanceReport(applied)
  const exportReport = useExportReport()
  const failure = requestError(exportReport.error, t)

  return (
    <>
      <FilterBar>
        <Select label={t('finance.period.label')} value={period} onChange={(event) => choose(event.target.value as ReportPeriod, from, to)} className="lg:min-w-56">
          {REPORT_PERIODS.map((value) => (
            <option key={value} value={value}>
              {t(`finance.period.${value}`)}
            </option>
          ))}
        </Select>
        {period === 'custom' ? (
          <>
            <Input type="date" label={t('finance.filters.from')} max={to || todayIso()} value={from} onChange={(event) => choose(period, event.target.value, to)} />
            <Input type="date" label={t('finance.filters.to')} min={from || undefined} value={to} onChange={(event) => choose(period, from, event.target.value)} />
          </>
        ) : null}
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <Button
            variant="secondary"
            icon={FileText}
            disabled={!query.data}
            loading={exportReport.isPending && exportReport.variables?.format === 'pdf'}
            onClick={() => exportReport.mutate({ period: applied, format: 'pdf' })}
          >
            {t('finance.reports.exportPdf')}
          </Button>
          <Button
            variant="secondary"
            icon={FileSpreadsheet}
            disabled={!query.data}
            loading={exportReport.isPending && exportReport.variables?.format === 'xlsx'}
            onClick={() => exportReport.mutate({ period: applied, format: 'xlsx' })}
          >
            {t('finance.reports.exportExcel')}
          </Button>
        </div>
      </FilterBar>
      {period === 'custom' && !chosen ? <p className="text-sm text-muted-strong">{t('finance.reports.customHint')}</p> : null}
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {!query.data ? <FinanceState query={query} skeleton="cards" /> : <Report report={query.data} />}
    </>
  )
}

function Report({ report }: { report: FinanceReport }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { summary } = report
  const money = (minor: number) => formatMoney(minor, summary.currency, language)
  const categoryRows = (rows: CategoryAmount[]) =>
    rows.map((row) => ({ label: categoryLabel(row, t), value: money(row.amount_minor) }))

  return (
    <>
      <Card>
        <CardHeader
          title={t('finance.reports.summaryTitle')}
          description={`${formatDate(summary.from, language)} – ${formatDate(summary.to, language)}`}
        />
        <CardBody className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 lg:grid-cols-4" data-testid="report-summary">
          <Figure label={t('finance.dashboard.totalIncome')} value={money(summary.income_minor)} tone="success" testId="report-income" />
          <Figure label={t('finance.dashboard.totalExpenses')} value={money(summary.expense_minor)} tone="danger" testId="report-expenses" />
          <Figure label={t('finance.dashboard.net')} value={money(summary.net_minor)} tone={summary.net_minor < 0 ? 'danger' : undefined} testId="report-net" />
          <Figure label={t('finance.dashboard.pending')} value={money(report.outstanding.outstanding_minor)} />
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('finance.reports.incomeTitle')} description={t('finance.reports.incomeHint', { count: summary.payments_count })} />
          <CardBody className="flex flex-col gap-6">
            <CategoryDonut
              title={t('finance.charts.incomeCategoriesTitle')}
              rows={[
                { label: t('finance.categories.client_fee'), amount_minor: summary.fee_income_minor - summary.advance_received_minor },
                { label: t('finance.categories.advance'), amount_minor: summary.advance_received_minor },
                ...summary.income_by_category.map((row) => ({ label: categoryLabel(row, t), amount_minor: row.amount_minor })),
              ]}
              currency={summary.currency}
              centerLabel={t('finance.dashboard.totalIncome')}
              testId="income-categories-chart"
            />
            <AmountRows
              rows={[
                { label: t('finance.categories.client_fee'), value: money(summary.fee_income_minor - summary.advance_received_minor) },
                { label: t('finance.categories.advance'), value: money(summary.advance_received_minor) },
                ...categoryRows(summary.income_by_category),
                { label: t('finance.dashboard.totalIncome'), value: money(summary.income_minor), strong: true },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('finance.reports.expenseTitle')} />
          <CardBody className="flex flex-col gap-6">
            {summary.expense_by_category.length === 0 ? (
              <p className="text-sm text-muted">{t('finance.reports.noExpenses')}</p>
            ) : (
              <>
                <CategoryDonut
                  title={t('finance.charts.expenseCategoriesTitle')}
                  rows={summary.expense_by_category.map((row) => ({ label: categoryLabel(row, t), amount_minor: row.amount_minor }))}
                  currency={summary.currency}
                  centerLabel={t('finance.dashboard.totalExpenses')}
                  testId="expense-categories-chart"
                />
                <AmountRows
                  rows={[...categoryRows(summary.expense_by_category), { label: t('finance.dashboard.totalExpenses'), value: money(summary.expense_minor), strong: true }]}
                />
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title={t('finance.reports.monthlyTitle')} />
        <CardBody>
          <MonthlyChart months={report.monthly} currency={summary.currency} />
        </CardBody>
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full min-w-[28rem] text-sm" data-testid="report-monthly">
            <thead className="bg-surface-muted text-left text-xs font-semibold tracking-wide text-muted-strong uppercase">
              <tr>
                <th scope="col" className="px-5 py-3 sm:px-6">{t('finance.reports.month')}</th>
                <th scope="col" className="px-3 py-3 text-right">{t('finance.dashboard.income')}</th>
                <th scope="col" className="px-3 py-3 text-right">{t('finance.dashboard.expenses')}</th>
                <th scope="col" className="px-5 py-3 text-right sm:px-6">{t('finance.dashboard.net')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.monthly.map((month) => (
                <tr key={month.month}>
                  <th scope="row" className="px-5 py-2.5 text-left font-medium text-foreground sm:px-6">{formatMonth(month.month, language)}</th>
                  <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(month.income_minor)}</td>
                  <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(month.expense_minor)}</td>
                  <td className={`px-5 py-2.5 text-right font-medium tabular-nums sm:px-6 ${month.net_minor < 0 ? 'text-danger-strong' : 'text-foreground'}`}>
                    {money(month.net_minor)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title={t('finance.dashboard.casesTitle')} description={t('finance.reports.casesHint')} />
        {report.cases.length === 0 ? (
          <EmptyState icon={FileText} tone="neutral" title={t('finance.dashboard.casesEmpty')} />
        ) : (
          <div className="mt-4 overflow-x-auto border-t border-border">
            <table className="w-full min-w-[40rem] text-sm" data-testid="report-cases">
              <thead className="bg-surface-muted text-left text-xs font-semibold tracking-wide text-muted-strong uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3 sm:px-6">{t('finance.pickers.case')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.reports.billed')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.reports.received')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.dashboard.expenses')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.dashboard.net')}</th>
                  <th scope="col" className="px-5 py-3 text-right sm:px-6">{t('finance.reports.pending')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.cases.map((row) => (
                  <tr key={row.case.uuid}>
                    <th scope="row" className="max-w-56 px-5 py-2.5 text-left font-medium sm:px-6">
                      <Link to={paths.advocate.case(row.case.uuid)} className="block truncate text-primary hover:underline">
                        {row.case.title}
                      </Link>
                    </th>
                    <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(row.billed_minor)}</td>
                    <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(row.received_minor + row.other_income_minor)}</td>
                    <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(row.expense_minor)}</td>
                    <td className={`px-3 py-2.5 text-right font-medium tabular-nums ${row.net_minor < 0 ? 'text-danger-strong' : 'text-foreground'}`}>{money(row.net_minor)}</td>
                    <td className="px-5 py-2.5 text-right text-foreground tabular-nums sm:px-6">{money(row.pending_minor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs text-muted-strong">{t('finance.reports.basis')}</p>
    </>
  )
}

function OutstandingTab() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const [owing, setOwing] = useState(true)
  const query = useOutstanding(owing)
  const settings = useFinanceSettings()
  const data = query.data
  if (!data) return <FinanceState query={query} skeleton="table" />
  const currency = settings.data?.currency ?? 'INR'
  const money = (minor: number) => formatMoney(minor, currency, language)

  return (
    <>
      <Card>
        <CardBody className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 lg:grid-cols-4" data-testid="outstanding-totals">
          <Figure label={t('finance.dashboard.pending')} value={money(data.totals.outstanding_minor)} />
          <Figure label={t('finance.status.overdue')} value={money(data.totals.overdue_minor)} tone={data.totals.overdue_minor > 0 ? 'danger' : undefined} />
          <Figure label={t('finance.reports.unpaidInvoices')} value={data.totals.unpaid_count} />
          <Figure label={t('finance.reports.advancesHeld')} value={money(data.totals.advance_minor)} />
        </CardBody>
      </Card>
      <Checkbox label={t('finance.reports.onlyOwing')} checked={owing} onChange={(event) => setOwing(event.target.checked)} />
      <Card className="overflow-hidden">
        {data.clients.length === 0 ? (
          <EmptyState icon={Users} tone="neutral" title={t('finance.reports.noOutstanding')} description={t('finance.reports.noOutstandingHint')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm" data-testid="outstanding-clients">
              <thead className="bg-surface-muted text-left text-xs font-semibold tracking-wide text-muted-strong uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3 sm:px-6">{t('finance.pickers.client')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.reports.billed')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.fee.paid')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.fee.balance')}</th>
                  <th scope="col" className="px-3 py-3 text-right">{t('finance.status.overdue')}</th>
                  <th scope="col" className="px-5 py-3 sm:px-6">{t('finance.reports.oldestDue')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.clients.map((row) => (
                  <tr key={row.client.uuid}>
                    <th scope="row" className="max-w-56 px-5 py-2.5 text-left font-medium sm:px-6">
                      <Link to={paths.advocate.feesOf({ client: row.client.uuid })} className="block truncate text-primary hover:underline">
                        {row.client.name}
                      </Link>
                      {row.advance_minor > 0 ? <Badge tone="accent">{t('finance.reports.advance', { amount: money(row.advance_minor) })}</Badge> : null}
                    </th>
                    <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(row.billed_minor)}</td>
                    <td className="px-3 py-2.5 text-right text-foreground tabular-nums">{money(row.paid_minor)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-foreground tabular-nums">{money(row.balance_minor)}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${row.overdue_minor > 0 ? 'font-semibold text-danger-strong' : 'text-foreground'}`}>
                      {money(row.overdue_minor)}
                    </td>
                    <td className="px-5 py-2.5 text-foreground sm:px-6">{row.oldest_due_date ? formatDate(row.oldest_due_date, language) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs text-muted-strong">{t('finance.reports.asOf', { date: formatDate(data.today, language) })}</p>
    </>
  )
}

function AuditTab() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const query = useFinanceAudit(page)
  const data = query.data
  if (!data) return <FinanceState query={query} />

  return (
    <>
      <p className="text-sm text-muted-strong">{t('finance.audit.description')}</p>
      <Card className="overflow-hidden">
        {data.items.length === 0 ? (
          <EmptyState icon={History} tone="neutral" title={t('finance.audit.empty')} />
        ) : (
          <ul className="divide-y divide-border" data-testid="finance-audit">
            {data.items.map((entry) => {
              const detail = [entry.properties.number, entry.properties.receipt, entry.properties.title, entry.properties.reason, entry.properties.format]
                .filter((value): value is string => typeof value === 'string' && value !== '')
                .join(' · ')
              return (
                <li key={entry.uuid} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3">
                  <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <span className="block text-sm font-medium text-foreground">{t(`finance.audit.types.${entry.type}`, { defaultValue: entry.type })}</span>
                    {detail ? <span className="block truncate text-xs text-muted">{detail}</span> : null}
                  </span>
                  <span className="text-xs text-muted">{entry.actor ?? t('finance.audit.system')}</span>
                  <span className="text-xs text-muted">{formatDateTime(entry.at, i18n.resolvedLanguage)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
    </>
  )
}
