import { CalendarRange, ChevronDown, Repeat, Users, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Card, CardBody, CardHeader, FilterBar, Input, LineChart, PageHeader, QueryStates, StatCard, Table, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, FigureList, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { formatCount, formatMinor, formatPercent, formatRatio, lastDays, monthLabel } from '@/features/admin/business/format'
import { useDateRange } from '@/features/admin/business/hooks'
import { Comparison, MetricValue, Note } from '@/features/admin/revenue/components'
import { downloadSubscriptionMetricsCsv, useSubscriptionMetrics } from '@/features/admin/revenue/queries'
import type { SubscriptionMetricsReport } from '@/features/admin/revenue/types'
import { useDebouncedValue } from '@/features/practice/hooks'

type PlanRow = SubscriptionMetricsReport['plans'][number]

/** The formulas of docs/BUSINESS_ANALYTICS.md ("Revenue and subscription metrics"), shown in "How these are calculated". */
const FORMULAS = ['mrr', 'arr', 'churn', 'revenueChurn', 'nrr', 'arpu', 'arppu', 'ltv', 'trialConversion', 'freeToPaid', 'movements', 'complimentary'] as const

/**
 * Super Admin: subscription business metrics (Phase 17 group D2, §18). Recurring revenue (MRR / ARR from paid periods) is kept
 * apart from collected cash; free plans, trials, free launch and complimentary access are never recurring revenue. A figure the
 * server cannot compute yet shows "Not enough data yet" with its reason — never 0. CSV export needs `analytics.export` (re-auth).
 */
export function SubscriptionMetricsPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [plan, setPlan] = useState('')
  const planQ = useDebouncedValue(plan.trim())
  const filters = { ...dates.applied, plan: planQ }
  const query = useSubscriptionMetrics(filters)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-subscription-metrics">
      <PageHeader
        title={t('adminRevenue.metrics.title')}
        description={t('adminRevenue.metrics.description')}
        actions={can('analytics.export') ? <ExportButton testId="export-subscription-metrics" onExport={() => downloadSubscriptionMetricsCsv(filters)} /> : null}
      />

      <Alert tone="info" title={t('adminRevenue.metrics.recurringTitle')}>
        <span data-testid="mrr-note">{t('adminRevenue.metrics.recurringNote')}</span>
      </Alert>

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs range={dates.range} invalid={dates.invalid} onChange={dates.change} />
        <Input label={t('adminBusiness.filters.plan')} value={plan} maxLength={60} placeholder={t('adminBusiness.filters.planPlaceholder')} onChange={(e) => setPlan(e.target.value)} />
      </FilterBar>

      {query.data ? (
        <MetricsContent data={query.data} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}

      <Formulas />
    </div>
  )
}

