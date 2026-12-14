import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { niceMax } from './chartScale'

/**
 * Dependency-free charts (Phase 15, D10). Marks are SVG coloured with token utilities (light and dark
 * follow automatically); labels are HTML so they stay readable at every width and text size. Every
 * chart is a `figure` with a caption and a visually hidden data table — the text alternative screen
 * readers use (the SVG itself is decorative).
 */
export type ChartTone = 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'accent' | 'muted'

const fill: Record<ChartTone, string> = {
  primary: 'fill-primary',
  secondary: 'fill-secondary',
  success: 'fill-success',
  warning: 'fill-warning',
  danger: 'fill-danger',
  accent: 'fill-accent-strong',
  muted: 'fill-border-strong',
}
const stroke: Record<ChartTone, string> = {
  primary: 'stroke-primary',
  secondary: 'stroke-secondary',
  success: 'stroke-success',
  warning: 'stroke-warning',
  danger: 'stroke-danger',
  accent: 'stroke-accent-strong',
  muted: 'stroke-border-strong',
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
const DEFAULT_TONES: ChartTone[] = ['primary', 'secondary', 'success', 'warning', 'danger', 'accent']

export interface ChartDatum {
  label: string
  value: number
  tone?: ChartTone
}

interface ChartBase {
  /** Caption (also the accessible name). */
  title: string
  description?: string
  /** Formats values for labels and the data table (default: number in the UI language). */
  format?: (value: number) => string
  className?: string
  /** Hide the caption visually (it stays for screen readers). */
  hideTitle?: boolean
}

function useFormat(format?: (value: number) => string) {
  const { i18n } = useTranslation()
  const number = new Intl.NumberFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN')
  return format ?? ((value: number) => number.format(value))
}


function Frame({ title, description, hideTitle, className, children, table }: ChartBase & { children: ReactNode; table: ReactNode }) {
  const captionId = useId()
  return (
    <figure aria-labelledby={captionId} className={cn('flex min-w-0 flex-col gap-3', className)}>
      <figcaption id={captionId} className={hideTitle ? 'sr-only' : undefined}>
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        {description ? <span className="block text-xs text-muted">{description}</span> : null}
      </figcaption>
      {children}
      {table}
    </figure>
  )
}

function DataTable({ title, rows, format }: { title: string; rows: { label: string; values: { name: string; value: number }[] }[]; format: (value: number) => string }) {
  const { t } = useTranslation()
  const names = rows[0]?.values.map((v) => v.name) ?? []
  return (
    <table className="sr-only">
      <caption>{t('ui.charts.dataTable', { title })}</caption>
      <thead>
        <tr>
          <th scope="col">{t('ui.charts.label')}</th>
          {names.map((name) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            {row.values.map((v) => (
              <td key={v.name}>{format(v.value)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Empty() {
  const { t } = useTranslation()
  return <p className="rounded-control border border-dashed border-border bg-background p-4 text-sm text-muted">{t('ui.charts.noData')}</p>
}

/** Vertical bars, one per datum. */
export function BarChart({ data, height = 192, ...base }: ChartBase & { data: ChartDatum[]; height?: number }) {
  const { t } = useTranslation()
  const format = useFormat(base.format)
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const width = 100
  const slot = data.length ? width / data.length : width
  const bar = slot * 0.6
  return (
    <Frame {...base} table={<DataTable title={base.title} format={format} rows={data.map((d) => ({ label: d.label, values: [{ name: t('ui.charts.value'), value: d.value }] }))} />}>
      {data.length === 0 ? (
        <Empty />
      ) : (
        <div className="flex gap-2" data-testid="bar-chart">
          <div className="flex flex-col justify-between pb-6 text-right text-xs text-muted tabular-nums" style={{ height }} aria-hidden>
            <span>{format(max)}</span>
            <span>{format(max / 2)}</span>
            <span>{format(0)}</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <svg viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" aria-hidden className="w-full overflow-visible" style={{ height: height - 24 }}>
              {[0, 50, 100].map((y) => (
                <line key={y} x1={0} x2={width} y1={y} y2={y} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              {data.map((d, index) => {
                const h = (Math.max(0, d.value) / max) * 100
                return (
                  <rect
                    key={d.label}
                    x={index * slot + (slot - bar) / 2}
                    y={100 - h}
                    width={bar}
                    height={h}
                    className={fill[d.tone ?? 'primary']}
                  />
                )
              })}
            </svg>
            <div className="flex h-5 text-xs text-muted" aria-hidden>
              {data.map((d) => (
                <span key={d.label} className="min-w-0 flex-1 truncate text-center" title={d.label}>
                  {d.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Frame>
  )
}

export interface LineSeries {
  name: string
  values: number[]
  tone?: ChartTone
}

/** One or more lines over shared labels; `area` fills under each line. */
export function LineChart({ labels, series, area = false, height = 192, ...base }: ChartBase & { labels: string[]; series: LineSeries[]; area?: boolean; height?: number }) {
  const format = useFormat(base.format)
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)))
  const x = (index: number) => (labels.length <= 1 ? 50 : (index / (labels.length - 1)) * 100)
  const y = (value: number) => 100 - (Math.max(0, value) / max) * 100
  const empty = labels.length === 0 || series.length === 0
  const labelStep = Math.max(1, Math.ceil(labels.length / 7))
  const rows = labels.map((label, index) => ({ label, values: series.map((s) => ({ name: s.name, value: s.values[index] ?? 0 })) }))
  return (
    <Frame {...base} table={<DataTable title={base.title} format={format} rows={rows} />}>
      {empty ? (
        <Empty />
      ) : (
        <>
          <div className="flex gap-2" data-testid="line-chart">
            <div className="flex flex-col justify-between pb-6 text-right text-xs text-muted tabular-nums" style={{ height }} aria-hidden>
              <span>{format(max)}</span>
              <span>{format(max / 2)}</span>
              <span>{format(0)}</span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="w-full overflow-visible" style={{ height: height - 24 }}>
                {[0, 50, 100].map((gy) => (
                  <line key={gy} x1={0} x2={100} y1={gy} y2={gy} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                ))}
                {series.map((s, si) => {
                  const tone = s.tone ?? DEFAULT_TONES[si % DEFAULT_TONES.length]
                  const points = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
                  return (
                    <g key={s.name}>
                      {area ? <polygon points={`0,100 ${points} ${x(s.values.length - 1)},100`} className={fill[tone]} fillOpacity={0.12} /> : null}
                      <polyline points={points} fill="none" className={stroke[tone]} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </g>
                  )
                })}
              </svg>
              {/* At most about seven labels, each under its own point (counted back from the last), so dates never cut each other off. */}
              <div className="relative h-5 text-xs text-muted" aria-hidden data-testid="line-chart-labels">
                {labels.map((label, index) =>
                  (labels.length - 1 - index) % labelStep === 0 ? (
                    <span
                      key={`${label}-${index}`}
                      className="absolute top-0 whitespace-nowrap"
                      style={{ left: `${x(index)}%`, transform: labels.length > 1 && index === 0 ? 'none' : labels.length > 1 && index === labels.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}
                    >
                      {label}
                    </span>
                  ) : null,
                )}
              </div>
            </div>
          </div>
          {series.length > 1 ? <Legend items={series.map((s, si) => ({ label: s.name, tone: s.tone ?? DEFAULT_TONES[si % DEFAULT_TONES.length] }))} /> : null}
        </>
      )}
    </Frame>
  )
}

/**
 * Bars grouped per label, one bar per series (e.g. income and expenses by month). Wide data scrolls
 * sideways inside its container; the legend and the hidden data table carry the values.
 */
export function GroupedBarChart({ labels, series, height = 208, minSlotRem = 2.75, ...base }: ChartBase & { labels: string[]; series: LineSeries[]; height?: number; minSlotRem?: number }) {
  const format = useFormat(base.format)
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)))
  const empty = labels.length === 0 || series.length === 0 || series.every((s) => s.values.every((v) => v <= 0))
  const rows = labels.map((label, index) => ({ label, values: series.map((s) => ({ name: s.name, value: s.values[index] ?? 0 })) }))
  const tones = series.map((s, si) => s.tone ?? DEFAULT_TONES[si % DEFAULT_TONES.length])
  return (
    <Frame {...base} table={<DataTable title={base.title} format={format} rows={rows} />}>
      {empty ? (
        <Empty />
      ) : (
        <>
          <div className="flex gap-2" data-testid="grouped-bar-chart">
            <div className="flex shrink-0 flex-col justify-between pb-6 text-right text-xs text-muted tabular-nums" style={{ height }} aria-hidden>
              <span>{format(max)}</span>
              <span>{format(max / 2)}</span>
              <span>{format(0)}</span>
            </div>
            <div className="min-w-0 flex-1 overflow-x-auto">
              <div className="flex flex-col gap-1" style={{ minWidth: `${labels.length * minSlotRem}rem` }}>
                <div className="relative flex items-end border-b border-border" style={{ height: height - 24 }} aria-hidden>
                  <span className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
                  <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
                  {labels.map((label, index) => (
                    <div key={`${label}-${index}`} className="relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 px-1">
                      {series.map((s, si) => {
                        const value = Math.max(0, s.values[index] ?? 0)
                        const share = value <= 0 ? 0 : Math.max(1.5, (value / max) * 100)
                        return <span key={s.name} className={cn('w-full max-w-3.5 rounded-t-sm', swatch[tones[si]])} style={{ height: `${share}%` }} />
                      })}
                    </div>
                  ))}
                </div>
                <div className="flex h-5 text-xs text-muted" aria-hidden>
                  {labels.map((label, index) => (
                    <span key={`${label}-${index}`} className="min-w-0 flex-1 truncate text-center" title={label}>
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <Legend items={series.map((s, si) => ({ label: s.name, tone: tones[si] }))} />
        </>
      )}
    </Frame>
  )
}

/** `LineChart` with the area under each line filled. */
export function AreaChart(props: ChartBase & { labels: string[]; series: LineSeries[]; height?: number }) {
  return <LineChart {...props} area />
}

function Legend({ items }: { items: { label: string; tone: ChartTone; value?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-strong" aria-hidden>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span className={cn('size-2.5 shrink-0 rounded-sm', swatch[item.tone])} />
          <span>{item.label}</span>
          {item.value ? <span className="font-semibold text-foreground tabular-nums">{item.value}</span> : null}
        </li>
      ))}
    </ul>
  )
}

/** Parts of a whole, with the total (or `centerLabel`) in the middle and a legend with values. */
export function DonutChart({ data, centerLabel, size = 160, ...base }: ChartBase & { data: ChartDatum[]; centerLabel?: string; size?: number }) {
  const { t } = useTranslation()
  const format = useFormat(base.format)
  const total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0)
  const radius = 15.915 // circumference 100
  const shares = data.map((d) => (total > 0 ? (Math.max(0, d.value) / total) * 100 : 0))
  // Each segment starts where the previous one ended (from 12 o'clock, clockwise).
  const offsets = shares.map((_, index) => (25 - shares.slice(0, index).reduce((sum, share) => sum + share, 0) + 200) % 100)
  return (
    <Frame {...base} table={<DataTable title={base.title} format={format} rows={data.map((d) => ({ label: d.label, values: [{ name: t('ui.charts.value'), value: d.value }] }))} />}>
      {total === 0 ? (
        <Empty />
      ) : (
        <div className="flex flex-wrap items-center gap-5" data-testid="donut-chart">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg viewBox="0 0 42 42" aria-hidden className="size-full">
              <circle cx={21} cy={21} r={radius} fill="none" className="stroke-surface-muted" strokeWidth={6} />
              {data.map((d, index) => {
                const share = shares[index]
                return (
                  <circle
                    key={d.label}
                    cx={21}
                    cy={21}
                    r={radius}
                    fill="none"
                    className={stroke[d.tone ?? DEFAULT_TONES[index % DEFAULT_TONES.length]]}
                    strokeWidth={6}
                    strokeDasharray={`${share} ${100 - share}`}
                    strokeDashoffset={offsets[index]}
                  />
                )
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden>
              <span className="text-lg font-bold text-foreground tabular-nums">{format(total)}</span>
              <span className="text-xs text-muted">{centerLabel ?? t('ui.charts.total')}</span>
            </div>
          </div>
          <Legend
            items={data.map((d, index) => ({
              label: d.label,
              tone: d.tone ?? DEFAULT_TONES[index % DEFAULT_TONES.length],
              value: `${format(d.value)} · ${Math.round((Math.max(0, d.value) / total) * 100)}%`,
            }))}
          />
        </div>
      )}
    </Frame>
  )
}
