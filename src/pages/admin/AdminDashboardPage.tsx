import { useQuery } from '@tanstack/react-query'
import {
  BadgeCheck,
  Bot,
  CreditCard,
  Flag,
  Gift,
  LifeBuoy,
  MessageSquareText,
  RefreshCw,
  Scale,
  UserPlus,
  Users,
  UserX,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BarChart, Button, Card, CardBody, CardHeader, FilterBar, Input, LineChart, PageHeader, QueryStates, SegmentedControl, StatCard, type Tone } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { queryString } from '@/features/admin/queries'
import { formatMoney } from '@/features/billing/format'
import { formatDateTime, intlLocale } from '@/features/dashboard/format'
import { apiRequest } from '@/lib/api/client'
import { paths } from '@/routes/paths'

interface PeopleCounts {
  total: number
  active: number
  suspended: number
  deactivated: number
  new_in_range: number
  signed_in_in_range: number
  verified?: number
}

interface DashboardPayload {
  range: { from: string; to: string; timezone: string }
  generated_at: string
  currency: string
  sections: {
    people?: { advocate?: PeopleCounts; client?: PeopleCounts; registrations: Partial<Record<'advocate' | 'client', { date: string; count: number }[]>> }
    locations?: { with_location: number; states: { name: string; count: number }[]; cities: { name: string; count: number }[] }
    verification?: { submitted: number; needs_info: number; approved_in_range: number }
    deletion?: { pending: number }
    support?: { open: number; waiting_for_user: number; created_in_range: number }
    feedback?: { new: number; created_in_range: number }
    moderation?: { open_reports: number; reports_in_range: number }
    billing?: { active: number; trial: number; complimentary: number; payments_in_range: number; revenue_minor_in_range: number; failed_payments_in_range: number }
    ai?: { requests: number; failed: number; tokens: number; users: number }
  }
}

const RANGES = ['7', '30', '90', 'custom'] as const
type RangeKey = (typeof RANGES)[number]

/** `YYYY-MM-DD` of today minus `days`, as a local calendar date (never through UTC). */
function dayOffset(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Short label for a `YYYY-MM-DD` day (built from its parts, so no time-zone shift). */
function shortDay(value: string, language: string | undefined): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))
}

/**
 * Super Admin dashboard (Phase 16): platform figures from the server for a date range — people, verification, support,
 * moderation, billing and AI. Each block appears only when the admin's role may view that module. No sample data.
 */
