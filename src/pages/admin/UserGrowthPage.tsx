import { BadgeCheck, MapPin, TrendingUp, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, BarChart, Card, CardBody, CardHeader, FilterBar, GroupedBarChart, Input, LineChart, PageHeader, QueryStates, Select, StatCard, Table, type TableColumn, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, FigureList, NotAvailable, OnboardingCard, RangeNote } from '@/features/admin/business/components'
import { useDateRange } from '@/features/admin/business/hooks'
import { formatCount, formatPercent, lastDays, monthLabel, shortDate } from '@/features/admin/business/format'
import { downloadAnalyticsCsv, useEngagementReport, useGrowthReport } from '@/features/admin/business/queries'
import { ANALYTICS_ROLES, VERIFICATION_FILTERS, type GrowthReport, type StateRow, type UserFilters } from '@/features/admin/business/types'
import { useDebouncedValue } from '@/features/practice/hooks'

/**
 * Super Admin: user growth (Phase 17, §19; docs/BUSINESS_ANALYTICS.md §2) — registrations by day and role, verified advocates,
 * activation and paid conversion, advocates by state (district is not collected, so it is shown as not available) and
 * onboarding completion. Aggregates only; every figure comes from the server.
 */
export function UserGrowthPage() {
  const filterPanel = useFilterPanel('user-growth-page-filters')
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [role, setRole] = useState('')
  const [verification, setVerification] = useState('')
  const [state, setState] = useState('')
  const [plan, setPlan] = useState('')
  const stateQ = useDebouncedValue(state.trim())
  const planQ = useDebouncedValue(plan.trim())
  const filters: UserFilters = { ...dates.applied, role, state: stateQ, plan: planQ, verification }
  const growth = useGrowthReport(filters)
  const onboarding = useEngagementReport(filters)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-user-growth">
      <PageHeader
        title={t('adminBusiness.growth.title')}
        actions={
          <>
            {filterPanel.button}
            {can('analytics.export') ? <ExportButton testId="export-growth" onExport={() => downloadAnalyticsCsv('growth', filters)} /> : null}
          </>
        }
      />

      {filterPanel.wrap(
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
          <Select label={t('adminBusiness.filters.verification')} value={verification} onChange={(e) => setVerification(e.target.value)}>
            <option value="">{t('adminBusiness.filters.anyVerification')}</option>
            {VERIFICATION_FILTERS.map((value) => (
              <option key={value} value={value}>
                {t(`adminBusiness.verification.${value}`)}
              </option>
            ))}
          </Select>
          <Input label={t('adminBusiness.filters.state')} value={state} maxLength={100} placeholder={t('adminBusiness.filters.statePlaceholder')} onChange={(e) => setState(e.target.value)} />
          <Input label={t('adminBusiness.filters.plan')} value={plan} maxLength={60} placeholder={t('adminBusiness.filters.planPlaceholder')} onChange={(e) => setPlan(e.target.value)} />
        </FilterBar>
      )}

      {growth.data ? (
        <GrowthContent data={growth.data} onboarding={onboarding} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={growth.isPending} isError={growth.isError} error={growth.error} onRetry={() => void growth.refetch()} />
      )}
    </div>
  )
}

