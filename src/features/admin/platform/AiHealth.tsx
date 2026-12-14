import { Activity, HeartPulse } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Card, CardBody, CardHeader, QueryStates, Select, Table, type TableColumn, type Tone } from '@/components/ui'
import { aiErrorMessage, formatNumber } from '@/features/ai/format'
import { formatDateTime } from '@/features/dashboard/format'
import { useAiHealth } from './queries'
import type { AiHealthStatus, AiProviderHealth } from './types'

const STATUS_TONE: Record<AiHealthStatus, Tone> = { idle: 'neutral', ok: 'success', degraded: 'warning', failing: 'danger' }
const RANGES = [1, 7, 30, 90] as const

/** YYYY-MM-DD of a local calendar date. */
function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function rangeOf(days: number): { from: string; to: string } {
  const to = new Date()
  const from = new Date(to)
  from.setDate(from.getDate() - (days - 1))
  return { from: isoDate(from), to: isoDate(to) }
}

/**
 * Phase 16: each provider's health from the recorded AI requests (`GET /admin/ai/health`): calls, failure share, latency,
 * the last error and the last connection test. Figures only; never message text.
 */
export function ProviderHealthCard() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [days, setDays] = useState<number>(7)
  const [range, setRange] = useState(() => rangeOf(7))
  const query = useAiHealth(range)
  const n = (value: number | null) => formatNumber(value, lang)

  const columns: TableColumn<AiProviderHealth>[] = [
    {
      key: 'provider',
      header: t('adminAiExtra.health.provider'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium text-foreground">{row.label}</p>
          <p className="text-xs text-muted">
            {[row.enabled ? t('adminAi.providers.enabled') : t('adminAi.providers.disabled'), row.in_chain ? t('adminAiExtra.health.inChain') : null].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    { key: 'status', header: t('adminAiExtra.health.status'), cell: (row) => <Badge tone={STATUS_TONE[row.status]}>{t(`adminAiExtra.health.statuses.${row.status}`)}</Badge> },
    { key: 'calls', header: t('adminAiExtra.health.calls'), align: 'right', cell: (row) => n(row.calls) },
    {
      key: 'failed',
      header: t('adminAiExtra.health.failed'),
      align: 'right',
      cell: (row) => (row.calls === 0 ? '—' : t('adminAiExtra.health.failedValue', { failed: n(row.failed), percent: formatNumber(Math.round(row.failure_rate * 1000) / 10, lang) })),
    },
    {
      key: 'latency',
      header: t('adminAiExtra.health.latency'),
      align: 'right',
      hideBelow: 'md',
      cell: (row) =>
        row.avg_latency_ms === null ? '—' : t('adminAiExtra.health.latencyValue', { avg: n(row.avg_latency_ms), max: n(row.max_latency_ms ?? row.avg_latency_ms) }),
    },
    {
      key: 'last',
      header: t('adminAiExtra.health.lastError'),
      hideBelow: 'lg',
      cell: (row) =>
        row.last_error_at ? (
          <div className="min-w-40 text-xs">
            <p className="text-foreground">{aiErrorMessage(row.last_error_code, t)}</p>
            <p className="text-muted">{formatDateTime(row.last_error_at, lang)}</p>
          </div>
        ) : (
          <span className="text-xs text-muted">{t('adminAiExtra.health.noErrors')}</span>
        ),
    },
    {
      key: 'success',
      header: t('adminAiExtra.health.lastSuccess'),
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs whitespace-nowrap text-muted">{row.last_success_at ? formatDateTime(row.last_success_at, lang) : '—'}</span>,
    },
  ]

  return (
    <Card role="region" aria-labelledby="ai-health-heading" data-testid="ai-health">
      <CardHeader
        id="ai-health-heading"
        title={t('adminAiExtra.health.title')}
        description={t('adminAiExtra.health.description')}
        action={
          <Select
            label={t('adminAiExtra.health.range')}
            value={String(days)}
            onChange={(event) => {
              const next = Number(event.target.value)
              setDays(next)
              setRange(rangeOf(next))
            }}
          >
            {RANGES.map((value) => (
              <option key={value} value={value}>
                {t(`adminAiExtra.health.ranges.d${value}`)}
              </option>
            ))}
          </Select>
        }
      />
      <CardBody className="flex flex-col gap-3">
        {!query.data ? (
          <QueryStates inline skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <Table<AiProviderHealth>
              caption={t('adminAiExtra.health.title')}
              columns={columns}
              rows={query.data.providers}
              rowKey={(row) => row.provider}
              empty={{ icon: Activity, title: t('adminAiExtra.health.empty') }}
            />
            {query.data.providers.some((row) => row.errors.length > 0) ? (
              <ul className="flex flex-col gap-1 text-xs text-muted" data-testid="ai-health-errors">
                {query.data.providers
                  .filter((row) => row.errors.length > 0)
                  .map((row) => (
                    <li key={row.provider}>
                      <span className="font-medium text-foreground">{row.label}: </span>
                      {row.errors.map((error) => `${aiErrorMessage(error.error_code, t)} (${n(error.total)})`).join(' · ')}
                    </li>
                  ))}
              </ul>
            ) : null}
            <p className="flex items-start gap-2 text-xs text-muted">
              <HeartPulse size={14} aria-hidden className="mt-0.5 shrink-0" />
              {t('adminAiExtra.health.thresholds', {
                degraded: Math.round(query.data.thresholds.degraded * 100),
                failing: Math.round(query.data.thresholds.failing * 100),
                min: query.data.thresholds.min_calls,
              })}
            </p>
          </>
        )}
      </CardBody>
    </Card>
  )
}
