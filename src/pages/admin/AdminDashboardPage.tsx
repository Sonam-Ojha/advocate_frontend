import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Bot,
  ChartPie,
  CircleDollarSign,
  IndianRupee,
  Layers,
  LifeBuoy,
  LogIn,
  RefreshCw,
  Scale,
  ShieldCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button, Card, DonutChart, IconTile, Input, LineChart, PageHeader, QueryStates, SegmentedControl, Sparkline, type ChartTone, type Tone } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { queryString } from '@/features/admin/queries'
import { formatMoney } from '@/features/billing/format'
import { intlLocale } from '@/features/dashboard/format'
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

/** Figure cards take the chart tone matching their icon tile. */
const CHART_TONE: Record<Tone, ChartTone> = { neutral: 'muted', primary: 'primary', success: 'success', warning: 'warning', danger: 'danger', accent: 'accent' }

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

interface Kpi {
  key: string
  label: string
  value: string
  caption?: string
  icon: LucideIcon
  tone: Tone
  trend?: number[]
  to?: string
}

/**
 * Super Admin dashboard (Phase 16): platform figures and daily charts from the server for a date range — people,
 * sign-ins, app usage, revenue, plans, AI and queues. Each block appears only when the admin's role may view that module. No sample data.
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
  const d = 'adminDashboard'

  const people = s?.people
  const advocate = people?.advocate
  const client = people?.client
  const kpis: Kpi[] = []
  if (advocate) {
    kpis.push({ key: 'advocates', label: t(`${d}.advocates`), value: number(advocate.total), caption: t(`${d}.newCount`, { count: advocate.new_in_range }), icon: Scale, tone: 'primary', trend: people?.registrations.advocate && values(people.registrations.advocate), to: can('advocates.view') ? paths.admin.advocates : undefined })
  }
  if (client) {
    kpis.push({ key: 'clients', label: t(`${d}.clients`), value: number(client.total), caption: t(`${d}.newCount`, { count: client.new_in_range }), icon: Users, tone: 'warning', trend: people?.registrations.client && values(people.registrations.client), to: can('clients.view') ? paths.admin.clients : undefined })
  }
  if (s?.billing) {
    kpis.push({ key: 'revenue', label: t(`${d}.revenue`), value: money(s.billing.revenue_minor_in_range), caption: t(`${d}.paymentsShort`, { count: s.billing.payments_in_range }), icon: IndianRupee, tone: 'success', trend: values(s.billing.revenue), to: paths.admin.billing() })
  }
  if (s?.ai) {
    kpis.push({ key: 'ai', label: t(`${d}.aiRequests`), value: number(s.ai.requests), caption: t(`${d}.aiUsers`, { count: s.ai.users }), icon: Bot, tone: 'accent', trend: values(s.ai.series.requests), to: paths.admin.aiUsage })
  }
  if (people && kpis.length < 4) {
    kpis.push({ key: 'signins', label: t(`${d}.activeUsers`), value: number((advocate?.signed_in_in_range ?? 0) + (client?.signed_in_in_range ?? 0)), icon: LogIn, tone: 'success', trend: values(people.sign_ins) })
  }

  const status = advocate || client
    ? [
        { label: t(`${d}.active`), value: (advocate?.active ?? 0) + (client?.active ?? 0), tone: 'success' as const },
        { label: t(`${d}.suspended`), value: (advocate?.suspended ?? 0) + (client?.suspended ?? 0), tone: 'warning' as const },
        { label: t(`${d}.deactivated`), value: (advocate?.deactivated ?? 0) + (client?.deactivated ?? 0), tone: 'muted' as const },
      ]
    : null

  return (
    <div className="flex flex-col gap-6" data-testid="admin-dashboard">
      <PageHeader
        title={t(`${d}.title`)}
        description={t(`${d}.subtitle`)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<RangeKey> className="w-[28rem] max-w-full" label={t(`${d}.range`)} value={range} onChange={setRange} options={RANGES.map((value) => ({ value, label: t(`${d}.ranges.${value}`) }))} />
            <Button variant="secondary" icon={RefreshCw} loading={query.isFetching && !query.isPending} onClick={() => void query.refetch()}>
              {t(`${d}.refresh`)}
            </Button>
          </div>
        }
      />
      {range === 'custom' ? (
        <div className="grid max-w-xl grid-cols-2 gap-3">
          <Input label={t('adminConsole.from')} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <Input label={t('adminConsole.to')} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </div>
      ) : null}

      {!data || !s ? (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          {kpis.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((kpi) => (
                <KpiCard key={kpi.key} kpi={kpi} />
              ))}
            </div>
          ) : null}

          {s.verification || s.support ? (
            <Section id="dash-queues" title={t(`${d}.sections.queues`)}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {s.verification ? (
                  <QueueCard label={t(`${d}.pendingVerification`)} value={number(s.verification.submitted)} caption={t(`${d}.needsInfo`, { count: s.verification.needs_info })} icon={BadgeCheck} tone="warning" to={paths.admin.verification} />
                ) : null}
                {s.support ? (
                  <QueueCard label={t(`${d}.openTickets`)} value={number(s.support.open)} caption={t(`${d}.waitingForUser`, { count: s.support.waiting_for_user })} icon={LifeBuoy} tone="primary" to={paths.admin.support} />
                ) : null}
              </div>
            </Section>
          ) : null}

          {people ? (
            <Section id="dash-people" title={t(`${d}.sections.people`)}>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard icon={UserPlus} title={t(`${d}.registrations`)} className="xl:col-span-2">
                  <LineChart
                    area
                    hideTitle
                    height={240}
                    title={t(`${d}.registrations`)}
                    labels={labels(people.registrations.advocate ?? people.registrations.client ?? [])}
                    series={[
                      ...(people.registrations.advocate ? [{ name: t(`${d}.advocates`), values: values(people.registrations.advocate) }] : []),
                      ...(people.registrations.client ? [{ name: t(`${d}.clients`), values: values(people.registrations.client), tone: 'warning' as const }] : []),
                    ]}
                  />
                </ChartCard>
                {status ? (
                  <ChartCard icon={ChartPie} tone="success" title={t(`${d}.statusChart`)}>
                    <DonutChart hideTitle title={t(`${d}.statusChart`)} centerLabel={t(`${d}.accounts`)} data={status} />
                  </ChartCard>
                ) : null}
                <ChartCard icon={LogIn} tone="success" title={t(`${d}.signIns`)} className={advocate ? 'xl:col-span-2' : 'xl:col-span-3'}>
                  <LineChart area hideTitle height={240} title={t(`${d}.signIns`)} labels={labels(people.sign_ins)} series={[{ name: t(`${d}.signIns`), values: values(people.sign_ins), tone: 'success' }]} />
                </ChartCard>
                {advocate ? (
                  <ChartCard icon={ShieldCheck} tone="accent" title={t(`${d}.verificationChart`)}>
                    <DonutChart
                      hideTitle
                      title={t(`${d}.verificationChart`)}
                      centerLabel={t(`${d}.advocates`)}
                      data={[
                        { label: t(`${d}.verified`), value: advocate.verified ?? 0, tone: 'accent' },
                        { label: t(`${d}.notVerified`), value: Math.max(0, advocate.total - (advocate.verified ?? 0)), tone: 'muted' },
                      ]}
                    />
                  </ChartCard>
                ) : null}
              </div>
            </Section>
          ) : null}

          {s.usage ? (
            <Section id="dash-usage" title={t(`${d}.sections.usage`)}>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard icon={Activity} title={t(`${d}.usageChart`)} className="xl:col-span-2">
                  <LineChart
                    hideTitle
                    height={240}
                    title={t(`${d}.usageChart`)}
                    labels={labels(s.usage.cases.series)}
                    series={[
                      { name: t(`${d}.cases`), values: values(s.usage.cases.series) },
                      { name: t(`${d}.hearings`), values: values(s.usage.hearings.series), tone: 'accent' },
                      { name: t(`${d}.tasks`), values: values(s.usage.tasks.series), tone: 'success' },
                    ]}
                  />
                </ChartCard>
                <ChartCard icon={ChartPie} tone="accent" title={t(`${d}.activityMix`)}>
                  <DonutChart
                    hideTitle
                    title={t(`${d}.activityMix`)}
                    data={[
                      { label: t(`${d}.cases`), value: s.usage.cases.in_range, tone: 'primary' },
                      { label: t(`${d}.hearings`), value: s.usage.hearings.in_range, tone: 'accent' },
                      { label: t(`${d}.tasks`), value: s.usage.tasks.in_range, tone: 'success' },
                    ]}
                  />
                </ChartCard>
              </div>
            </Section>
          ) : null}

          {s.billing || s.ai ? (
            <Section id="dash-business" title={t(`${d}.sections.business`)}>
              {s.billing ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                  <ChartCard icon={IndianRupee} tone="success" title={t(`${d}.revenueChart`)} className="xl:col-span-2">
                    <LineChart area hideTitle height={240} title={t(`${d}.revenueChart`)} format={(major) => money(major * 100)} labels={labels(s.billing.revenue)} series={[{ name: t(`${d}.revenue`), values: values(s.billing.revenue).map((minor) => minor / 100), tone: 'success' }]} />
                  </ChartCard>
                  <ChartCard icon={ChartPie} title={t(`${d}.plansChart`)}>
                    <DonutChart hideTitle title={t(`${d}.plansChart`)} data={s.billing.plans.map((row) => ({ label: row.name, value: row.count }))} />
                  </ChartCard>
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                {s.billing ? (
                  <ChartCard icon={Layers} tone="primary" title={t(`${d}.subscriptionMix`)}>
                    <DonutChart
                      hideTitle
                      title={t(`${d}.subscriptionMix`)}
                      data={[
                        { label: t(`${d}.paid`), value: s.billing.active, tone: 'primary' },
                        { label: t(`${d}.trial`), value: s.billing.trial, tone: 'warning' },
                        { label: t(`${d}.complimentaryShort`), value: s.billing.complimentary, tone: 'accent' },
                      ]}
                    />
                  </ChartCard>
                ) : null}
                {s.ai ? (
                  <>
                    <ChartCard icon={Bot} tone="warning" title={t(`${d}.aiChart`)}>
                      <LineChart area hideTitle maxLabels={4} title={t(`${d}.aiChart`)} labels={labels(s.ai.series.requests)} series={[{ name: t(`${d}.aiRequests`), values: values(s.ai.series.requests), tone: 'warning' }]} />
                    </ChartCard>
                    <ChartCard icon={CircleDollarSign} tone="danger" title={t(`${d}.aiCost`)} caption={t(`${d}.inPeriod`, { total: usd(s.ai.cost_usd) })}>
                      <LineChart area hideTitle maxLabels={4} title={t(`${d}.aiCost`)} format={usd} labels={labels(s.ai.series.cost_usd)} series={[{ name: t(`${d}.aiCost`), values: values(s.ai.series.cost_usd), tone: 'danger' }]} />
                    </ChartCard>
                  </>
                ) : null}
              </div>
            </Section>
          ) : null}

          {Object.keys(s).length === 0 ? (
            <Card className="p-5">
              <p className="text-sm text-muted">{t(`${d}.nothing`)}</p>
            </Card>
          ) : null}
        </>
      )}
    </div>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold text-foreground">
        {title}
      </h2>
      {children}
    </section>
  )
}

function ChartCard({ icon, tone = 'primary', title, caption, className, children }: { icon: LucideIcon; tone?: Tone; title: string; caption?: string; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('flex min-w-0 flex-col gap-5 p-5', LIFT, className)}>
      <div className="flex items-center gap-3">
        <IconTile icon={icon} tone={tone} size="sm" />
        <h3 className="min-w-0 flex-1 text-base font-semibold text-foreground">{title}</h3>
        {caption ? <span className="shrink-0 text-xs font-medium text-muted">{caption}</span> : null}
      </div>
      {children}
    </Card>
  )
}

/** A headline figure with its trend over the period. */
function KpiCard({ kpi }: { kpi: Kpi }) {
  const { t } = useTranslation()
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{kpi.label}</p>
          <p className="mt-1 truncate text-3xl font-bold tracking-tight text-foreground tabular-nums">{kpi.value}</p>
        </div>
        <IconTile icon={kpi.icon} tone={kpi.tone} />
      </div>
      {kpi.trend && kpi.trend.length > 1 ? <Sparkline values={kpi.trend} tone={CHART_TONE[kpi.tone]} className="mt-3 h-12" /> : <div className="mt-3 h-12" />}
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-muted-strong">{kpi.caption}</span>
        {kpi.to ? (
          <span className="inline-flex items-center gap-1 font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            {t('adminDashboard.open')}
            <ArrowRight size={12} aria-hidden />
          </span>
        ) : null}
      </div>
    </>
  )
  const card = cn('group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface p-5 shadow-card', LIFT)
  return kpi.to ? (
    <Link to={kpi.to} className={cn(card, 'focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none')} data-testid={`kpi-${kpi.key}`}>
      {body}
    </Link>
  ) : (
    <div className={card} data-testid={`kpi-${kpi.key}`}>
      {body}
    </div>
  )
}

function QueueCard({ label, value, caption, icon, tone, to }: { label: string; value: string; caption: string; icon: LucideIcon; tone: Tone; to: string }) {
  const { t } = useTranslation()
  return (
    <Card className={cn('flex items-center gap-4 p-4', LIFT)}>
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-muted">{label}</p>
        <p className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-foreground tabular-nums">{value}</span>
          <span className="truncate text-xs text-muted">{caption}</span>
        </p>
      </div>
      <Link to={to} className="inline-flex shrink-0 items-center gap-1 rounded-control px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary-soft">
        {t('adminDashboard.open')}
        <span className="sr-only">: {label}</span>
        <ArrowRight size={14} aria-hidden />
      </Link>
    </Card>
  )
}
