import { ArrowRight, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { IconTile, Sparkline, type ChartTone, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'
import { dayDate, intlLocale } from './format'
import type { DaySeries } from './types'

/**
 * Advocate dashboard charts (2026-12-23), in the Super Admin dashboard's style: figure cards with a trend line, a
 * day-by-day bar chart and a share bar. Every value comes from `GET /dashboard/advocate`; nothing is sampled.
 */

/** Cards lift a little and gain a deeper shadow on hover (as on the Super Admin dashboard). */
const LIFT = 'transition duration-200 hover:-translate-y-0.5 hover:shadow-raised motion-reduce:transition-none motion-reduce:hover:translate-y-0'

const CHART_TONE: Record<Tone, ChartTone> = { neutral: 'muted', primary: 'primary', success: 'success', warning: 'warning', danger: 'danger', accent: 'accent' }

export interface Kpi {
  key: string
  label: string
  value: number
  caption: string
  icon: LucideIcon
  tone: Tone
  to: string
  /** A trend line under the figure. */
  trend?: number[]
  /** Or a share bar under the figure. */
  shares?: Share[]
}

/** A headline figure with its trend, linking to its page. */
export function KpiCard({ kpi }: { kpi: Kpi }) {
  const { t, i18n } = useTranslation()
  const number = new Intl.NumberFormat(intlLocale(i18n.resolvedLanguage))
  return (
    <Link
      to={kpi.to}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface p-5 shadow-card focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
        LIFT,
      )}
      data-testid={`kpi-${kpi.key}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{kpi.label}</p>
          <p className="mt-1 truncate text-3xl font-bold tracking-tight text-foreground tabular-nums">{number.format(kpi.value)}</p>
        </div>
        <IconTile icon={kpi.icon} tone={kpi.tone} />
      </div>
      <div className="mt-3 flex h-12 items-end">
        {kpi.trend && kpi.trend.length > 1 ? (
          <Sparkline values={kpi.trend} tone={CHART_TONE[kpi.tone]} className="h-12" />
        ) : kpi.shares ? (
          <ShareBar shares={kpi.shares} className="mb-2 w-full" />
        ) : null}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium text-muted-strong">{kpi.caption}</span>
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {t('dashboard.kpi.open')}
          <ArrowRight size={12} aria-hidden />
        </span>
      </div>
    </Link>
  )
}

const swatch: Record<ChartTone, string> = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  accent: 'bg-accent-strong',
  muted: 'bg-border-strong',
}

export interface Share {
  label: string
  value: number
  tone: ChartTone
}

/** Parts of a whole as one rounded bar with a 2px gap between parts; an empty grey track when all are zero. */
export function ShareBar({ shares, className }: { shares: Share[]; className?: string }) {
  const total = shares.reduce((sum, share) => sum + Math.max(0, share.value), 0)
  return (
    <div className={cn('flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-muted', className)} aria-hidden data-testid="share-bar">
      {total > 0
        ? shares
            .filter((share) => share.value > 0)
            .map((share) => <span key={share.label} className={cn('h-full first:rounded-l-full last:rounded-r-full', swatch[share.tone])} style={{ width: `${(share.value / total) * 100}%` }} />)
        : null}
    </div>
  )
}

/**
 * Hearings on each of the next days: one bar per day (today highlighted), the count above a busy day, the weekday
 * and date under it. Pointing at a day shows its full date and count; a hidden table carries the values.
 */
export function DayBars({ days, title }: { days: DaySeries; title: string }) {
  const { t, i18n } = useTranslation()
  const locale = intlLocale(i18n.resolvedLanguage)
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...days.map((day) => day.value))
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
  const full = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' })
  const left = hover === null ? 0 : ((hover + 0.5) / days.length) * 100
  return (
    <figure aria-label={title} className="flex flex-col gap-1.5" data-testid="hearings-ahead">
      <div className="relative flex h-28 items-end gap-1 border-b border-border" onPointerLeave={() => setHover(null)} aria-hidden>
        {days.map((day, index) => (
          <div key={day.date} className="flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end" onPointerEnter={() => setHover(index)}>
            {day.value > 0 ? <span className="mb-1 text-[11px] font-semibold text-foreground tabular-nums">{day.value}</span> : null}
            <span
              className={cn(
                'w-full max-w-4 transition-colors',
                day.value > 0 ? 'rounded-t-[4px]' : 'h-1 rounded-t-sm',
                day.value > 0 ? (index === 0 || hover === index ? 'bg-primary' : 'bg-primary/60') : hover === index ? 'bg-border-strong' : 'bg-border',
              )}
              style={day.value > 0 ? { height: `${Math.max(8, (day.value / max) * 78)}%` } : undefined}
            />
          </div>
        ))}
        {hover !== null ? (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-raised"
            style={{ left: `${left}%`, transform: left < 20 ? 'none' : left > 80 ? 'translateX(-100%)' : 'translateX(-50%)' }}
            data-testid="hearings-ahead-tooltip"
          >
            <p className="font-semibold text-foreground">{full.format(dayDate(days[hover].date))}</p>
            <p className="text-muted-strong">{t('dashboard.charts.hearingsCount', { count: days[hover].value })}</p>
          </div>
        ) : null}
      </div>
      <div className="flex gap-1 text-[11px] leading-tight text-muted" aria-hidden>
        {days.map((day, index) => (
          <span key={day.date} className={cn('min-w-0 flex-1 text-center', index === 0 && 'font-semibold text-primary')}>
            <span className="block">{weekday.format(dayDate(day.date))}</span>
            <span className="block tabular-nums">{dayDate(day.date).getDate()}</span>
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{full.format(dayDate(day.date))}</th>
                <td>{t('dashboard.charts.hearingsCount', { count: day.value })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

/** A small heading over a chart inside a card, with an optional figure on the right. */
export function ChartLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-semibold tracking-wide text-muted-strong uppercase">{children}</p>
      {aside ? <span className="text-xs font-medium text-muted">{aside}</span> : null}
    </div>
  )
}
