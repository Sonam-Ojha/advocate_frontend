import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  BadgeCheck,
  Bot,
  Briefcase,
  CalendarDays,
  ChartPie,
  CircleDollarSign,
  CreditCard,
  Gift,
  IndianRupee,
  LifeBuoy,
  ListChecks,
  LogIn,
  MapPin,
  RefreshCw,
  Scale,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BarChart, Button, Card, CardBody, DonutChart, FilterBar, IconTile, Input, LineChart, PageHeader, QueryStates, SegmentedControl, StatCard, type Tone } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { queryString } from '@/features/admin/queries'
import { formatMoney } from '@/features/billing/format'
import { formatDateTime, intlLocale } from '@/features/dashboard/format'
import { apiRequest } from '@/lib/api/client'
import { cn } from '@/lib/cn'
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

/** One value per platform day. */
type Series = { date: string; value: number }[]
type Named = { name: string; count: number }[]

interface DashboardPayload {
  range: { from: string; to: string; timezone: string }
  generated_at: string
  currency: string
  sections: {
    people?: { advocate?: PeopleCounts; client?: PeopleCounts; registrations: Partial<Record<'advocate' | 'client', Series>>; sign_ins: Series }
    locations?: { with_location: number; states: Named; cities: Named }
    usage?: Record<'cases' | 'hearings' | 'tasks', { in_range: number; series: Series }>
    verification?: { submitted: number; needs_info: number; approved_in_range: number }
    support?: { open: number; waiting_for_user: number; created_in_range: number }
    billing?: {
      active: number
      trial: number
      complimentary: number
      payments_in_range: number
      revenue_minor_in_range: number
      failed_payments_in_range: number
      revenue: Series
      plans: Named
    }
    ai?: { requests: number; failed: number; tokens: number; users: number; cost_usd: number; series: { requests: Series; cost_usd: Series } }
  }
}

