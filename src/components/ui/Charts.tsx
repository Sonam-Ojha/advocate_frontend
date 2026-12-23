import { useId, useState, type PointerEvent, type ReactNode } from 'react'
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
/** `currentColor` for SVG gradients (their stops use `currentColor`). */
const ink: Record<ChartTone, string> = {
  primary: 'text-primary',
  secondary: 'text-secondary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  accent: 'text-accent-strong',
  muted: 'text-border-strong',
}
const DEFAULT_TONES: ChartTone[] = ['primary', 'secondary', 'success', 'warning', 'danger', 'accent']

/**
 * A smooth path through the points (monotone cubic, Fritsch–Carlson): it never overshoots, so a line of
 * counts never dips below zero or above its peak between two days.
 */
function smoothPath(points: [number, number][]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`
  const n = points.length
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0])
    slope.push(dx[i] === 0 ? 0 : (points[i + 1][1] - points[i][1]) / dx[i])
  }
  const tangent: number[] = [slope[0]]
  for (let i = 1; i < n - 1; i++) tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2)
  tangent.push(slope[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0
      tangent[i + 1] = 0
      continue
    }
    const a = tangent[i] / slope[i]
    const b = tangent[i + 1] / slope[i]
    const h = a * a + b * b
    if (h > 9) {
      const k = 3 / Math.sqrt(h)
      tangent[i] = k * a * slope[i]
      tangent[i + 1] = k * b * slope[i]
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const third = dx[i] / 3
    d += ` C${x0 + third},${y0 + tangent[i] * third} ${x1 - third},${y1 - tangent[i + 1] * third} ${x1},${y1}`
  }
  return d
}

/** Small trend line for a figure card: no axes or labels, the card carries the number. */
export function Sparkline({ values, tone = 'primary', className }: { values: number[]; tone?: ChartTone; className?: string }) {
  const gradient = useId()
  const max = Math.max(0, ...values)
  const points: [number, number][] = values.map((v, i) => [values.length <= 1 ? 50 : (i / (values.length - 1)) * 100, max > 0 ? 34 - (Math.max(0, v) / max) * 30 : 34])
  const line = smoothPath(points)
  return (
    <svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden className={cn('h-10 w-full overflow-visible', className)} data-testid="sparkline">
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1" className={ink[tone]}>
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.3} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      {points.length > 1 ? <path d={`${line} L100,36 L0,36 Z`} fill={`url(#${gradient})`} /> : null}
      <path d={line} fill="none" className={stroke[tone]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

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
    // The wrapper hides the table: `sr-only` on the <table> itself does not shrink it (a table grows to fit its rows), so its
    // full height pushed the page down and left an empty band under the last chart.
    <div className="sr-only">
    <table>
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
    </div>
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

/**
 * One or more smooth lines over shared labels; `area` fills under each line with a fading gradient. Pointing at the
 * plot shows a crosshair and a tooltip with every series' value for that label.
 */
export function LineChart({ labels, series, area = false, height = 192, maxLabels = 7, ...base }: ChartBase & { labels: string[]; series: LineSeries[]; area?: boolean; height?: number; maxLabels?: number }) {
  const format = useFormat(base.format)
  const id = useId()
  const [hover, setHover] = useState<number | null>(null)
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)))
  const x = (index: number) => (labels.length <= 1 ? 50 : (index / (labels.length - 1)) * 100)
  const y = (value: number) => 100 - (Math.max(0, value) / max) * 100
  const empty = labels.length === 0 || series.length === 0
  const labelStep = Math.max(1, Math.ceil(labels.length / maxLabels))
  const rows = labels.map((label, index) => ({ label, values: series.map((s) => ({ name: s.name, value: s.values[index] ?? 0 })) }))
  const toneOf = (si: number) => series[si].tone ?? DEFAULT_TONES[si % DEFAULT_TONES.length]
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = box.width > 0 ? (event.clientX - box.left) / box.width : 0
    setHover(Math.min(labels.length - 1, Math.max(0, Math.round(ratio * (labels.length - 1)))))
  }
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
              <div className="relative" style={{ height: height - 24 }} onPointerMove={point} onPointerLeave={() => setHover(null)}>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="size-full overflow-visible">
                  <defs>
                    {series.map((s, si) => (
                      <linearGradient key={s.name} id={`${id}-${si}`} x1="0" x2="0" y1="0" y2="1" className={ink[toneOf(si)]}>
                        <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  {[0, 50, 100].map((gy) => (
                    <line key={gy} x1={0} x2={100} y1={gy} y2={gy} className="stroke-border" strokeWidth={1} strokeDasharray={gy === 100 ? undefined : '3 4'} vectorEffect="non-scaling-stroke" />
                  ))}
                  {series.map((s, si) => {
                    const line = smoothPath(s.values.map((v, i) => [x(i), y(v)]))
                    return (
                      <g key={s.name}>
                        {area && s.values.length > 1 ? <path d={`${line} L${x(s.values.length - 1)},100 L0,100 Z`} fill={`url(#${id}-${si})`} /> : null}
                        <path d={line} fill="none" className={stroke[toneOf(si)]} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                      </g>
                    )
                  })}
                </svg>
                {hover !== null ? (
                  <div aria-hidden className="pointer-events-none absolute inset-0">
                    <span className="absolute inset-y-0 w-px -translate-x-1/2 bg-border-strong" style={{ left: `${x(hover)}%` }} />
                    {series.map((s, si) => (
                      <span
                        key={s.name}
                        className={cn('absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface', swatch[toneOf(si)])}
                        style={{ left: `${x(hover)}%`, top: `${y(s.values[hover] ?? 0)}%` }}
                      />
                    ))}
                    <div
                      className="absolute top-0 z-10 min-w-32 rounded-control border border-border bg-surface px-3 py-2 text-xs shadow-raised"
                      style={{ left: `${x(hover)}%`, transform: x(hover) > 60 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }}
                      data-testid="line-chart-tooltip"
                    >
                      <p className="mb-1 font-semibold text-foreground">{labels[hover]}</p>
                      {series.map((s, si) => (
                        <p key={s.name} className="flex items-center gap-2 text-muted-strong">
                          <span className={cn('size-2 shrink-0 rounded-full', swatch[toneOf(si)])} />
                          <span className="flex-1 whitespace-nowrap">{s.name}</span>
                          <span className="font-semibold text-foreground tabular-nums">{format(s.values[hover] ?? 0)}</span>
                        </p>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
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
          {series.length > 1 ? <Legend items={series.map((s, si) => ({ label: s.name, tone: toneOf(si) }))} /> : null}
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

/**
 * Parts of a whole: a ring with a small gap between segments, the total (or `centerLabel`) in the middle and a legend
 * with values and shares. Pointing at a segment or its legend row highlights it and shows its value in the middle.
 */
export function DonutChart({ data, centerLabel, size = 160, ...base }: ChartBase & { data: ChartDatum[]; centerLabel?: string; size?: number }) {
  const { t } = useTranslation()
  const format = useFormat(base.format)
  const [active, setActive] = useState<number | null>(null)
  const total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0)
  const radius = 15.915 // circumference 100
  const shares = data.map((d) => (total > 0 ? (Math.max(0, d.value) / total) * 100 : 0))
  const gap = shares.filter((share) => share > 0).length > 1 ? 1.2 : 0
  // Each segment starts where the previous one ended (from 12 o'clock, clockwise).
  const offsets = shares.map((_, index) => (25 - shares.slice(0, index).reduce((sum, share) => sum + share, 0) + 200) % 100)
  const toneOf = (index: number) => data[index].tone ?? DEFAULT_TONES[index % DEFAULT_TONES.length]
  const percent = (index: number) => Math.round(shares[index])
  const shown = active !== null && shares[active] > 0 ? active : null
  return (
    <Frame {...base} table={<DataTable title={base.title} format={format} rows={data.map((d) => ({ label: d.label, values: [{ name: t('ui.charts.value'), value: d.value }] }))} />}>
      {/* With nothing to show the ring stays (an empty track with 0 in the middle), so the card keeps its shape. */}
      <div className="flex flex-col items-center gap-5" data-testid="donut-chart" onPointerLeave={() => setActive(null)}>
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg viewBox="0 0 42 42" aria-hidden className="size-full">
            <circle cx={21} cy={21} r={radius} fill="none" className="stroke-surface-muted" strokeWidth={5} />
            {data.map((d, index) => {
              const share = shares[index]
              if (share <= 0) return null
              const dash = Math.max(0.01, share - gap)
              return (
                <circle
                  key={d.label}
                  cx={21}
                  cy={21}
                  r={radius}
                  fill="none"
                  className={cn(stroke[toneOf(index)], 'cursor-pointer transition-[opacity,stroke-width] duration-200')}
                  strokeWidth={shown === index ? 6.5 : 5}
                  strokeOpacity={shown === null || shown === index ? 1 : 0.3}
                  strokeDasharray={`${dash} ${100 - dash}`}
                  strokeDashoffset={offsets[index] - gap / 2}
                  onPointerEnter={() => setActive(index)}
                />
              )
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center" aria-hidden>
            <span className="text-xl font-bold text-foreground tabular-nums">{format(shown === null ? total : data[shown].value)}</span>
            <span className="line-clamp-2 text-xs text-muted">{shown === null ? (centerLabel ?? t('ui.charts.total')) : `${data[shown].label} · ${percent(shown)}%`}</span>
          </div>
        </div>
        <ul className="flex w-full flex-col gap-1 text-sm" aria-hidden>
          {data.map((d, index) => (
            <li
              key={d.label}
              onPointerEnter={() => setActive(index)}
              className={cn('flex items-center gap-2.5 rounded-control px-2 py-1.5 transition-colors', shown === index && 'bg-surface-muted', shown !== null && shown !== index && 'opacity-60')}
            >
              <span className={cn('size-2.5 shrink-0 rounded-full', swatch[toneOf(index)])} />
              <span className="min-w-0 flex-1 truncate text-muted-strong">{d.label}</span>
              <span className="font-semibold text-foreground tabular-nums">{format(d.value)}</span>
              <span className="w-10 text-right text-xs text-muted tabular-nums">{percent(index)}%</span>
            </li>
          ))}
        </ul>
        {data.length === 0 ? <p className="text-sm text-muted">{t('ui.charts.noData')}</p> : null}
      </div>
    </Frame>
  )
}
