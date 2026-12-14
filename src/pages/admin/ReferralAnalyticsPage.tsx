import { Award, BadgeCheck, Gift, Percent, ShieldX, Trophy, UserPlus, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  FilterBar,
  LineChart,
  PageHeader,
  Pagination,
  QueryStates,
  Select,
  StatCard,
  Table,
  type TableColumn,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DateRangeInputs, ExportButton, FigureBadge, FigureList, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { formatCount, formatPercent, lastDays, shortDate } from '@/features/admin/business/format'
import { useDateRange } from '@/features/admin/business/hooks'
import { downloadReferralsCsv, useAdminReferrals, useReferralAnalytics, useReferralCampaigns } from '@/features/admin/referrals/queries'
import { REJECTION_REASONS, type AdminReferral, type MaskedPerson, type ReferralAnalyticsReport } from '@/features/admin/referrals/types'
import { formatDay } from '@/features/billing/format'
import { REFERRAL_STATUS_TONES } from '@/features/referrals/format'
import { REFERRAL_STATUSES } from '@/features/referrals/types'

type TopRow = ReferralAnalyticsReport['top_referrers'][number]
type CampaignRow = ReferralAnalyticsReport['by_campaign'][number]

/**
 * Super Admin: platform referral analytics (Phase 17 group C) — registrations, qualified and rewarded referrals, conversion,
 * a daily trend, campaigns, rejection reasons, rewards by type and the top referrers, then the referral list with filters.
 * People appear by masked name only. CSV export needs `analytics.export` and a fresh password.
 */
export function ReferralAnalyticsPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastDays(30))
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const [campaign, setCampaign] = useState('')
  const [page, setPage] = useState(1)
  const report = useReferralAnalytics(dates.applied)
  const campaigns = useReferralCampaigns()
  const filters = { ...dates.applied, status, reason: status === 'rejected' || status === '' ? reason : '', campaign }
  const list = useAdminReferrals({ ...filters, page })
  const reset = (set: (value: string) => void) => (value: string) => {
    set(value)
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-6" data-testid="referral-analytics">
      <PageHeader
        title={t('platformReferrals.analytics.title')}
        description={t('platformReferrals.analytics.description')}
        actions={can('analytics.export') ? <ExportButton testId="export-referrals" onExport={() => downloadReferralsCsv(filters)} /> : null}
      />

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs
          range={dates.range}
          invalid={dates.invalid}
          onChange={(field, value) => {
            dates.change(field, value)
            setPage(1)
          }}
        />
      </FilterBar>

      {report.data ? (
        <ReportContent data={report.data} />
      ) : (
        <QueryStates skeleton="dashboard" isPending={report.isPending} isError={report.isError} error={report.error} onRetry={() => void report.refetch()} />
      )}

      <section aria-labelledby="referral-list-heading" className="flex min-w-0 flex-col gap-3" data-testid="referral-list">
        <h2 id="referral-list-heading" className="text-lg font-semibold text-foreground">
          {t('platformReferrals.analytics.listTitle')}
        </h2>
        <FilterBar label={t('platformReferrals.analytics.listFilters')}>
          <Select label={t('platformReferrals.invite.status')} value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
            <option value="">{t('platformReferrals.allStatuses')}</option>
            {REFERRAL_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`platformReferrals.statuses.${value}`)}
              </option>
            ))}
          </Select>
          <Select label={t('platformReferrals.analytics.reason')} value={reason} disabled={status !== '' && status !== 'rejected'} onChange={(e) => reset(setReason)(e.target.value)}>
            <option value="">{t('platformReferrals.analytics.anyReason')}</option>
            {REJECTION_REASONS.map((value) => (
              <option key={value} value={value}>
                {t(`platformReferrals.reasons.${value}`)}
              </option>
            ))}
          </Select>
          <Select label={t('platformReferrals.analytics.campaign')} value={campaign} onChange={(e) => reset(setCampaign)(e.target.value)}>
            <option value="">{t('platformReferrals.analytics.anyCampaign')}</option>
            {(campaigns.data?.items ?? []).map((c) => (
              <option key={c.uuid} value={c.uuid}>
                {c.name}
              </option>
            ))}
          </Select>
        </FilterBar>
        {list.data ? (
          <ReferralTable
            rows={list.data.items}
            footer={
              <Pagination page={list.data.pagination.page} lastPage={list.data.pagination.last_page} total={list.data.pagination.total} perPage={list.data.pagination.per_page} onChange={setPage} />
            }
          />
        ) : (
          <QueryStates skeleton="table" isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
        )}
      </section>
    </div>
  )
}

