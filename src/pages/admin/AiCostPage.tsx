import { Activity, Bot, Calculator, CalendarDays, Coins, Repeat, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Card, CardBody, CardHeader, FilterBar, Input, LineChart, PageHeader, QueryStates, Select, StatCard, Table, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AiCostRatesSection } from '@/features/admin/business/AiCostRates'
import { DateRangeInputs, ExportButton, FigureBadge, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { formatCount, formatMajor, formatMinor, formatMinorPrecise, lastDays, longDate, monthLabel, shortDate } from '@/features/admin/business/format'
import { useDateRange, useProviderLabel } from '@/features/admin/business/hooks'
import { downloadAnalyticsCsv, useAiCostRates, useAiCostReport } from '@/features/admin/business/queries'
import type { AiCostFilters, AiCostModelRow, AiCostProviderRow, AiCostReport, AiReportedCost } from '@/features/admin/business/types'
import { useDebouncedValue } from '@/features/practice/hooks'

type PlanRow = AiCostReport['by_plan'][number]

/**
 * Super Admin: AI usage and estimated cost (Phase 17, D16, §21; docs/AI_COST_MANAGEMENT.md) — requests, tokens, estimated cost
 * per request / day / month / paying user from admin-entered prices and infrastructure estimates (local Ollama is never
 * free), the cost reported with each call kept apart, threshold alerts and the rate management (`ai.edit`). Nothing here spends
 * money or changes a provider.
 */
export function AiCostPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [provider, setProvider] = useState('')
  const [plan, setPlan] = useState('')
  const planQ = useDebouncedValue(plan.trim())
  const filters: AiCostFilters = { ...dates.applied, provider, plan: planQ }
  const report = useAiCostReport(filters)
  const rates = useAiCostRates()
  const providerLabel = useProviderLabel()

  return (
    <div className="flex flex-col gap-6" data-testid="admin-ai-cost">
      <PageHeader
        title={t('adminBusiness.aiCost.title')}
        description={t('adminBusiness.aiCost.description')}
        actions={can('analytics.export') ? <ExportButton testId="export-ai-cost" onExport={() => downloadAnalyticsCsv('ai_cost', dates.applied)} /> : null}
      />

      <Alert tone="warning" title={t('adminBusiness.aiCost.estimatedTitle')}>
        {t('adminBusiness.aiCost.estimatedBody')}
      </Alert>

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs range={dates.range} invalid={dates.invalid} onChange={dates.change} />
        <Select label={t('adminBusiness.aiRates.provider')} value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="">{t('adminBusiness.aiCost.allProviders')}</option>
          {(rates.data?.providers ?? []).map((p) => (
            <option key={p} value={p}>
              {providerLabel(p)}
            </option>
          ))}
        </Select>
        <Input label={t('adminBusiness.filters.plan')} value={plan} maxLength={60} placeholder={t('adminBusiness.filters.planPlaceholder')} onChange={(e) => setPlan(e.target.value)} />
      </FilterBar>

      {report.data ? (
        <AiCostContent data={report.data} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={report.isPending} isError={report.isError} error={report.error} onRetry={() => void report.refetch()} />
      )}

      <AiCostRatesSection />
    </div>
  )
}

