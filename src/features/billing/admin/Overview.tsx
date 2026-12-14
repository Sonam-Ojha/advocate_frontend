import { BadgeCheck, CalendarClock, CircleSlash, Gift, Hourglass, Infinity as InfinityIcon, ShieldAlert, Users, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, BarChart, ButtonLink, Card, CardBody, CardHeader, DonutChart, StatCard, type ChartDatum } from '@/components/ui'
import { QueryState } from '@/features/practice/components'
import { paths } from '@/routes/paths'
import { useAdminBillingOverview } from '../adminQueries'
import type { AdminBillingOverview } from '../adminTypes'
import { ACCESS_TONES, formatDay, formatMoney, formatMonth } from '../format'

/** Super Admin: subscription dashboard — counts, upcoming expirations and revenue. */
export function BillingOverview() {
  const overview = useAdminBillingOverview()
  if (!overview.data) return <QueryState skeleton="dashboard" isPending={overview.isPending} isError={overview.isError} error={overview.error} onRetry={() => void overview.refetch()} />
  return <OverviewBody data={overview.data} />
}

function OverviewBody({ data }: { data: AdminBillingOverview }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { counts, revenue } = data
  const money = (minor: number) => formatMoney(minor, revenue.currency, language)
  const peak = Math.max(1, ...revenue.by_month.map((month) => month.amount_minor))
  // Charts only from the figures the endpoint returns (Phase 15): revenue by month and the access counts.
  const accessShares: ChartDatum[] = (
    [
      ['active', 'success'],
      ['trial', 'primary'],
      ['grace', 'warning'],
      ['expired', 'danger'],
      ['complimentary_lifetime', 'accent'],
      ['complimentary_temporary', 'secondary'],
      ['none', 'muted'],
    ] as const
  ).map(([key, tone]) => ({ label: t(`billing.status.${key}`), value: counts[key] ?? 0, tone }))

  return (
    <div className="flex flex-col gap-6" data-testid="billing-overview">
      {!data.settings.enforcement_enabled ? (
        <Alert tone="warning" title={t('adminBilling.overview.enforcementOffTitle')}>
          {t('adminBilling.overview.enforcementOff')}{' '}
          <Link to={paths.admin.billing('settings')} className="font-medium text-primary hover:underline">
            {t('adminBilling.tabs.settings')}
          </Link>
        </Alert>
      ) : null}
      {!data.payments.available ? (
        <Alert tone="info" title={t('adminBilling.overview.gatewayOffTitle')}>
          {t('adminBilling.overview.gatewayOff')}
        </Alert>
      ) : data.payments.sandbox ? (
        <Alert tone="info" title={t('billing.sandbox.title')}>
          {t('adminBilling.overview.sandbox')}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="billing-counts">
        <StatCard label={t('adminBilling.counts.subscriptions')} value={counts.subscriptions} icon={Users} footer={t('adminBilling.counts.advocates', { count: counts.advocates })} />
        <StatCard label={t('adminBilling.counts.active')} value={counts.active} icon={BadgeCheck} tone="success" footer={t('adminBilling.counts.grace', { count: counts.grace })} />
        <StatCard label={t('adminBilling.counts.trial')} value={counts.trial} icon={Hourglass} />
        <StatCard label={t('adminBilling.counts.expired')} value={counts.expired} icon={ShieldAlert} tone="danger" />
        <StatCard label={t('adminBilling.counts.complimentary_lifetime')} value={counts.complimentary_lifetime} icon={InfinityIcon} tone="accent" />
        <StatCard label={t('adminBilling.counts.complimentary_temporary')} value={counts.complimentary_temporary} icon={Gift} tone="accent" />
        <StatCard label={t('adminBilling.counts.none')} value={counts.none} icon={CircleSlash} tone="neutral" />
        <StatCard
          label={t('adminBilling.revenue.thisMonth')}
          value={money(revenue.this_month_minor)}
          icon={Wallet}
          tone="success"
          footer={t('adminBilling.revenue.total', { amount: money(revenue.total_minor) })}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card role="region" aria-labelledby="billing-revenue-chart-heading">
          <CardHeader id="billing-revenue-chart-heading" title={t('adminBilling.charts.revenueTitle')} description={t('adminBilling.charts.revenueDescription')} />
          <CardBody>
            <BarChart
              title={t('adminBilling.charts.revenueTitle')}
              hideTitle
              data={revenue.by_month.map((month) => ({ label: formatMonth(month.month, language), value: month.amount_minor }))}
              format={(minor) => money(Math.round(minor))}
            />
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="billing-access-chart-heading">
          <CardHeader id="billing-access-chart-heading" title={t('adminBilling.charts.accessTitle')} description={t('adminBilling.counts.advocates', { count: counts.advocates })} />
          <CardBody>
            <DonutChart title={t('adminBilling.charts.accessTitle')} hideTitle data={accessShares.filter((item) => item.value > 0)} centerLabel={t('adminBilling.charts.accessCenter')} />
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="billing-upcoming-heading">
          <CardHeader
            id="billing-upcoming-heading"
            title={t('adminBilling.upcoming.title')}
            description={t('adminBilling.upcoming.description', { count: data.upcoming_days })}
            action={
              <ButtonLink to={paths.admin.billing('subscribers')} variant="ghost" size="sm">
                {t('adminBilling.upcoming.all')}
              </ButtonLink>
            }
          />
          <CardBody>
            {data.upcoming.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <CalendarClock size={16} aria-hidden />
                {t('adminBilling.upcoming.empty')}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border" data-testid="billing-upcoming">
                {data.upcoming.map((row, index) => (
                  <li key={row.user?.uuid ?? index} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 basis-full sm:flex-1">
                      {row.user ? (
                        <Link to={paths.admin.billingSubscriber(row.user.uuid)} className="font-medium text-foreground hover:text-primary">
                          {row.user.name}
                        </Link>
                      ) : null}
                      <p className="text-xs text-muted">{row.plan ?? t(`billing.status.${row.status}`)}</p>
                    </div>
                    <Badge tone={ACCESS_TONES[row.status] ?? 'neutral'}>{t(`billing.status.${row.status}`)}</Badge>
                    <span className="text-sm text-foreground">
                      {formatDay(row.ends_at, language)} · {t('billing.overview.days', { count: row.days_left })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card role="region" aria-labelledby="billing-revenue-heading">
          <CardHeader
            id="billing-revenue-heading"
            title={t('adminBilling.revenue.title')}
            description={t('adminBilling.revenue.description', { paid: revenue.paid_payments, failed: revenue.failed_payments })}
            action={
              <ButtonLink to={paths.admin.billing('payments')} variant="ghost" size="sm">
                {t('adminBilling.tabs.payments')}
              </ButtonLink>
            }
          />
          <CardBody>
            <table className="w-full text-left text-sm" data-testid="billing-revenue">
              <caption className="sr-only">{t('adminBilling.revenue.title')}</caption>
              <thead className="text-xs text-muted">
                <tr>
                  <th scope="col" className="py-1.5 pr-3 font-medium">{t('adminBilling.revenue.month')}</th>
                  <th scope="col" className="w-1/2 py-1.5 pr-3 font-medium">
                    <span className="sr-only">{t('adminBilling.revenue.share')}</span>
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-medium">{t('adminBilling.revenue.payments')}</th>
                  <th scope="col" className="py-1.5 text-right font-medium">{t('adminBilling.revenue.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {revenue.by_month.map((month) => (
                  <tr key={month.month} className="border-t border-border">
                    <th scope="row" className="py-2 pr-3 font-normal whitespace-nowrap text-foreground">{formatMonth(month.month, language)}</th>
                    <td className="py-2 pr-3">
                      <div className="h-2 rounded-sm bg-surface-muted" aria-hidden>
                        <div className="h-2 rounded-sm bg-primary" style={{ width: `${Math.round((month.amount_minor / peak) * 100)}%` }} />
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right text-muted">{month.payments}</td>
                    <td className="py-2 text-right font-medium whitespace-nowrap text-foreground">{money(month.amount_minor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