function ReportContent({ data }: { data: ReferralAnalyticsReport }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)
  const totals = data.totals
  const reasons = Object.entries(data.rejection_reasons).filter(([, count]) => count > 0)
  const rewardRows = data.rewards.filter((r) => r.count > 0)
  const days = data.by_day.length

  return (
    <>
      <RangeNote range={{ from: data.from, to: data.to, timezone: data.timezone }}>
        <FigureBadge label="actual" />
      </RangeNote>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="referral-totals">
        <StatCard icon={UserPlus} label={t('platformReferrals.analytics.registrations')} value={n(totals.registrations)} footer={t('platformReferrals.analytics.registrationsHint')} />
        <StatCard icon={BadgeCheck} tone="accent" label={t('platformReferrals.analytics.qualified')} value={n(totals.qualified)} />
        <StatCard icon={Award} tone="success" label={t('platformReferrals.analytics.rewarded')} value={n(totals.rewarded)} />
        <StatCard
          icon={Percent}
          tone="warning"
          label={t('platformReferrals.analytics.conversion')}
          value={formatPercent(totals.conversion_percent, lang)}
          footer={t('platformReferrals.analytics.conversionHint')}
        />
        <StatCard icon={Gift} tone="success" label={t('platformReferrals.analytics.rewardsGranted')} value={n(totals.rewards_granted)} />
        <StatCard icon={ShieldX} tone="danger" label={t('platformReferrals.analytics.rejected')} value={n(totals.rejected)} />
      </div>

      <Card>
        <CardBody className="pt-5 sm:pt-6">
          {days === 0 || data.by_day.every((d) => d.registrations === 0 && d.qualified === 0) ? (
            <NotAvailable testId="referral-trend-empty">{t('platformReferrals.analytics.noActivity')}</NotAvailable>
          ) : (
            <LineChart
              title={t('platformReferrals.analytics.byDay')}
              labels={data.by_day.map((d) => shortDate(d.date, lang))}
              series={[
                { name: t('platformReferrals.analytics.registrations'), values: data.by_day.map((d) => d.registrations), tone: 'primary' },
                { name: t('platformReferrals.analytics.qualified'), values: data.by_day.map((d) => d.qualified), tone: 'secondary' },
              ]}
            />
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <TopReferrers rows={data.top_referrers} />
        <ByCampaign rows={data.by_campaign} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card data-testid="rejection-reasons">
          <CardHeader title={t('platformReferrals.analytics.rejectionReasons')} description={t('platformReferrals.analytics.rejectionHint')} />
          <CardBody>
            {reasons.length === 0 ? (
              <NotAvailable>{t('platformReferrals.analytics.noRejections')}</NotAvailable>
            ) : (
              <FigureList items={reasons.map(([key, count]) => [t(`platformReferrals.reasons.${key}`, { defaultValue: key }), n(count)] as [ReactNode, ReactNode])} />
            )}
          </CardBody>
        </Card>
        <Card data-testid="rewards-by-type">
          <CardHeader title={t('platformReferrals.analytics.rewardsByType')} description={t('platformReferrals.analytics.rewardsByTypeHint')} />
          <CardBody>
            {rewardRows.length === 0 ? (
              <NotAvailable>{t('platformReferrals.analytics.noRewards')}</NotAvailable>
            ) : (
              <FigureList
                items={rewardRows.map(
                  (r) =>
                    [
                      <span key="label" className="flex flex-wrap items-center gap-2">
                        <span>{t(`platformReferrals.rewardTypes.${r.type}`)}</span>
                        <Badge tone="neutral">{t(`platformReferrals.rewardStatuses.${r.status}`, { defaultValue: r.status })}</Badge>
                      </span>,
                      n(r.count),
                    ] as [ReactNode, ReactNode],
                )}
              />
            )}
          </CardBody>
        </Card>
      </div>
    </>
  )
}

function TopReferrers({ rows }: { rows: TopRow[] }) {
  const { t, i18n } = useTranslation()
  const n = (value: number) => formatCount(value, i18n.resolvedLanguage)
  const columns: TableColumn<TopRow>[] = [
    { key: 'name', header: t('platformReferrals.analytics.referrer'), cell: (row) => <span className="font-medium text-foreground">{row.user?.name ?? '—'}</span> },
    { key: 'registrations', header: t('platformReferrals.analytics.registrations'), align: 'right', cell: (row) => n(row.registrations) },
    { key: 'qualified', header: t('platformReferrals.analytics.qualified'), align: 'right', cell: (row) => n(row.qualified) },
  ]
  return (
    <section aria-labelledby="top-referrers-heading" className="flex min-w-0 flex-col gap-3" data-testid="top-referrers">
      <h2 id="top-referrers-heading" className="text-lg font-semibold text-foreground">
        {t('platformReferrals.analytics.topReferrers')}
      </h2>
      <Table<TopRow>
        caption={t('platformReferrals.analytics.topReferrers')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.user?.uuid ?? 'unknown'}
        empty={{ icon: Trophy, title: t('platformReferrals.analytics.noReferrers') }}
      />
      <p className="text-xs text-muted">{t('platformReferrals.analytics.maskedNote')}</p>
    </section>
  )
}

function ByCampaign({ rows }: { rows: CampaignRow[] }) {
  const { t, i18n } = useTranslation()
  const n = (value: number) => formatCount(value, i18n.resolvedLanguage)
  const columns: TableColumn<CampaignRow>[] = [
    {
      key: 'campaign',
      header: t('platformReferrals.analytics.campaign'),
      cell: (row) => (row.campaign ? <span className="font-medium text-foreground">{row.campaign.name}</span> : <span className="text-muted-strong">{t('platformReferrals.analytics.noCampaign')}</span>),
    },
    { key: 'registrations', header: t('platformReferrals.analytics.registrations'), align: 'right', cell: (row) => n(row.registrations) },
    { key: 'qualified', header: t('platformReferrals.analytics.qualified'), align: 'right', hideBelow: 'sm', cell: (row) => n(row.qualified) },
    { key: 'rewarded', header: t('platformReferrals.analytics.rewarded'), align: 'right', cell: (row) => n(row.rewarded) },
  ]
  return (
    <section aria-labelledby="by-campaign-heading" className="flex min-w-0 flex-col gap-3" data-testid="by-campaign">
      <h2 id="by-campaign-heading" className="text-lg font-semibold text-foreground">
        {t('platformReferrals.analytics.byCampaign')}
      </h2>
      <Table<CampaignRow>
        caption={t('platformReferrals.analytics.byCampaign')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.campaign?.uuid ?? 'none'}
        empty={{ icon: Users, title: t('platformReferrals.analytics.noCampaignActivity') }}
      />
    </section>
  )
}

function Person({ person }: { person: MaskedPerson | null }) {
  const { t } = useTranslation()
  if (!person) return <span className="text-muted">—</span>
  return (
    <span className="flex flex-col">
      <span className="text-foreground">{person.name}</span>
      {person.role ? <span className="text-xs text-muted">{t(`platformReferrals.roles.${person.role}`)}</span> : null}
    </span>
  )
}

function ReferralTable({ rows, footer }: { rows: AdminReferral[]; footer: ReactNode }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const columns: TableColumn<AdminReferral>[] = [
    {
      key: 'date',
      header: t('platformReferrals.analytics.registered'),
      className: 'whitespace-nowrap',
      cell: (row) => <span className="text-muted-strong">{row.registered_at ? formatDay(row.registered_at, lang) : '—'}</span>,
    },
    { key: 'referrer', header: t('platformReferrals.analytics.referrer'), cell: (row) => <Person person={row.referrer} /> },
    { key: 'referee', header: t('platformReferrals.analytics.referee'), cell: (row) => <Person person={row.referee} /> },
    {
      key: 'status',
      header: t('platformReferrals.invite.status'),
      cell: (row) => (
        <div className="flex min-w-28 flex-col items-start gap-1">
          <Badge tone={REFERRAL_STATUS_TONES[row.status]}>{t(`platformReferrals.statuses.${row.status}`)}</Badge>
          {row.rejection_reason ? <span className="text-xs text-danger-strong">{t(`platformReferrals.reasons.${row.rejection_reason}`, { defaultValue: row.rejection_reason })}</span> : null}
        </div>
      ),
    },
    {
      key: 'campaign',
      header: t('platformReferrals.analytics.campaign'),
      hideBelow: 'md',
      cell: (row) => <span className="text-muted-strong">{row.campaign?.name ?? '—'}</span>,
    },
    {
      key: 'code',
      header: t('platformReferrals.analytics.code'),
      hideBelow: 'lg',
      cell: (row) => <span className="tracking-wider text-muted-strong">{row.code}</span>,
    },
  ]
  return (
    <Table<AdminReferral>
      caption={t('platformReferrals.analytics.listTitle')}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.uuid}
      empty={{ icon: UserPlus, title: t('platformReferrals.analytics.listEmpty') }}
      footer={footer}
    />
  )
}

