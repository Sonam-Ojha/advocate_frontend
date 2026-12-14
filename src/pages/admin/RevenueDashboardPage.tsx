import { Banknote, BadgePercent, CircleCheck, CircleX, FlaskConical, Receipt, ReceiptText, Undo2, UserRound, Wallet } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { LucideIcon } from 'lucide-react'
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  FilterBar,
  Input,
  LineChart,
  PageHeader,
  Pagination,
  QueryStates,
  Select,
  StatCard,
  Table,
  type TableColumn,
  type Tone,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, FigureList, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { formatCount, formatMinor, formatPercent, lastDays, longDate } from '@/features/admin/business/format'
import { useDateRange } from '@/features/admin/business/hooks'
import { Comparison, Note } from '@/features/admin/revenue/components'
import { bucketLabel, growthPercent } from '@/features/admin/revenue/format'
import { downloadRevenueCsv, useRevenuePayments, useRevenueReport } from '@/features/admin/revenue/queries'
import {
  PAYMENT_STATUSES,
  PAYMENT_TEST_FILTERS,
  REVENUE_INTERVALS,
  type PaymentTestFilter,
  type RevenueFilters,
  type RevenueInterval,
  type RevenuePayment,
  type RevenuePlanRow,
  type RevenueProviderRow,
  type RevenueReport,
} from '@/features/admin/revenue/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/**
 * Super Admin: revenue dashboard (Phase 17 group D2, §17; docs/BUSINESS_ANALYTICS.md "Revenue and subscription metrics").
 * Collected cash from real gateways with the previous-period comparison, the trend by day / week / month / quarter / year, by plan
 * and by provider; test (mock gateway) payments are shown apart and never added in. The payment drill-down needs `payments.view`
 * (masked contacts), the CSV export `analytics.export` (re-auth through `apiBlob`).
 */
export function RevenueDashboardPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [plan, setPlan] = useState('')
  const [interval, setGranularity] = useState<RevenueInterval | ''>('')
  const planQ = useDebouncedValue(plan.trim())
  const filters: RevenueFilters = { ...dates.applied, plan: planQ, interval }
  const query = useRevenueReport(filters)
  const mayExport = can('analytics.export')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-revenue">
      <PageHeader
        title={t('adminRevenue.revenue.title')}
        description={t('adminRevenue.revenue.description')}
        actions={mayExport ? <ExportButton testId="export-revenue" onExport={() => downloadRevenueCsv('series', filters)} /> : null}
      />

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs range={dates.range} invalid={dates.invalid} onChange={dates.change} />
        <Input label={t('adminBusiness.filters.plan')} value={plan} maxLength={60} placeholder={t('adminBusiness.filters.planPlaceholder')} onChange={(e) => setPlan(e.target.value)} />
      </FilterBar>

      {query.data ? (
        <RevenueContent data={query.data} filters={filters} interval={interval || query.data.interval} onInterval={setGranularity} mayExport={mayExport} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}

      {can('payments.view') ? <PaymentDrillDown filters={{ ...dates.applied, plan: planQ }} /> : null}
    </div>
  )
}

interface CardSpec {
  key: string
  icon: LucideIcon
  tone: Tone
  label: string
  value: string
  percent?: number | null
  higherIsBetter?: boolean
  previous?: string
  footer?: ReactNode
}