function GrowthContent({ data, onboarding }: { data: GrowthReport; onboarding: ReturnType<typeof useEngagementReport> }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)
  const totals = data.totals
  const rate = totals.growth_rate_percent
  const monthly = data.by_day.length > 62

  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="actual" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="growth-totals">
        <StatCard
          icon={Users}
          label={t('adminBusiness.growth.registered')}
          value={n(totals.registered)}
          footer={t('adminBusiness.growth.registeredSplit', { advocates: n(totals.advocates), clients: n(totals.clients) })}
        />
        <StatCard
          icon={UserPlus}
          tone="accent"
          label={t('adminBusiness.growth.newRegistrations')}
          value={n(totals.new_registrations)}
          footer={
            <>
              {rate === null ? null : (
                <Badge tone={rate >= 0 ? 'success' : 'danger'} data-testid="growth-rate">
                  {rate > 0 ? '+' : ''}
                  {formatPercent(rate, lang)}
                </Badge>
              )}
              <span>{t('adminBusiness.growth.previousPeriod', { value: n(totals.previous_period_registrations) })}</span>
            </>
          }
        />
        <StatCard icon={BadgeCheck} tone="success" label={t('adminBusiness.growth.verifiedAdvocates')} value={n(totals.verified_advocates)} footer={t('adminBusiness.growth.verifiedNow')} />
        <StatCard
          icon={TrendingUp}
          tone="warning"
          label={t('adminBusiness.growth.activation')}
          value={formatPercent(data.conversion.activation_rate_percent, lang)}
          footer={t('adminBusiness.growth.activatedOf', { activated: n(data.conversion.activated), registered: n(data.conversion.registered) })}
        />
      </div>

      <Card>
        <CardBody className="pt-5 sm:pt-6">
          {totals.new_registrations === 0 ? (
            <NotAvailable testId="growth-empty">{t('adminBusiness.growth.noRegistrations')}</NotAvailable>
          ) : monthly ? (
            <GroupedBarChart
              title={t('adminBusiness.growth.trendMonthly')}
              labels={data.by_month.map((m) => monthLabel(m.month, lang))}
              series={[
                { name: t('adminBusiness.roles.advocate'), values: data.by_month.map((m) => m.advocates), tone: 'primary' },
                { name: t('adminBusiness.roles.client'), values: data.by_month.map((m) => m.clients), tone: 'secondary' },
              ]}
            />
          ) : (
            <LineChart
              title={t('adminBusiness.growth.trendDaily')}
              labels={data.by_day.map((d) => shortDate(d.date, lang))}
              series={[
                { name: t('adminBusiness.roles.advocate'), values: data.by_day.map((d) => d.advocates), tone: 'primary' },
                { name: t('adminBusiness.roles.client'), values: data.by_day.map((d) => d.clients), tone: 'secondary' },
              ]}
            />
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('adminBusiness.growth.byRole')} />
          <CardBody>
            <BarChart
              title={t('adminBusiness.growth.byRole')}
              hideTitle
              data={[
                { label: t('adminBusiness.roles.advocate'), value: totals.new_advocates, tone: 'primary' },
                { label: t('adminBusiness.roles.client'), value: totals.new_clients, tone: 'secondary' },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('adminBusiness.growth.conversion')} />
          <CardBody>
            <FigureList
              testId="growth-conversion"
              items={[
                [t('adminBusiness.growth.registeredInRange'), n(data.conversion.registered)],
                [t('adminBusiness.growth.activated'), n(data.conversion.activated)],
                [t('adminBusiness.growth.activation'), formatPercent(data.conversion.activation_rate_percent, lang)],
                [t('adminBusiness.growth.advocatesRegistered'), n(data.conversion.advocates_registered)],
                [t('adminBusiness.growth.advocatesPaid'), n(data.conversion.advocates_paid)],
                [t('adminBusiness.growth.paidConversion'), formatPercent(data.conversion.paid_conversion_rate_percent, lang)],
              ]}
            />
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <StateCard data={data} />
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title={t('adminBusiness.growth.byDistrict')} />
            <CardBody>
              <NotAvailable testId="district-unavailable">{t('adminBusiness.growth.districtUnavailable')}</NotAvailable>
            </CardBody>
          </Card>
          <OnboardingCard query={onboarding} />
        </div>
      </div>
    </>
  )
}

function StateCard({ data }: { data: GrowthReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)
  const byState = data.by_state
  const columns: TableColumn<StateRow>[] = [
    {
      key: 'state',
      header: t('adminBusiness.growth.state'),
      cell: (row) =>
        row.key === 'other' ? (
          <span className="text-muted-strong">{t('adminBusiness.growth.otherStates', { groups: row.merged_groups ?? 0 })}</span>
        ) : (
          <span className="font-medium text-foreground">{row.state ?? row.key}</span>
        ),
    },
    { key: 'advocates', header: t('adminBusiness.growth.advocates'), align: 'right', cell: (row) => n(row.advocates) },
    { key: 'new', header: t('adminBusiness.growth.newInRange'), align: 'right', cell: (row) => (row.new_in_range === null ? '—' : n(row.new_in_range)) },
  ]
  return (
    <section aria-labelledby="growth-state-heading" className="flex min-w-0 flex-col gap-3" data-testid="growth-states">
      <h2 id="growth-state-heading" className="text-lg font-semibold text-foreground">
        {t('adminBusiness.growth.byState')}
      </h2>
      {byState.status === 'unavailable' ? (
        <NotAvailable>{t('adminBusiness.growth.statesAdvocatesOnly')}</NotAvailable>
      ) : (
        <>
          <Table<StateRow>
            caption={t('adminBusiness.growth.byState')}
            columns={columns}
            rows={byState.items}
            rowKey={(row) => row.key}
            empty={{ icon: MapPin, title: t('adminBusiness.growth.noStates') }}
          />
          <p className="text-xs text-muted-strong">
            {t('adminBusiness.growth.stateNote', { notGiven: n(byState.not_given), min: byState.min_group_size })}
          </p>
        </>
      )}
    </section>
  )
}
