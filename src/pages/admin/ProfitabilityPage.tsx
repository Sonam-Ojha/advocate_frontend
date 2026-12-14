import { Banknote, FlaskConical, Percent, Scale, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Card, CardBody, CardHeader, FilterBar, GroupedBarChart, LineChart, PageHeader, QueryStates, StatCard, Table, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, FigureList, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { formatCount, formatMinor, formatPercent, lastMonths, monthLabel } from '@/features/admin/business/format'
import { useDateRange } from '@/features/admin/business/hooks'
import { downloadAnalyticsCsv, useProfitability } from '@/features/admin/business/queries'
import type { ProfitabilityReport, ProfitMonth } from '@/features/admin/business/types'

/**
 * Super Admin: estimated profitability (Phase 17, D17, §22; docs/BUSINESS_ANALYTICS.md §7) — net revenue from real gateway
 * payments minus refunds, recorded operating expenses, estimated operating profit and margin, revenue vs expenses and the AI
 * cost trend (shown beside, not subtracted). Not audited financial statements; test-gateway payments are shown apart.
 */
export function ProfitabilityPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastMonths(12))
  const query = useProfitability(dates.applied)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-profitability">
      <PageHeader
        title={t('adminBusiness.profit.title')}
        description={t('adminBusiness.profit.description')}
        actions={can('analytics.export') ? <ExportButton testId="export-profitability" onExport={() => downloadAnalyticsCsv('profitability', dates.applied)} /> : null}
      />

      <Alert tone="warning" title={t('adminBusiness.profit.notAudited')}>
        <span data-testid="profit-disclaimer">{query.data?.disclaimer ?? t('adminBusiness.profit.disclaimer')}</span>
      </Alert>

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs range={dates.range} invalid={dates.invalid} onChange={dates.change} />
      </FilterBar>

      {query.data ? (
        <ProfitContent data={query.data} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}

function ProfitContent({ data }: { data: ProfitabilityReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const money = (minor: number) => formatMinor(minor, data.currency, lang)
  const totals = data.totals
  const months = data.by_month
  const labels = months.map((m) => monthLabel(m.month, lang))
  const nothing = totals.gross_revenue_minor === 0 && totals.expenses_minor === 0 && totals.ai_estimated_minor === 0
  const columns: TableColumn<ProfitMonth>[] = [
    { key: 'month', header: t('adminBusiness.profit.month'), className: 'whitespace-nowrap', cell: (row) => <span className="font-medium text-foreground">{monthLabel(row.month, lang)}</span> },
    { key: 'net', header: t('adminBusiness.profit.netRevenue'), align: 'right', cell: (row) => money(row.net_revenue_minor) },
    { key: 'refunds', header: t('adminBusiness.profit.refunds'), align: 'right', hideBelow: 'md', cell: (row) => money(row.refunds_minor) },
    { key: 'expenses', header: t('adminBusiness.profit.expenses'), align: 'right', cell: (row) => money(row.expenses_minor) },
    {
      key: 'profit',
      header: t('adminBusiness.profit.operatingProfit'),
      align: 'right',
      cell: (row) => <span className={row.operating_profit_minor < 0 ? 'font-semibold text-danger-strong' : 'font-semibold text-foreground'}>{money(row.operating_profit_minor)}</span>,
    },
    { key: 'ai', header: t('adminBusiness.profit.aiEstimated'), align: 'right', hideBelow: 'lg', cell: (row) => money(row.ai_estimated_minor) },
  ]

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="estimated" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="profit-totals">
        <StatCard
          icon={Banknote}
          tone="success"
          label={t('adminBusiness.profit.netRevenue')}
          value={money(totals.net_revenue_minor)}
          footer={t('adminBusiness.profit.netLine', { gross: money(totals.gross_revenue_minor), refunds: money(totals.refunds_minor), payments: formatCount(totals.payments, lang) })}
        />
        <StatCard
          icon={Wallet}
          tone="danger"
          label={t('adminBusiness.profit.expenses')}
          value={money(totals.expenses_minor)}
          footer={<FigureBadge label="recorded" />}
        />
        <StatCard
          icon={Scale}
          tone={totals.operating_profit_minor < 0 ? 'danger' : 'primary'}
          label={t('adminBusiness.profit.operatingProfit')}
          value={money(totals.operating_profit_minor)}
          footer={<FigureBadge label="estimated" />}
        />
        <StatCard icon={Percent} tone="accent" label={t('adminBusiness.profit.margin')} value={formatPercent(totals.margin_percent, lang)} footer={<FigureBadge label="estimated" />} />
      </div>

      {totals.refunds_status === 'not_available' ? (
        <p className="text-xs text-muted-strong" data-testid="refunds-unavailable">
          {t('adminBusiness.profit.refundsUnavailable')}
        </p>
      ) : null}

      {nothing ? (
        <NotAvailable testId="profit-empty">{t('adminBusiness.profit.noData')}</NotAvailable>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card>
            <CardBody className="pt-5 sm:pt-6">
              <GroupedBarChart
                title={t('adminBusiness.profit.revenueVsExpenses')}
                format={money}
                labels={labels}
                series={[
                  { name: t('adminBusiness.profit.netRevenue'), values: months.map((m) => Math.max(0, m.net_revenue_minor)), tone: 'success' },
                  { name: t('adminBusiness.profit.expenses'), values: months.map((m) => m.expenses_minor), tone: 'danger' },
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="pt-5 sm:pt-6">
              <LineChart
                title={t('adminBusiness.profit.aiTrend')}
                description={t('adminBusiness.profit.aiTrendHint')}
                format={money}
                labels={labels}
                series={[
                  { name: t('adminBusiness.profit.aiEstimated'), values: months.map((m) => m.ai_estimated_minor), tone: 'warning' },
                  { name: t('adminBusiness.profit.aiInfrastructure'), values: months.map((m) => m.ai_infrastructure_minor), tone: 'secondary' },
                ]}
              />
            </CardBody>
          </Card>
        </div>
      )}

      <section aria-labelledby="profit-month-heading" className="flex min-w-0 flex-col gap-3" data-testid="profit-months">
        <h2 id="profit-month-heading" className="text-lg font-semibold text-foreground">
          {t('adminBusiness.profit.byMonth')}
        </h2>
        <Table<ProfitMonth> caption={t('adminBusiness.profit.byMonth')} columns={columns} rows={months} rowKey={(row) => row.month} />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card data-testid="profit-test-data">
          <CardHeader title={t('adminBusiness.profit.testData')} description={t('adminBusiness.profit.testDataHint', { gateways: data.test_data.gateways.join(', ') })} action={<FigureBadge label="test" />} />
          <CardBody>
            <FigureList
              items={[
                [t('adminBusiness.profit.testPayments'), formatCount(data.test_data.payments, lang)],
                [t('adminBusiness.profit.testGross'), money(data.test_data.gross_minor)],
                [t('adminBusiness.profit.testRefunds'), money(data.test_data.refunds_minor)],
              ]}
            />
          </CardBody>
        </Card>
        <Card data-testid="profit-categories">
          <CardHeader title={t('adminBusiness.profit.expensesByCategory')} action={<FigureBadge label="recorded" />} />
          <CardBody>
            {data.expenses_by_category.every((c) => c.total_minor === 0) ? (
              <p className="text-sm text-muted">{t('adminBusiness.expenses.noneInRange')}</p>
            ) : (
              <FigureList items={data.expenses_by_category.filter((c) => c.total_minor > 0).map((c) => [c.label, money(c.total_minor)])} />
            )}
          </CardBody>
        </Card>
      </div>

      {data.other_currencies.payments > 0 || data.other_currencies.expenses.length > 0 ? (
        <p className="text-xs text-muted-strong" data-testid="profit-other-currencies">
          {t('adminBusiness.profit.otherCurrencies', {
            payments: formatCount(data.other_currencies.payments, lang),
            expenses: data.other_currencies.expenses.length > 0 ? data.other_currencies.expenses.map((c) => formatMinor(c.total_minor, c.currency, lang)).join(', ') : '—',
            currency: data.currency,
          })}
        </p>
      ) : null}
      <p className="flex items-center gap-2 text-xs text-muted-strong">
        <FlaskConical size={14} aria-hidden />
        {t('adminBusiness.profit.testNote')}
      </p>
    </>
  )
}
