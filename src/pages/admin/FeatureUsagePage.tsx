import { Activity, Layers, Puzzle, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardBody, CardHeader, FilterBar, Input, LineChart, PageHeader, ProgressBar, QueryStates, Select, StatCard, Table, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { useDateRange } from '@/features/admin/business/hooks'
import { formatCount, formatPercent, formatRatio, lastDays, shortDate } from '@/features/admin/business/format'
import { downloadAnalyticsCsv, useFeatureReport } from '@/features/admin/business/queries'
import { ANALYTICS_ROLES, USAGE_FEATURES, type FeatureFilters, type FeatureReport, type FeatureRow } from '@/features/admin/business/types'
import { useDebouncedValue } from '@/features/practice/hooks'

type PlanRow = FeatureReport['by_plan'][number]

/**
 * Super Admin: feature usage (Phase 17, §20; docs/BUSINESS_ANALYTICS.md §4) — the 15 tracked features with users, adoption,
 * events and trends, most / least used, usage by plan and engagement. Counts only: no content, record or search text is
 * collected.
 */
export function FeatureUsagePage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [role, setRole] = useState('')
  const [plan, setPlan] = useState('')
  const [feature, setFeature] = useState('')
  const planQ = useDebouncedValue(plan.trim())
  const filters: FeatureFilters = { ...dates.applied, role, plan: planQ, feature }
  const query = useFeatureReport(filters)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-feature-usage">
      <PageHeader
        title={t('adminBusiness.features.title')}
        description={t('adminBusiness.features.description')}
        actions={can('analytics.export') ? <ExportButton testId="export-features" onExport={() => downloadAnalyticsCsv('features', filters)} /> : null}
      />

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs range={dates.range} invalid={dates.invalid} onChange={dates.change} />
        <Select label={t('adminBusiness.filters.role')} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">{t('adminBusiness.filters.allRoles')}</option>
          {ANALYTICS_ROLES.map((value) => (
            <option key={value} value={value}>
              {t(`adminBusiness.roles.${value}`)}
            </option>
          ))}
        </Select>
        <Input
          label={t('adminBusiness.filters.plan')}
          value={plan}
          maxLength={60}
          placeholder={t('adminBusiness.filters.planPlaceholder')}
          hint={t('adminBusiness.features.planHint')}
          onChange={(e) => setPlan(e.target.value)}
        />
        <Select label={t('adminBusiness.features.trendFeature')} value={feature} onChange={(e) => setFeature(e.target.value)}>
          <option value="">{t('adminBusiness.features.allFeatures')}</option>
          {(query.data?.features.map((f) => [f.feature, f.label] as const) ?? USAGE_FEATURES.map((f) => [f, f] as const)).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </FilterBar>

      {query.data ? (
        <FeatureContent data={query.data} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}

function FeatureContent({ data }: { data: FeatureReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)
  const labelOf = (key: string) => data.features.find((f) => f.feature === key)?.label ?? key
  const totalEvents = data.features.reduce((sum, f) => sum + f.events, 0)
  const used = data.features.filter((f) => f.users > 0 || f.events > 0)
  const trendFeature = data.filters.feature ? labelOf(data.filters.feature) : null

  const columns: TableColumn<FeatureRow>[] = [
    { key: 'feature', header: t('adminBusiness.features.feature'), cell: (row) => <span className="font-medium text-foreground">{row.label}</span> },
    { key: 'users', header: t('adminBusiness.features.users'), align: 'right', cell: (row) => n(row.users) },
    {
      key: 'adoption',
      header: t('adminBusiness.features.adoption'),
      cell: (row) => (
        <div className="flex min-w-32 items-center gap-2">
          <ProgressBar value={row.adoption_percent ?? 0} max={100} label={t('adminBusiness.features.adoptionOf', { feature: row.label })} className="flex-1" />
          <span className="w-12 text-right text-xs tabular-nums text-muted-strong">{formatPercent(row.adoption_percent, lang)}</span>
        </div>
      ),
    },
    { key: 'events', header: t('adminBusiness.features.events'), align: 'right', cell: (row) => n(row.events) },
    { key: 'userDays', header: t('adminBusiness.features.userDays'), align: 'right', hideBelow: 'md', cell: (row) => n(row.user_days) },
    { key: 'perUser', header: t('adminBusiness.features.eventsPerUser'), align: 'right', hideBelow: 'lg', cell: (row) => formatRatio(row.events_per_user, lang) },
  ]
  const planColumns: TableColumn<PlanRow>[] = [
    {
      key: 'plan',
      header: t('adminBusiness.features.plan'),
      cell: (row) => (
        <span className="font-medium text-foreground">{row.plan === null ? t('adminBusiness.noPlan') : row.plan === 'other' ? t('adminBusiness.otherPlans') : row.plan}</span>
      ),
    },
    { key: 'users', header: t('adminBusiness.features.users'), align: 'right', cell: (row) => n(row.users) },
    { key: 'events', header: t('adminBusiness.features.events'), align: 'right', cell: (row) => n(row.events) },
  ]

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="actual" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="feature-totals">
        <StatCard icon={Users} label={t('adminBusiness.features.activeUsers')} value={n(data.active_users)} />
        <StatCard icon={Puzzle} tone="accent" label={t('adminBusiness.features.featureUsers')} value={n(data.engagement.feature_users)} />
        <StatCard
          icon={Layers}
          tone="success"
          label={t('adminBusiness.features.featuresPerUser')}
          value={formatRatio(data.engagement.features_per_user, lang)}
          footer={t('adminBusiness.features.activeDaysPerUser', { value: formatRatio(data.engagement.active_days_per_active_user, lang) })}
        />
        <StatCard
          icon={Activity}
          tone="warning"
          label={t('adminBusiness.features.eventsPerActiveUser')}
          value={formatRatio(data.engagement.events_per_active_user, lang)}
          footer={t('adminBusiness.features.totalEvents', { value: n(totalEvents) })}
        />
      </div>

      {used.length === 0 ? (
        <NotAvailable testId="features-empty">{t('adminBusiness.features.noUsage')}</NotAvailable>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <RankCard title={t('adminBusiness.features.mostUsed')} keys={data.most_used} data={data} testId="most-used" />
          <RankCard title={t('adminBusiness.features.leastUsed')} keys={data.least_used} data={data} testId="least-used" />
        </div>
      )}

      <Card>
        <CardBody className="pt-5 sm:pt-6">
          <LineChart
            title={trendFeature ? t('adminBusiness.features.trendOf', { feature: trendFeature }) : t('adminBusiness.features.trend')}
            labels={data.by_day.map((d) => shortDate(d.date, lang))}
            series={[
              { name: t('adminBusiness.features.events'), values: data.by_day.map((d) => d.events), tone: 'primary' },
              { name: t('adminBusiness.features.userDays'), values: data.by_day.map((d) => d.users), tone: 'secondary' },
            ]}
          />
        </CardBody>
      </Card>

      <section aria-labelledby="feature-table-heading" className="flex min-w-0 flex-col gap-3" data-testid="feature-table">
        <h2 id="feature-table-heading" className="text-lg font-semibold text-foreground">
          {t('adminBusiness.features.adoptionTitle')}
        </h2>
        <p className="text-sm text-muted-strong">{t('adminBusiness.features.adoptionHint')}</p>
        <Table<FeatureRow> caption={t('adminBusiness.features.adoptionTitle')} columns={columns} rows={data.features} rowKey={(row) => row.feature} />
      </section>

      <section aria-labelledby="feature-plan-heading" className="flex min-w-0 flex-col gap-3" data-testid="feature-by-plan">
        <h2 id="feature-plan-heading" className="text-lg font-semibold text-foreground">
          {t('adminBusiness.features.byPlan')}
        </h2>
        <Table<PlanRow>
          caption={t('adminBusiness.features.byPlan')}
          columns={planColumns}
          rows={data.by_plan}
          rowKey={(row) => row.plan ?? '__none'}
          empty={{ icon: Layers, title: t('adminBusiness.features.noPlanUsage') }}
        />
        <p className="text-xs text-muted-strong">{t('adminBusiness.features.privacyNote', { days: n(data.tracking.retention_days) })}</p>
      </section>
    </>
  )
}

function RankCard({ title, keys, data, testId }: { title: string; keys: string[]; data: FeatureReport; testId: string }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <Card data-testid={testId}>
      <CardHeader title={title} />
      <CardBody>
        <ol className="flex flex-col divide-y divide-border">
          {keys.map((key, index) => {
            const row = data.features.find((f) => f.feature === key)
            return (
              <li key={key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0 basis-full text-foreground sm:flex-1 sm:basis-auto">
                  <span className="mr-2 text-muted tabular-nums">{index + 1}.</span>
                  {row?.label ?? key}
                </span>
                <span className="text-xs text-muted-strong tabular-nums">
                  {t('adminBusiness.features.rankLine', { users: formatCount(row?.users ?? 0, lang), adoption: formatPercent(row?.adoption_percent ?? null, lang) })}
                </span>
              </li>
            )
          })}
        </ol>
      </CardBody>
    </Card>
  )
}