function MetricsContent({ data }: { data: SubscriptionMetricsReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const money = (minor: number) => formatMinor(minor, data.currency, lang)
  const n = (value: number) => formatCount(value, lang)
  const percent = (value: number) => formatPercent(value, lang)
  const r = data.recurring
  const m = data.movements
  const c = data.churn
  const u = data.per_user
  const series = r.series
  const hasSeries = series.some((point) => point.mrr_minor > 0)
  const planColumns: TableColumn<PlanRow>[] = [
    { key: 'plan', header: t('adminRevenue.revenue.plan'), cell: (row) => <span className="font-medium text-foreground">{row.plan_name || row.plan_code}</span> },
    { key: 'subscribers', header: t('adminRevenue.metrics.paidSubscribers'), align: 'right', cell: (row) => n(row.paid_subscribers) },
    { key: 'mrr', header: t('adminRevenue.metrics.mrrShort'), align: 'right', cell: (row) => money(row.mrr_minor) },
    { key: 'payments', header: t('adminRevenue.metrics.paymentsInRange'), align: 'right', hideBelow: 'md', cell: (row) => n(row.payments_in_range) },
    { key: 'share', header: t('adminRevenue.revenue.share'), align: 'right', hideBelow: 'sm', cell: (row) => formatPercent(row.share_percent, lang) },
  ]

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="actual" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="metrics-cards">
        <StatCard
          icon={Repeat}
          tone="primary"
          label={t('adminRevenue.metrics.mrr')}
          value={money(r.mrr_minor)}
          footer={
            <>
              <Comparison percent={r.mrr_growth_percent} testId="compare-mrr" />
              <span>{t('adminRevenue.metrics.atStart', { value: money(r.mrr_start_minor) })}</span>
            </>
          }
        />
        <StatCard icon={CalendarRange} tone="accent" label={t('adminRevenue.metrics.arr')} value={money(r.arr_minor)} footer={t('adminRevenue.metrics.arrHint')} />
        <StatCard
          icon={Users}
          tone="success"
          label={t('adminRevenue.metrics.activePaid')}
          value={n(r.active_paid_subscribers)}
          footer={t('adminRevenue.metrics.atStart', { value: n(r.paid_subscribers_start) })}
        />
        <StatCard
          icon={Wallet}
          tone="neutral"
          label={t('adminRevenue.metrics.collectedNet')}
          value={money(data.collected.net_minor)}
          footer={t('adminRevenue.metrics.collectedHint', { collected: money(data.collected.collected_minor), refunds: money(data.collected.refunds_minor) })}
        />
      </div>

      <Card data-testid="mrr-trend">
        <CardHeader title={t('adminRevenue.metrics.mrrTrend')} description={t('adminRevenue.metrics.mrrTrendHint')} />
        <CardBody>
          {hasSeries ? (
            <LineChart
              title={t('adminRevenue.metrics.mrrTrend')}
              hideTitle
              format={money}
              labels={series.map((point) => monthLabel(point.month, lang))}
              series={[{ name: t('adminRevenue.metrics.mrrShort'), values: series.map((point) => point.mrr_minor), tone: 'primary' }]}
            />
          ) : (
            <NotAvailable testId="mrr-empty">{t('adminRevenue.metrics.noRecurring')}</NotAvailable>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card data-testid="metrics-movements">
          <CardHeader title={t('adminRevenue.metrics.movements')} description={t('adminRevenue.metrics.movementsHint')} />
          <CardBody>
            <FigureList
              items={[
                [t('adminRevenue.metrics.new'), n(m.new)],
                [t('adminRevenue.metrics.renewed'), n(m.renewed)],
                [t('adminRevenue.metrics.upgraded'), n(m.upgraded)],
                [t('adminRevenue.metrics.otherPaid'), n(m.other_paid)],
                [t('adminRevenue.metrics.cancelled'), n(m.cancelled)],
                [t('adminRevenue.metrics.cancelRequests'), n(m.cancel_requests)],
                [t('adminRevenue.metrics.expired'), n(m.expired)],
                [t('adminRevenue.metrics.trialsExpired'), n(m.trials_expired)],
              ]}
            />
          </CardBody>
        </Card>

        <Card data-testid="metrics-trials">
          <CardHeader title={t('adminRevenue.metrics.trialsTitle')} description={t('adminRevenue.metrics.trialsHint')} />
          <CardBody>
            <FigureList
              items={[
                [t('adminRevenue.metrics.trialUsers'), n(data.trials.active_at_end)],
                [t('adminRevenue.metrics.trialsStarted'), n(data.trials.started)],
                [t('adminRevenue.metrics.trialsConverted'), n(data.trials.converted)],
                [t('adminRevenue.metrics.trialConversion'), <MetricValue key="trial" metric={data.trials.conversion} format={percent} testId="metric-trial-conversion" />],
                [
                  t('adminRevenue.metrics.freeToPaid', { converted: n(data.conversion.free_to_paid.converted), registered: n(data.conversion.free_to_paid.registered) }),
                  <MetricValue key="free" metric={data.conversion.free_to_paid} format={percent} testId="metric-free-to-paid" />,
                ],
              ]}
            />
          </CardBody>
        </Card>

        <Card data-testid="metrics-churn">
          <CardHeader title={t('adminRevenue.metrics.churnTitle')} description={t('adminRevenue.metrics.churnHint', { start: n(c.subscribers_at_start), churned: n(c.churned_subscribers) })} />
          <CardBody>
            <FigureList
              items={[
                [t('adminRevenue.metrics.subscriberChurn'), <MetricValue key="churn" metric={c.subscriber_churn} format={percent} testId="metric-subscriber-churn" />],
                [t('adminRevenue.metrics.retention'), <MetricValue key="retention" metric={c.subscriber_retention} format={percent} testId="metric-retention" />],
                [t('adminRevenue.metrics.revenueChurn'), <MetricValue key="revenue" metric={c.revenue_churn} format={percent} testId="metric-revenue-churn" />],
                [t('adminRevenue.metrics.nrr'), <MetricValue key="nrr" metric={c.net_revenue_retention} format={percent} testId="metric-nrr" />],
              ]}
            />
          </CardBody>
        </Card>

        <Card data-testid="metrics-per-user">
          <CardHeader title={t('adminRevenue.metrics.perUserTitle')} description={t('adminRevenue.metrics.perUserHint', { advocates: n(u.advocates) })} />
          <CardBody>
            <FigureList
              items={[
                [t('adminRevenue.metrics.arpu'), <MetricValue key="arpu" metric={u.arpu} format={money} testId="metric-arpu" />],
                [t('adminRevenue.metrics.arppu'), <MetricValue key="arppu" metric={u.arppu} format={money} testId="metric-arppu" />],
                [
                  <span key="ltv-label" className="inline-flex flex-wrap items-center gap-2">
                    {t('adminRevenue.metrics.ltv')}
                    <FigureBadge label="estimated" />
                  </span>,
                  <MetricValue key="ltv" metric={u.ltv} format={money} testId="metric-ltv" />,
                ],
                [t('adminRevenue.metrics.monthlyChurn'), u.monthly_churn_percent === null ? t('adminRevenue.metrics.notObserved') : formatPercent(u.monthly_churn_percent, lang)],
                [t('adminRevenue.metrics.history'), t('adminRevenue.metrics.months', { value: formatRatio(u.history_months, lang) })],
              ]}
            />
          </CardBody>
        </Card>
      </div>

      <section aria-labelledby="metrics-plans-heading" className="flex min-w-0 flex-col gap-3" data-testid="metrics-plans">
        <h2 id="metrics-plans-heading" className="text-lg font-semibold text-foreground">
          {t('adminRevenue.metrics.planPopularity')}
        </h2>
        <Table<PlanRow> caption={t('adminRevenue.metrics.planPopularity')} columns={planColumns} rows={data.plans} rowKey={(row) => row.plan_code} empty={{ title: t('adminRevenue.metrics.noPlans') }} />
      </section>

      <Card data-testid="metrics-complimentary">
        <CardHeader title={t('adminRevenue.metrics.complimentaryTitle')} description={t('adminRevenue.metrics.complimentaryHint')} />
        <CardBody>
          <FigureList
            items={[
              [t('adminRevenue.metrics.lifetime'), n(data.complimentary.lifetime_active)],
              [t('adminRevenue.metrics.temporary'), n(data.complimentary.temporary_active)],
              [t('adminRevenue.metrics.granted'), n(data.complimentary.granted_in_range)],
            ]}
          />
        </CardBody>
      </Card>

      <div className="flex flex-col gap-2" data-testid="metrics-basis">
        <h2 className="text-sm font-semibold text-foreground">{t('adminRevenue.metrics.basisTitle')}</h2>
        <Note>{t('adminRevenue.metrics.excluded', { list: data.excluded_from_recurring_revenue.map((key) => t(`adminRevenue.excluded.${key}`, { defaultValue: key })).join(', ') })}</Note>
        <Note>{t(`adminRevenue.basis.events.${data.basis.cancelled_and_expired}`, { defaultValue: data.basis.cancelled_and_expired })}</Note>
        <Note>{t(`adminRevenue.basis.refunds.${data.basis.refunds}`, { defaultValue: data.basis.refunds })}</Note>
        <Note>{t('adminRevenue.basis.trialCohort')}</Note>
        <Note>{t('adminRevenue.basis.platformWide')}</Note>
      </div>
    </>
  )
}

/** A short "How these are calculated" disclosure with the documented formulas. */
function Formulas() {
  const { t } = useTranslation()
  return (
    <details className="group rounded-card border border-border bg-surface p-4 shadow-card" data-testid="metrics-formulas">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-foreground">
        {t('adminRevenue.formulas.title')}
        <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <dl className="mt-3 flex flex-col gap-3 text-sm">
        {FORMULAS.map((key) => (
          <div key={key} className="flex flex-col gap-0.5">
            <dt className="font-medium text-foreground">{t(`adminRevenue.formulas.${key}.name`)}</dt>
            <dd className="text-muted-strong">{t(`adminRevenue.formulas.${key}.text`)}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