function RevenueContent({
  data,
  filters,
  interval,
  onInterval,
  mayExport,
}: {
  data: RevenueReport
  filters: RevenueFilters
  interval: RevenueInterval
  onInterval: (value: RevenueInterval) => void
  mayExport: boolean
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const money = (minor: number) => formatMinor(minor, data.currency, lang)
  const n = (value: number) => formatCount(value, lang)
  const now = data.totals
  const before = data.previous
  const attempts = data.attempts
  const refundsReady = data.refunds_status === 'ready'
  const nothing = now.payments === 0 && now.refunds_minor === 0
  const previousLabel = (value: string) => t('adminRevenue.comparison.previousValue', { value })

  const cards: CardSpec[] = [
    { key: 'collected', icon: Banknote, tone: 'success', label: t('adminRevenue.revenue.collected'), value: money(now.collected_minor), percent: data.growth_percent.collected, previous: money(before.collected_minor) },
    { key: 'gross', icon: Receipt, tone: 'primary', label: t('adminRevenue.revenue.gross'), value: money(now.gross_minor), percent: growthPercent(now.gross_minor, before.gross_minor), previous: money(before.gross_minor) },
    { key: 'discounts', icon: BadgePercent, tone: 'accent', label: t('adminRevenue.revenue.discounts'), value: money(now.discounts_minor), percent: growthPercent(now.discounts_minor, before.discounts_minor), higherIsBetter: false, previous: money(before.discounts_minor) },
    refundsReady
      ? { key: 'refunds', icon: Undo2, tone: 'warning', label: t('adminRevenue.revenue.refunds'), value: money(now.refunds_minor), percent: growthPercent(now.refunds_minor, before.refunds_minor), higherIsBetter: false, previous: money(before.refunds_minor) }
      : { key: 'refunds', icon: Undo2, tone: 'warning', label: t('adminRevenue.revenue.refunds'), value: '—', footer: t('adminRevenue.revenue.refundsUnavailable') },
    { key: 'net', icon: Wallet, tone: 'success', label: t('adminRevenue.revenue.net'), value: money(now.net_minor), percent: data.growth_percent.net, previous: money(before.net_minor) },
    { key: 'tax', icon: ReceiptText, tone: 'neutral', label: t('adminRevenue.revenue.tax'), value: money(now.tax_minor), percent: growthPercent(now.tax_minor, before.tax_minor), previous: money(before.tax_minor) },
    {
      key: 'success',
      icon: CircleCheck,
      tone: 'primary',
      label: t('adminRevenue.revenue.successRate'),
      value: formatPercent(attempts.success_rate_percent, lang),
      footer: t('adminRevenue.revenue.successLine', { succeeded: n(attempts.succeeded), failed: n(attempts.failed), total: n(attempts.total) }),
    },
    {
      key: 'failed',
      icon: CircleX,
      tone: 'danger',
      label: t('adminRevenue.revenue.failed'),
      value: n(attempts.failed),
      footer: t('adminRevenue.revenue.failedLine', { amount: money(attempts.failed_amount_minor), cancelled: n(attempts.cancelled), open: n(attempts.open) }),
    },
    {
      key: 'arppu',
      icon: UserRound,
      tone: 'accent',
      label: t('adminRevenue.revenue.arppu'),
      value: now.arppu_minor === null ? '—' : money(now.arppu_minor),
      percent: growthPercent(now.arppu_minor, before.arppu_minor),
      previous: before.arppu_minor === null ? undefined : money(before.arppu_minor),
      footer: now.arppu_minor === null ? t('adminRevenue.revenue.noPayers') : undefined,
    },
  ]

  const planColumns: TableColumn<RevenuePlanRow>[] = [
    { key: 'plan', header: t('adminRevenue.revenue.plan'), cell: (row) => <span className="font-medium text-foreground">{row.plan_name || row.plan_code}</span> },
    { key: 'payments', header: t('adminRevenue.revenue.payments'), align: 'right', hideBelow: 'md', cell: (row) => n(row.payments) },
    { key: 'collected', header: t('adminRevenue.revenue.collected'), align: 'right', hideBelow: 'lg', cell: (row) => money(row.collected_minor) },
    { key: 'refunds', header: t('adminRevenue.revenue.refunds'), align: 'right', hideBelow: 'lg', cell: (row) => money(row.refunds_minor) },
    { key: 'net', header: t('adminRevenue.revenue.net'), align: 'right', cell: (row) => <span className="font-semibold text-foreground">{money(row.net_minor)}</span> },
    { key: 'share', header: t('adminRevenue.revenue.share'), align: 'right', cell: (row) => formatPercent(row.share_percent, lang) },
  ]
  const providerColumns: TableColumn<RevenueProviderRow>[] = [
    { key: 'gateway', header: t('adminRevenue.revenue.provider'), cell: (row) => <span className="font-medium text-foreground">{t(`adminRevenue.gateways.${row.gateway}`, { defaultValue: row.gateway })}</span> },
    { key: 'payments', header: t('adminRevenue.revenue.payments'), align: 'right', hideBelow: 'md', cell: (row) => n(row.payments) },
    { key: 'collected', header: t('adminRevenue.revenue.collected'), align: 'right', hideBelow: 'lg', cell: (row) => money(row.collected_minor) },
    { key: 'refunds', header: t('adminRevenue.revenue.refunds'), align: 'right', hideBelow: 'lg', cell: (row) => money(row.refunds_minor) },
    { key: 'net', header: t('adminRevenue.revenue.net'), align: 'right', cell: (row) => <span className="font-semibold text-foreground">{money(row.net_minor)}</span> },
    { key: 'share', header: t('adminRevenue.revenue.share'), align: 'right', cell: (row) => formatPercent(row.share_percent, lang) },
  ]

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="actual" />
        <span>{t('adminRevenue.revenue.previousRange', { from: longDate(data.previous_range.from, lang), to: longDate(data.previous_range.to, lang) })}</span>
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="revenue-cards">
        {cards.map((card) => (
          <div key={card.key} data-testid={`revenue-card-${card.key}`} className="min-w-0">
            <StatCard
              icon={card.icon}
              tone={card.tone}
              label={card.label}
              value={card.value}
              footer={
                <>
                  {card.percent !== undefined ? <Comparison percent={card.percent} higherIsBetter={card.higherIsBetter ?? true} testId={`compare-${card.key}`} /> : null}
                  {card.previous ? <span>{previousLabel(card.previous)}</span> : null}
                  {card.footer ? <span>{card.footer}</span> : null}
                </>
              }
            />
          </div>
        ))}
      </div>

      <Note testId="revenue-basis">{t('adminRevenue.revenue.basisNote')}</Note>

      <Card data-testid="revenue-trend">
        <CardHeader
          title={t('adminRevenue.revenue.trend')}
          description={t('adminRevenue.revenue.trendHint')}
          action={
            // A select, not a segmented control: five options do not fit beside the card title (labels broke mid-word).
            <Select
              label={t('adminRevenue.revenue.granularity')}
              hideLabel
              value={interval}
              onChange={(event) => onInterval(event.target.value as RevenueInterval)}
              className="w-40"
            >
              {REVENUE_INTERVALS.map((value) => (
                <option key={value} value={value}>
                  {t(`adminRevenue.intervals.${value}`)}
                </option>
              ))}
            </Select>
          }
        />
        <CardBody>
          {nothing ? (
            <NotAvailable testId="revenue-empty">{t('adminRevenue.revenue.noData')}</NotAvailable>
          ) : (
            <LineChart
              title={t('adminRevenue.revenue.trend')}
              hideTitle
              format={money}
              labels={data.series.map((bucket) => bucketLabel(bucket, data.interval, lang))}
              series={[
                { name: t('adminRevenue.revenue.collected'), values: data.series.map((b) => b.collected_minor), tone: 'primary' },
                { name: t('adminRevenue.revenue.net'), values: data.series.map((b) => b.net_minor), tone: 'success' },
              ]}
            />
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <section aria-labelledby="revenue-plan-heading" className="flex min-w-0 flex-col gap-3" data-testid="revenue-by-plan">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="revenue-plan-heading" className="min-w-0 text-lg font-semibold text-foreground">
              {t('adminRevenue.revenue.byPlan')}
            </h2>
            {mayExport ? <ExportButton testId="export-revenue-plans" label={t('adminRevenue.exportSection')} onExport={() => downloadRevenueCsv('plans', filters)} /> : null}
          </div>
          <Table<RevenuePlanRow>
            caption={t('adminRevenue.revenue.byPlan')}
            columns={planColumns}
            rows={data.by_plan}
            rowKey={(row) => row.plan_code}
            empty={{ title: t('adminRevenue.revenue.noRows') }}
          />
        </section>
        <section aria-labelledby="revenue-provider-heading" className="flex min-w-0 flex-col gap-3" data-testid="revenue-by-provider">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="revenue-provider-heading" className="min-w-0 text-lg font-semibold text-foreground">
              {t('adminRevenue.revenue.byProvider')}
            </h2>
            {mayExport ? <ExportButton testId="export-revenue-providers" label={t('adminRevenue.exportSection')} onExport={() => downloadRevenueCsv('providers', filters)} /> : null}
          </div>
          <Table<RevenueProviderRow>
            caption={t('adminRevenue.revenue.byProvider')}
            columns={providerColumns}
            rows={data.by_provider}
            rowKey={(row) => row.gateway}
            empty={{ title: t('adminRevenue.revenue.noRows') }}
          />
        </section>
      </div>

      <Card data-testid="revenue-test-data">
        <CardHeader
          title={t('adminRevenue.revenue.testTitle')}
          description={t('adminRevenue.revenue.testHint', { gateways: data.test_data.gateways.join(', ') || '—' })}
          action={<FigureBadge label="test" />}
        />
        <CardBody>
          {data.test_data.payments === 0 && data.test_data.refunds_minor === 0 ? (
            <p className="text-sm text-muted">{t('adminRevenue.revenue.testNone')}</p>
          ) : (
            <FigureList
              items={[
                [t('adminRevenue.revenue.testPayments'), n(data.test_data.payments)],
                [t('adminRevenue.revenue.gross'), money(data.test_data.gross_minor)],
                [t('adminRevenue.revenue.collected'), money(data.test_data.collected_minor)],
                [t('adminRevenue.revenue.refunds'), money(data.test_data.refunds_minor)],
                [t('adminRevenue.revenue.net'), money(data.test_data.net_minor)],
              ]}
            />
          )}
        </CardBody>
      </Card>

      {data.other_currencies.payments > 0 ? (
        <Note testId="revenue-other-currencies">{t('adminRevenue.revenue.otherCurrencies', { payments: n(data.other_currencies.payments), currency: data.currency })}</Note>
      ) : null}
      <p className="flex items-center gap-2 text-xs text-muted-strong">
        <FlaskConical size={14} aria-hidden />
        {t('adminRevenue.revenue.testNote')}
      </p>
    </>
  )
}

const STATUS_TONE: Record<string, Tone> = { paid: 'success', partially_refunded: 'warning', refunded: 'warning', failed: 'danger', cancelled: 'neutral', pending: 'primary', created: 'primary' }

/** The payment records behind the figures (`payments.view`): account name and masked contact only, no gateway ids. */
function PaymentDrillDown({ filters }: { filters: RevenueFilters }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const lang = i18n.resolvedLanguage
  const [status, setStatus] = useState('')
  const [test, setTest] = useState<PaymentTestFilter>('exclude')
  const [page, setPage] = useState(1)
  const [filterKey, setFilterKey] = useState('')
  const key = JSON.stringify([filters, status, test])
  if (key !== filterKey) {
    setFilterKey(key)
    setPage(1)
  }
  const query = useRevenuePayments({ ...filters, status, test, page }, true)
  const dateTime = (iso: string | null) => (iso ? formatDateTime(iso, lang) : '—')

  const columns: TableColumn<RevenuePayment>[] = [
    {
      key: 'date',
      header: t('adminRevenue.payments.date'),
      className: 'whitespace-nowrap',
      // Phase 17 group B: each row opens the payment detail (only for admins who may read payments).
      cell: (row) =>
        can('payments.view') ? (
          <Link to={paths.admin.payment(row.uuid)} className="font-medium text-primary hover:underline" aria-label={t('adminPayments.table.openPayment', { id: row.uuid })} data-testid="revenue-payment-link">
            {dateTime(row.paid_at ?? row.created_at)}
          </Link>
        ) : (
          dateTime(row.paid_at ?? row.created_at)
        ),
    },
    {
      key: 'account',
      header: t('adminRevenue.payments.account'),
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-foreground">{row.account.name ?? '—'}</span>
          <span className="truncate text-xs text-muted">{row.account.email ?? row.account.phone ?? '—'}</span>
        </span>
      ),
    },
    { key: 'plan', header: t('adminRevenue.revenue.plan'), hideBelow: 'md', cell: (row) => row.plan.name ?? row.plan.code ?? '—' },
    {
      key: 'gateway',
      header: t('adminRevenue.revenue.provider'),
      hideBelow: 'lg',
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-1">
          {t(`adminRevenue.gateways.${row.gateway}`, { defaultValue: row.gateway })}
          {row.test ? <FigureBadge label="test" /> : null}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('adminRevenue.payments.status'),
      cell: (row) => <Badge tone={STATUS_TONE[row.status] ?? 'neutral'}>{t(`adminRevenue.paymentStatuses.${row.status}`, { defaultValue: row.status })}</Badge>,
    },
    { key: 'amount', header: t('adminRevenue.payments.amount'), align: 'right', cell: (row) => formatMinor(row.amount_minor, row.currency, lang) },
    {
      key: 'refunded',
      header: t('adminRevenue.payments.refunded'),
      align: 'right',
      hideBelow: 'lg',
      cell: (row) => (row.refunded_minor === null ? '—' : formatMinor(row.refunded_minor, row.currency, lang)),
    },
    { key: 'invoice', header: t('adminRevenue.payments.invoice'), hideBelow: 'lg', cell: (row) => row.invoice_number ?? '—' },
  ]

  return (
    <section aria-labelledby="revenue-payments-heading" className="flex min-w-0 flex-col gap-3" data-testid="revenue-payments">
      <div className="flex flex-col gap-1">
        <h2 id="revenue-payments-heading" className="text-lg font-semibold text-foreground">
          {t('adminRevenue.payments.title')}
        </h2>
        <p className="text-sm text-muted">{t('adminRevenue.payments.description')}</p>
      </div>
      <FilterBar label={t('adminRevenue.payments.filters')}>
        <Select label={t('adminRevenue.payments.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('adminRevenue.payments.anyStatus')}</option>
          {PAYMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`adminRevenue.paymentStatuses.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('adminRevenue.payments.testFilter')} value={test} onChange={(e) => setTest(e.target.value as PaymentTestFilter)}>
          {PAYMENT_TEST_FILTERS.map((value) => (
            <option key={value} value={value}>
              {t(`adminRevenue.payments.test.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.data ? (
        <>
          <Table<RevenuePayment>
            caption={t('adminRevenue.payments.title')}
            columns={columns}
            rows={query.data.items}
            rowKey={(row) => row.uuid}
            empty={{ title: t('adminRevenue.payments.none') }}
          />
          <Pagination
            page={query.data.pagination.page}
            lastPage={query.data.pagination.last_page}
            total={query.data.pagination.total}
            perPage={query.data.pagination.per_page}
            onChange={setPage}
          />
        </>
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </section>
  )
}