function AiCostContent({ data }: { data: AiCostReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)
  const money = (minor: number) => formatMinor(minor, data.currency, lang)
  const providerLabel = useProviderLabel()
  const totals = data.totals
  const est = data.estimated
  const monthly = data.by_day.length > 62
  const months = data.by_month

  const providerColumns: TableColumn<AiCostProviderRow>[] = [
    { key: 'provider', header: t('adminBusiness.aiRates.provider'), cell: (row) => <span className="font-medium whitespace-nowrap text-foreground">{row.label}</span> },
    { key: 'requests', header: t('adminBusiness.aiCost.requests'), align: 'right', cell: (row) => n(row.requests) },
    { key: 'failed', header: t('adminBusiness.aiCost.failed'), align: 'right', hideBelow: 'md', cell: (row) => n(row.failed) },
    { key: 'tokens', header: t('adminBusiness.aiCost.tokens'), align: 'right', hideBelow: 'lg', cell: (row) => n(row.input_tokens + row.output_tokens) },
    { key: 'token', header: t('adminBusiness.aiCost.tokenCost'), align: 'right', hideBelow: 'md', cell: (row) => money(row.token_cost_minor) },
    { key: 'infra', header: t('adminBusiness.aiCost.infrastructure'), align: 'right', hideBelow: 'md', cell: (row) => money(row.infrastructure_minor) },
    {
      key: 'estimated',
      header: t('adminBusiness.aiCost.estimatedTotal'),
      align: 'right',
      cell: (row) =>
        row.cost_status === 'not_configured' ? (
          <Badge tone="warning" data-testid={`not-configured-${row.provider}`}>
            {t('adminBusiness.aiCost.notConfigured')}
          </Badge>
        ) : (
          <span className="font-semibold text-foreground">{money(row.estimated_minor)}</span>
        ),
    },
    { key: 'perRequest', header: t('adminBusiness.aiCost.perRequest'), align: 'right', hideBelow: 'lg', cell: (row) => formatMinorPrecise(row.per_request_minor, data.currency, lang) },
  ]
  const modelColumns: TableColumn<AiCostModelRow>[] = [
    {
      key: 'model',
      header: t('adminBusiness.aiRates.model'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium break-words text-foreground">{row.model ?? t('adminBusiness.aiCost.unknownModel')}</p>
          <p className="text-xs text-muted">{providerLabel(row.provider)}</p>
        </div>
      ),
    },
    { key: 'requests', header: t('adminBusiness.aiCost.requests'), align: 'right', cell: (row) => n(row.requests) },
    { key: 'input', header: t('adminBusiness.aiCost.inputTokens'), align: 'right', hideBelow: 'md', cell: (row) => n(row.input_tokens) },
    { key: 'output', header: t('adminBusiness.aiCost.outputTokens'), align: 'right', hideBelow: 'md', cell: (row) => n(row.output_tokens) },
    {
      key: 'cost',
      header: t('adminBusiness.aiCost.tokenCost'),
      align: 'right',
      cell: (row) => (row.priced ? money(row.token_cost_minor) : <span className="text-xs text-muted">{t('adminBusiness.aiCost.noPrice')}</span>),
    },
  ]
  const planColumns: TableColumn<PlanRow>[] = [
    { key: 'plan', header: t('adminBusiness.features.plan'), cell: (row) => <span className="font-medium text-foreground">{row.plan ?? t('adminBusiness.aiCost.noPaidPlan')}</span> },
    { key: 'requests', header: t('adminBusiness.aiCost.requests'), align: 'right', cell: (row) => n(row.requests) },
    { key: 'tokens', header: t('adminBusiness.aiCost.tokens'), align: 'right', hideBelow: 'md', cell: (row) => n(row.input_tokens + row.output_tokens) },
    { key: 'estimated', header: t('adminBusiness.aiCost.estimatedTotal'), align: 'right', cell: (row) => money(row.estimated_minor) },
  ]
  const reportedColumns: TableColumn<AiReportedCost>[] = [
    { key: 'source', header: t('adminBusiness.aiCost.costSource'), cell: (row) => t(`adminBusiness.aiCost.sources.${row.cost_source ?? 'unknown'}`, { defaultValue: row.cost_source ?? '—' }) },
    { key: 'requests', header: t('adminBusiness.aiCost.requests'), align: 'right', cell: (row) => n(row.requests) },
    { key: 'amount', header: t('adminBusiness.aiCost.reportedAmount'), align: 'right', cell: (row) => formatMajor(row.amount, row.currency, lang) },
  ]

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="estimated" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="ai-cost-totals">
        <StatCard
          icon={Activity}
          label={t('adminBusiness.aiCost.requests')}
          value={n(totals.requests)}
          footer={t('adminBusiness.aiCost.requestsLine', { succeeded: n(totals.succeeded), failed: n(totals.failed), turns: n(totals.conversation_turns) })}
        />
        <StatCard
          icon={Repeat}
          tone="accent"
          label={t('adminBusiness.aiCost.tokens')}
          value={n(totals.input_tokens + totals.output_tokens)}
          footer={t('adminBusiness.aiCost.tokensLine', { input: n(totals.input_tokens), output: n(totals.output_tokens) })}
        />
        <StatCard
          icon={Coins}
          tone="warning"
          label={t('adminBusiness.aiCost.estimatedTotal')}
          value={money(est.total_minor)}
          footer={
            <>
              <FigureBadge label="estimated" />
              <span>{t('adminBusiness.aiCost.totalLine', { tokens: money(est.token_cost_minor), infrastructure: money(est.infrastructure_minor) })}</span>
            </>
          }
        />
        <StatCard
          icon={Calculator}
          tone="warning"
          label={t('adminBusiness.aiCost.perRequest')}
          value={formatMinorPrecise(est.per_request_minor, data.currency, lang)}
          footer={<FigureBadge label="estimated" />}
        />
        <StatCard icon={CalendarDays} tone="warning" label={t('adminBusiness.aiCost.perDay')} value={money(est.per_day_minor)} footer={<FigureBadge label="estimated" />} />
        <StatCard
          icon={UserRound}
          tone="warning"
          label={t('adminBusiness.aiCost.perPayingUser')}
          value={est.per_paying_user_minor === null ? '—' : money(est.per_paying_user_minor)}
          footer={
            <>
              <FigureBadge label="estimated" />
              <span>{t('adminBusiness.aiCost.payingUsers', { value: n(est.paying_users) })}</span>
            </>
          }
        />
      </div>

      {totals.unpriced_requests > 0 ? (
        <Alert tone="warning" title={t('adminBusiness.aiCost.unpricedTitle', { value: n(totals.unpriced_requests) })}>
          {t('adminBusiness.aiCost.unpricedBody')}
        </Alert>
      ) : null}
      {data.thresholds.days_over.length > 0 || data.thresholds.months_over.length > 0 ? (
        <Alert tone="danger" title={t('adminBusiness.aiCost.overTitle')} role="status">
          <span data-testid="threshold-alert">
            {[
              data.thresholds.days_over.length > 0
                ? t('adminBusiness.aiCost.daysOver', {
                    limit: money(data.thresholds.daily_threshold_minor ?? 0),
                    dates: data.thresholds.days_over.map((d) => longDate(d, lang)).join(', '),
                  })
                : null,
              data.thresholds.months_over.length > 0
                ? t('adminBusiness.aiCost.monthsOver', {
                    limit: money(data.thresholds.monthly_threshold_minor ?? 0),
                    months: data.thresholds.months_over.map((m) => monthLabel(m, lang)).join(', '),
                  })
                : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </span>
        </Alert>
      ) : null}

      {totals.requests === 0 && est.total_minor === 0 ? (
        <NotAvailable testId="ai-cost-empty">{t('adminBusiness.aiCost.noRequests')}</NotAvailable>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card>
            <CardBody className="pt-5 sm:pt-6">
              <LineChart
                title={monthly ? t('adminBusiness.aiCost.costTrendMonthly') : t('adminBusiness.aiCost.costTrend')}
                description={t('adminBusiness.labels.estimated')}
                format={money}
                labels={monthly ? months.map((m) => monthLabel(m.month, lang)) : data.by_day.map((d) => shortDate(d.date, lang))}
                series={[
                  { name: t('adminBusiness.aiCost.tokenCost'), values: (monthly ? months : data.by_day).map((d) => d.token_cost_minor), tone: 'warning' },
                  { name: t('adminBusiness.aiCost.infrastructure'), values: (monthly ? months : data.by_day).map((d) => d.infrastructure_minor), tone: 'secondary' },
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="pt-5 sm:pt-6">
              <LineChart
                title={monthly ? t('adminBusiness.aiCost.requestTrendMonthly') : t('adminBusiness.aiCost.requestTrend')}
                labels={monthly ? months.map((m) => monthLabel(m.month, lang)) : data.by_day.map((d) => shortDate(d.date, lang))}
                series={[{ name: t('adminBusiness.aiCost.requests'), values: (monthly ? months : data.by_day).map((d) => d.requests) }]}
              />
            </CardBody>
          </Card>
        </div>
      )}

      <Card data-testid="ai-cost-months">
        <CardHeader title={t('adminBusiness.aiCost.byMonth')} action={<FigureBadge label="estimated" />} />
        <CardBody>
          <ul className="flex flex-col divide-y divide-border">
            {months.map((m) => (
              <li key={m.month} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0 basis-full text-foreground sm:flex-1 sm:basis-auto">{monthLabel(m.month, lang)}</span>
                <span className="text-xs text-muted-strong">{t('adminBusiness.aiCost.monthLine', { requests: n(m.requests) })}</span>
                <span className="font-semibold text-foreground tabular-nums">{money(m.estimated_minor)}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <section aria-labelledby="ai-provider-heading" className="flex min-w-0 flex-col gap-3" data-testid="ai-cost-providers">
        <h2 id="ai-provider-heading" className="text-lg font-semibold text-foreground">
          {t('adminBusiness.aiCost.byProvider')}
        </h2>
        <p className="text-sm text-muted-strong">{t('adminBusiness.aiCost.ollamaNote')}</p>
        <Table<AiCostProviderRow>
          caption={t('adminBusiness.aiCost.byProvider')}
          columns={providerColumns}
          rows={data.by_provider}
          rowKey={(row) => row.provider}
          empty={{ icon: Bot, title: t('adminBusiness.aiCost.noRequests') }}
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <section aria-labelledby="ai-model-heading" className="flex min-w-0 flex-col gap-3" data-testid="ai-cost-models">
          <h2 id="ai-model-heading" className="text-lg font-semibold text-foreground">
            {t('adminBusiness.aiCost.byModel')}
          </h2>
          <Table<AiCostModelRow>
            caption={t('adminBusiness.aiCost.byModel')}
            columns={modelColumns}
            rows={data.by_model}
            rowKey={(row) => `${row.provider}|${row.model ?? ''}`}
            empty={{ icon: Bot, title: t('adminBusiness.aiCost.noRequests') }}
          />
        </section>
        <section aria-labelledby="ai-plan-heading" className="flex min-w-0 flex-col gap-3" data-testid="ai-cost-plans">
          <h2 id="ai-plan-heading" className="text-lg font-semibold text-foreground">
            {t('adminBusiness.aiCost.byPlan')}
          </h2>
          <Table<PlanRow>
            caption={t('adminBusiness.aiCost.byPlan')}
            columns={planColumns}
            rows={data.by_plan}
            rowKey={(row) => row.plan ?? '__none'}
            empty={{ icon: Bot, title: t('adminBusiness.aiCost.noRequests') }}
          />
          <p className="text-xs text-muted-strong">{t('adminBusiness.aiCost.byPlanNote')}</p>
        </section>
      </div>

      <section aria-labelledby="ai-reported-heading" className="flex min-w-0 flex-col gap-3" data-testid="ai-cost-reported">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="ai-reported-heading" className="text-lg font-semibold text-foreground">
            {t('adminBusiness.aiCost.reported')}
          </h2>
          <FigureBadge label="reported" />
        </div>
        <p className="text-sm text-muted-strong">{t('adminBusiness.aiCost.reportedHint')}</p>
        <Table<AiReportedCost>
          caption={t('adminBusiness.aiCost.reported')}
          columns={reportedColumns}
          rows={data.reported}
          rowKey={(row) => `${row.currency ?? ''}|${row.cost_source ?? ''}`}
          empty={{ icon: Coins, title: t('adminBusiness.aiCost.noReported') }}
        />
      </section>
    </>
  )
}