/** Cards lift a little and gain a deeper shadow on hover. */
const LIFT = 'transition duration-200 hover:-translate-y-0.5 hover:shadow-raised motion-reduce:transition-none motion-reduce:hover:translate-y-0'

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
 * Super Admin dashboard (Phase 16): platform figures and daily charts from the server for a date range — people,
 * sign-ins, app usage, revenue, plans, AI, queues and locations. Each block appears only when the admin's role may view that module. No sample data.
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
  const money = (minor: number) => formatMoney(Math.round(minor), data?.currency ?? 'INR', language)
  const usd = (value: number) => new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency: 'USD', maximumFractionDigits: value > 0 && value < 1 ? 4 : 2 }).format(value)
  const labels = (series: Series) => series.map((day) => shortDay(day.date, language))
  const values = (series: Series) => series.map((day) => day.value)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-dashboard">
      <PageHeader
        title={t('adminDashboard.title')}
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
            <Section id="dash-people" title={t('adminDashboard.sections.people')}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {s.people.advocate ? (
                  <>
                    <Figure label={t('adminDashboard.advocates')} value={number(s.people.advocate.total)} icon={Scale} to={can('advocates.view') ? paths.admin.advocates : undefined} foot={t('adminDashboard.activeSuspended', { active: number(s.people.advocate.active), suspended: number(s.people.advocate.suspended) })} />
                    <Figure label={t('adminDashboard.newAdvocates')} value={number(s.people.advocate.new_in_range)} icon={UserPlus} tone="success" foot={t('adminDashboard.signedIn', { count: s.people.advocate.signed_in_in_range })} />
                    <Figure label={t('adminDashboard.verifiedAdvocates')} value={number(s.people.advocate.verified ?? 0)} icon={BadgeCheck} tone="accent" />
                  </>
                ) : null}
                {s.people.client ? (
                  <Figure label={t('adminDashboard.clients')} value={number(s.people.client.total)} icon={Users} tone="warning" to={can('clients.view') ? paths.admin.clients : undefined} foot={t('adminDashboard.newInRange', { count: s.people.client.new_in_range })} />
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <ChartCard icon={UserPlus} title={t('adminDashboard.registrations')} description={t('adminDashboard.registrationsHelp')}>
                  <LineChart
                    area
                    hideTitle
                    title={t('adminDashboard.registrations')}
                    labels={labels(s.people.registrations.advocate ?? s.people.registrations.client ?? [])}
                    series={[
                      ...(s.people.registrations.advocate ? [{ name: t('adminDashboard.advocates'), values: values(s.people.registrations.advocate) }] : []),
                      ...(s.people.registrations.client ? [{ name: t('adminDashboard.clients'), values: values(s.people.registrations.client), tone: 'warning' as const }] : []),
                    ]}
                  />
                </ChartCard>
                <ChartCard icon={LogIn} tone="success" title={t('adminDashboard.signIns')} description={t('adminDashboard.signInsHelp')}>
                  <LineChart area hideTitle title={t('adminDashboard.signIns')} labels={labels(s.people.sign_ins)} series={[{ name: t('adminDashboard.signIns'), values: values(s.people.sign_ins), tone: 'success' }]} />
                </ChartCard>
              </div>
            </Section>
          ) : null}

          {s.usage ? (
            <Section id="dash-usage" title={t('adminDashboard.sections.usage')}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Figure label={t('adminDashboard.cases')} value={number(s.usage.cases.in_range)} icon={Briefcase} foot={t('adminDashboard.createdInRange')} />
                <Figure label={t('adminDashboard.hearings')} value={number(s.usage.hearings.in_range)} icon={CalendarDays} tone="accent" foot={t('adminDashboard.createdInRange')} />
                <Figure label={t('adminDashboard.tasks')} value={number(s.usage.tasks.in_range)} icon={ListChecks} tone="success" foot={t('adminDashboard.createdInRange')} />
              </div>
              <ChartCard icon={Activity} title={t('adminDashboard.usageChart')} description={t('adminDashboard.usageHelp')}>
                <LineChart
                  hideTitle
                  title={t('adminDashboard.usageChart')}
                  labels={labels(s.usage.cases.series)}
                  series={[
                    { name: t('adminDashboard.cases'), values: values(s.usage.cases.series) },
                    { name: t('adminDashboard.hearings'), values: values(s.usage.hearings.series), tone: 'accent' },
                    { name: t('adminDashboard.tasks'), values: values(s.usage.tasks.series), tone: 'success' },
                  ]}
                />
              </ChartCard>
            </Section>
          ) : null}

          {s.billing || s.ai ? (
            <Section id="dash-business" title={t('adminDashboard.sections.business')}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {s.billing ? (
                  <>
                    <Figure label={t('adminDashboard.revenue')} value={money(s.billing.revenue_minor_in_range)} icon={IndianRupee} tone="success" foot={t('adminDashboard.payments', { count: s.billing.payments_in_range, failed: s.billing.failed_payments_in_range })} />
                    <Figure label={t('adminDashboard.paidSubscriptions')} value={number(s.billing.active)} icon={CreditCard} to={paths.admin.billing()} foot={t('adminDashboard.trials', { count: s.billing.trial })} />
                    <Figure label={t('adminDashboard.complimentary')} value={number(s.billing.complimentary)} icon={Gift} tone="accent" to={paths.admin.complimentary} />
                  </>
                ) : null}
                {s.ai ? (
                  <Figure label={t('adminDashboard.aiRequests')} value={number(s.ai.requests)} icon={Bot} tone="warning" to={paths.admin.aiUsage} foot={t('adminDashboard.aiFoot', { users: number(s.ai.users), failed: number(s.ai.failed), tokens: number(s.ai.tokens) })} />
                ) : null}
              </div>
              {s.billing ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                  <ChartCard icon={IndianRupee} tone="success" title={t('adminDashboard.revenueChart')} description={t('adminDashboard.revenueHelp')} className="xl:col-span-2">
                    <LineChart area hideTitle title={t('adminDashboard.revenueChart')} format={money} labels={labels(s.billing.revenue)} series={[{ name: t('adminDashboard.revenue'), values: values(s.billing.revenue), tone: 'success' }]} />
                  </ChartCard>
                  <ChartCard icon={ChartPie} title={t('adminDashboard.plansChart')} description={t('adminDashboard.plansHelp')}>
                    <DonutChart hideTitle title={t('adminDashboard.plansChart')} data={s.billing.plans.map((row) => ({ label: row.name, value: row.count }))} />
                  </ChartCard>
                </div>
              ) : null}
              {s.ai ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <ChartCard icon={Bot} tone="warning" title={t('adminDashboard.aiChart')} description={t('adminDashboard.aiChartHelp')}>
                    <LineChart area hideTitle title={t('adminDashboard.aiChart')} labels={labels(s.ai.series.requests)} series={[{ name: t('adminDashboard.aiRequests'), values: values(s.ai.series.requests), tone: 'warning' }]} />
                  </ChartCard>
                  <ChartCard icon={CircleDollarSign} tone="danger" title={t('adminDashboard.aiCost')} description={t('adminDashboard.aiCostHelp', { total: usd(s.ai.cost_usd) })}>
                    <LineChart area hideTitle title={t('adminDashboard.aiCost')} format={usd} labels={labels(s.ai.series.cost_usd)} series={[{ name: t('adminDashboard.aiCost'), values: values(s.ai.series.cost_usd), tone: 'danger' }]} />
                  </ChartCard>
                </div>
              ) : null}
            </Section>
          ) : null}

          {s.verification || s.support ? (
            <Section id="dash-queues" title={t('adminDashboard.sections.queues')}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {s.verification ? (
                  <Figure label={t('adminDashboard.pendingVerification')} value={number(s.verification.submitted)} icon={BadgeCheck} tone="warning" to={paths.admin.verification} foot={t('adminDashboard.needsInfo', { count: s.verification.needs_info })} />
                ) : null}
                {s.support ? (
                  <Figure label={t('adminDashboard.openTickets')} value={number(s.support.open)} icon={LifeBuoy} tone="primary" to={paths.admin.support} foot={t('adminDashboard.waitingForUser', { count: s.support.waiting_for_user })} />
                ) : null}
              </div>
            </Section>
          ) : null}

          {s.locations ? (
            <Section id="dash-locations" title={t('adminDashboard.sections.locations')} description={t('adminDashboard.locationsHelp', { count: s.locations.with_location })}>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <ChartCard icon={MapPin} title={t('adminDashboard.byState')}>
                  <BarChart hideTitle title={t('adminDashboard.byState')} data={s.locations.states.map((row) => ({ label: row.name, value: row.count }))} />
                </ChartCard>
                <ChartCard icon={MapPin} tone="accent" title={t('adminDashboard.byCity')}>
                  <BarChart hideTitle title={t('adminDashboard.byCity')} data={s.locations.cities.map((row) => ({ label: row.name, value: row.count, tone: 'accent' as const }))} />
                </ChartCard>
              </div>
            </Section>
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

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div>
        <h2 id={id} className="text-lg font-semibold text-foreground">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function ChartCard({ icon, tone = 'primary', title, description, className, children }: { icon: LucideIcon; tone?: Tone; title: string; description?: string; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('flex min-w-0 flex-col gap-4 p-5', LIFT, className)}>
      <div className="flex items-start gap-3">
        <IconTile icon={icon} tone={tone} />
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          {description ? <p className="text-xs text-muted">{description}</p> : null}
        </div>
      </div>
      {children}
    </Card>
  )
}

function Figure({ label, value, icon, tone, foot, to }: { label: string; value: string; icon: LucideIcon; tone?: Tone; foot?: string; to?: string }) {
  const { t } = useTranslation()
  return (
    <StatCard
      className={LIFT}
      label={label}
      value={value}
      icon={icon}
      tone={tone}
      footer={
        foot || to ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted">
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