export function AdminDashboardPage() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { can } = useAdminAccess()
  const [range, setRange] = useState<RangeKey>('30')
  const [from, setFrom] = useState(dayOffset(29))
  const [to, setTo] = useState(dayOffset(0))
  const params = range === 'custom' ? { from, to } : { from: dayOffset(Number(range) - 1), to: dayOffset(0) }
  const query = useQuery({
    queryKey: ['admin-console', 'dashboard', params],
    queryFn: () => apiRequest<DashboardPayload>(`/admin/dashboard${queryString(params)}`),
    enabled: range !== 'custom' || (Boolean(from) && Boolean(to) && from <= to),
  })
  const number = (value: number) => new Intl.NumberFormat(intlLocale(language)).format(value)
  const data = query.data
  const s = data?.sections

  return (
    <div className="flex flex-col gap-6" data-testid="admin-dashboard">
      <PageHeader
        title={t('adminDashboard.title')}
        description={t('adminDashboard.description')}
        actions={
          <Button variant="secondary" icon={RefreshCw} loading={query.isFetching && !query.isPending} onClick={() => void query.refetch()}>
            {t('adminDashboard.refresh')}
          </Button>
        }
      />
      <FilterBar label={t('adminDashboard.range')}>
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:w-96">
          <span className="text-sm font-medium text-foreground">{t('adminDashboard.range')}</span>
          <SegmentedControl<RangeKey> label={t('adminDashboard.range')} value={range} onChange={setRange} options={RANGES.map((value) => ({ value, label: t(`adminDashboard.ranges.${value}`) }))} />
        </div>
        {range === 'custom' ? (
          <>
            <Input label={t('adminConsole.from')} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <Input label={t('adminConsole.to')} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </>
        ) : null}
      </FilterBar>

      {!data || !s ? (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <p className="text-xs text-muted" aria-live="polite">
            {t('adminDashboard.rangeNote', { from: shortDay(data.range.from, language), to: shortDay(data.range.to, language), time: formatDateTime(data.generated_at, language) })}
          </p>

          {s.people ? (
            <section aria-labelledby="dash-people" className="flex flex-col gap-4">
              <h2 id="dash-people" className="text-lg font-semibold text-foreground">
                {t('adminDashboard.sections.people')}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {s.people.advocate ? (
                  <>
                    <Figure label={t('adminDashboard.advocates')} value={number(s.people.advocate.total)} icon={Scale} to={can('advocates.view') ? paths.admin.advocates : undefined} foot={t('adminDashboard.activeSuspended', { active: number(s.people.advocate.active), suspended: number(s.people.advocate.suspended) })} />
                    <Figure label={t('adminDashboard.newAdvocates')} value={number(s.people.advocate.new_in_range)} icon={UserPlus} tone="success" foot={t('adminDashboard.signedIn', { count: s.people.advocate.signed_in_in_range })} />
                    <Figure label={t('adminDashboard.verifiedAdvocates')} value={number(s.people.advocate.verified ?? 0)} icon={BadgeCheck} tone="accent" />
                  </>
                ) : null}
                {s.people.client ? (
                  <Figure label={t('adminDashboard.clients')} value={number(s.people.client.total)} icon={Users} to={can('clients.view') ? paths.admin.clients : undefined} foot={t('adminDashboard.newInRange', { count: s.people.client.new_in_range })} />
                ) : null}
              </div>
              <Card>
                <CardHeader title={t('adminDashboard.registrations')} description={t('adminDashboard.registrationsHelp')} />
                <CardBody>
                  <LineChart
                    hideTitle
                    title={t('adminDashboard.registrations')}
                    labels={(s.people.registrations.advocate ?? s.people.registrations.client ?? []).map((day) => shortDay(day.date, language))}
                    series={[
                      ...(s.people.registrations.advocate ? [{ name: t('adminDashboard.advocates'), values: s.people.registrations.advocate.map((day) => day.count) }] : []),
                      ...(s.people.registrations.client ? [{ name: t('adminDashboard.clients'), values: s.people.registrations.client.map((day) => day.count), tone: 'accent' as const }] : []),
                    ]}
                  />
                </CardBody>
              </Card>
            </section>
          ) : null}

          {s.locations ? (
            <section aria-labelledby="dash-locations" className="flex flex-col gap-4">
              <h2 id="dash-locations" className="text-lg font-semibold text-foreground">
                {t('adminDashboard.sections.locations')}
              </h2>
              <p className="-mt-2 text-sm text-muted">{t('adminDashboard.locationsHelp', { count: s.locations.with_location })}</p>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader title={t('adminDashboard.byState')} />
                  <CardBody>
                    <BarChart hideTitle title={t('adminDashboard.byState')} data={s.locations.states.map((row) => ({ label: row.name, value: row.count }))} />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title={t('adminDashboard.byCity')} />
                  <CardBody>
                    <BarChart hideTitle title={t('adminDashboard.byCity')} data={s.locations.cities.map((row) => ({ label: row.name, value: row.count, tone: 'accent' as const }))} />
                  </CardBody>
                </Card>
              </div>
            </section>
          ) : null}

          {s.verification || s.deletion || s.support || s.feedback || s.moderation ? (
            <section aria-labelledby="dash-queues" className="flex flex-col gap-4">
              <h2 id="dash-queues" className="text-lg font-semibold text-foreground">
                {t('adminDashboard.sections.queues')}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {s.verification ? (
                  <Figure label={t('adminDashboard.pendingVerification')} value={number(s.verification.submitted)} icon={BadgeCheck} tone="warning" to={paths.admin.verification} foot={t('adminDashboard.needsInfo', { count: s.verification.needs_info })} />
                ) : null}
                {s.deletion ? <Figure label={t('adminDashboard.pendingDeletion')} value={number(s.deletion.pending)} icon={UserX} tone="danger" to={paths.admin.deletionRequests} /> : null}
                {s.support ? (
                  <Figure label={t('adminDashboard.openTickets')} value={number(s.support.open)} icon={LifeBuoy} tone="primary" to={paths.admin.support} foot={t('adminDashboard.waitingForUser', { count: s.support.waiting_for_user })} />
                ) : null}
                {s.feedback ? <Figure label={t('adminDashboard.newFeedback')} value={number(s.feedback.new)} icon={MessageSquareText} tone="accent" to={paths.admin.feedback} foot={t('adminDashboard.newInRange', { count: s.feedback.created_in_range })} /> : null}
                {s.moderation ? <Figure label={t('adminDashboard.openReports')} value={number(s.moderation.open_reports)} icon={Flag} tone="warning" to={paths.admin.moderation()} foot={t('adminDashboard.newInRange', { count: s.moderation.reports_in_range })} /> : null}
              </div>
            </section>
          ) : null}

          {s.billing || s.ai ? (
            <section aria-labelledby="dash-business" className="flex flex-col gap-4">
              <h2 id="dash-business" className="text-lg font-semibold text-foreground">
                {t('adminDashboard.sections.business')}
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {s.billing ? (
                  <>
                    <Figure label={t('adminDashboard.paidSubscriptions')} value={number(s.billing.active)} icon={CreditCard} to={paths.admin.billing()} foot={t('adminDashboard.trials', { count: s.billing.trial })} />
                    <Figure label={t('adminDashboard.complimentary')} value={number(s.billing.complimentary)} icon={Gift} tone="accent" to={paths.admin.complimentary} />
                    <Figure
                      label={t('adminDashboard.revenue')}
                      value={formatMoney(s.billing.revenue_minor_in_range, data.currency, language)}
                      icon={CreditCard}
                      tone="success"
                      foot={t('adminDashboard.payments', { count: s.billing.payments_in_range, failed: s.billing.failed_payments_in_range })}
                    />
                  </>
                ) : null}
                {s.ai ? (
                  <Figure
                    label={t('adminDashboard.aiRequests')}
                    value={number(s.ai.requests)}
                    icon={Bot}
                    to={paths.admin.aiUsage}
                    foot={t('adminDashboard.aiFoot', { users: number(s.ai.users), failed: number(s.ai.failed), tokens: number(s.ai.tokens) })}
                  />
                ) : null}
              </div>
            </section>
          ) : null}

          {Object.keys(s).length === 0 ? (
            <Card>
              <CardBody>
                <p className="text-sm text-muted">{t('adminDashboard.nothing')}</p>
              </CardBody>
            </Card>
          ) : null}
        </>
      )}
    </div>
  )
}

function Figure({ label, value, icon, tone, foot, to }: { label: string; value: string; icon: LucideIcon; tone?: Tone; foot?: string; to?: string }) {
  const { t } = useTranslation()
  return (
    <StatCard
      label={label}
      value={value}
      icon={icon}
      tone={tone}
      footer={
        foot || to ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            {foot ? <span>{foot}</span> : <span />}
            {to ? (
              <Link to={to} className="font-medium text-primary hover:underline">
                {t('adminDashboard.open')}
                <span className="sr-only">: {label}</span>
              </Link>
            ) : null}
          </div>
        ) : undefined
      }
    />
  )
}
