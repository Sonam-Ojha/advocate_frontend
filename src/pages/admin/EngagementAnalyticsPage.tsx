import { Activity, CalendarDays, CalendarRange, Repeat } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarChart, Card, CardBody, CardHeader, FilterBar, Input, LineChart, PageHeader, QueryStates, Select, StatCard } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, FigureList, NotAvailable, OnboardingCard, RangeNote } from '@/features/admin/business/components'
import { useDateRange } from '@/features/admin/business/hooks'
import { formatCount, formatPercent, formatRatio, lastDays, longDate, shortDate } from '@/features/admin/business/format'
import { downloadAnalyticsCsv, useEngagementReport } from '@/features/admin/business/queries'
import { ANALYTICS_ROLES, type EngagementReport, type UserFilters } from '@/features/admin/business/types'
import { useDebouncedValue } from '@/features/practice/hooks'

/**
 * Super Admin: engagement (Phase 17, §19; docs/BUSINESS_ANALYTICS.md §3) — DAU / WAU / MAU, active users per day, returning
 * and new active users, platforms, weekly retention cohorts (small cohorts hidden by the server) and onboarding completion.
 */
export function EngagementAnalyticsPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [role, setRole] = useState('')
  const [plan, setPlan] = useState('')
  const planQ = useDebouncedValue(plan.trim())
  const filters: UserFilters = { ...dates.applied, role, plan: planQ }
  const query = useEngagementReport(filters)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-engagement">
      <PageHeader
        title={t('adminBusiness.engagement.title')}
        description={t('adminBusiness.engagement.description')}
        actions={can('analytics.export') ? <ExportButton testId="export-engagement" onExport={() => downloadAnalyticsCsv('engagement', filters)} /> : null}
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
        <Input label={t('adminBusiness.filters.plan')} value={plan} maxLength={60} placeholder={t('adminBusiness.filters.planPlaceholder')} onChange={(e) => setPlan(e.target.value)} />
      </FilterBar>

      {query.data ? (
        <EngagementContent data={query.data} query={query} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}

function EngagementContent({ data, query }: { data: EngagementReport; query: ReturnType<typeof useEngagementReport> }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="actual" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="engagement-totals">
        <StatCard icon={Activity} label={t('adminBusiness.engagement.dau')} value={n(data.dau)} footer={t('adminBusiness.engagement.asOf', { date: longDate(data.as_of, lang) })} />
        <StatCard icon={CalendarDays} tone="accent" label={t('adminBusiness.engagement.wau')} value={n(data.wau)} footer={t('adminBusiness.engagement.wauHint')} />
        <StatCard icon={CalendarRange} tone="success" label={t('adminBusiness.engagement.mau')} value={n(data.mau)} footer={t('adminBusiness.engagement.mauHint')} />
        <StatCard
          icon={Repeat}
          tone="warning"
          label={t('adminBusiness.engagement.stickiness')}
          value={formatPercent(data.stickiness_percent, lang)}
          footer={t('adminBusiness.engagement.averageDau', { value: formatRatio(data.average_dau, lang) })}
        />
      </div>

      <Card>
        <CardBody className="pt-5 sm:pt-6">
          {data.active_users === 0 ? (
            <NotAvailable testId="engagement-empty">{t('adminBusiness.engagement.noActivity')}</NotAvailable>
          ) : (
            <LineChart
              title={t('adminBusiness.engagement.trend')}
              area
              labels={data.by_day.map((d) => shortDate(d.date, lang))}
              series={[{ name: t('adminBusiness.engagement.activeUsers'), values: data.by_day.map((d) => d.active_users) }]}
            />
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('adminBusiness.engagement.returningTitle')} description={t('adminBusiness.engagement.returningHint')} />
          <CardBody>
            <FigureList
              testId="engagement-returning"
              items={[
                [t('adminBusiness.engagement.activeUsers'), n(data.active_users)],
                [t('adminBusiness.engagement.returning'), n(data.returning_users)],
                [t('adminBusiness.engagement.newActive'), n(data.new_active_users)],
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('adminBusiness.engagement.byPlatform')} description={t('adminBusiness.engagement.byPlatformHint')} />
          <CardBody>
            <BarChart
              title={t('adminBusiness.engagement.byPlatform')}
              hideTitle
              data={data.by_platform.map((p) => ({ label: t(`adminBusiness.platforms.${p.platform}`), value: p.active_users }))}
            />
          </CardBody>
        </Card>
      </div>

      <RetentionCard data={data} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <OnboardingCard query={query} />
        <Card>
          <CardHeader title={t('adminBusiness.engagement.trackingTitle')} />
          <CardBody>
            <p className="text-sm text-muted-strong">{t('adminBusiness.engagement.trackingNote', { days: n(data.tracking.retention_days) })}</p>
          </CardBody>
        </Card>
      </div>
    </>
  )
}

/** Weekly retention cohorts: share of each registration week active in the following weeks (suppressed cohorts stay hidden). */
function RetentionCard({ data }: { data: EngagementReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const cohorts = data.retention.cohorts
  const weeks = Math.max(0, ...cohorts.map((c) => c.weeks.length))
  const hasUsers = cohorts.some((c) => c.suppressed || (c.users ?? 0) > 0)
  return (
    <Card data-testid="retention-card">
      <CardHeader title={t('adminBusiness.engagement.retention')} description={t('adminBusiness.engagement.retentionHint', { min: data.retention.min_group_size })} />
      <CardBody>
        {!hasUsers ? (
          <NotAvailable>{t('adminBusiness.engagement.noCohorts')}</NotAvailable>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left text-sm" data-testid="retention-table">
              <caption className="sr-only">{t('adminBusiness.engagement.retention')}</caption>
              <thead className="text-xs tracking-wide text-muted uppercase">
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    {t('adminBusiness.engagement.cohortWeek')}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-semibold">
                    {t('adminBusiness.engagement.cohortUsers')}
                  </th>
                  {Array.from({ length: weeks }, (_, k) => (
                    <th key={k} scope="col" className="py-2 pr-3 text-right font-semibold">
                      {t('adminBusiness.engagement.weekN', { week: k })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {cohorts.map((cohort) => (
                  <tr key={cohort.week_start}>
                    <th scope="row" className="py-2 pr-4 font-medium whitespace-nowrap text-foreground">
                      {longDate(cohort.week_start, lang)}
                    </th>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {cohort.suppressed ? <span className="text-xs text-muted">{t('adminBusiness.engagement.suppressed')}</span> : formatCount(cohort.users ?? 0, lang)}
                    </td>
                    {Array.from({ length: weeks }, (_, k) => {
                      const point = cohort.weeks[k]
                      return (
                        <td key={k} className="py-2 pr-3 text-right tabular-nums text-muted-strong">
                          {point && point.percent !== null ? formatPercent(point.percent, lang) : '—'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
