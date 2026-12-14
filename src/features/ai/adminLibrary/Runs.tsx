import { History } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Card, CardBody, CardHeader, EmptyState, Pagination, type Tone } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { useAdminLibraryRuns } from '../adminQueries'
import type { AdminLibraryImportOptions, AdminLibraryRun, AdminLibraryRunStatus } from '../adminTypes'
import { formatNumber } from '../format'

const STATUS_TONE: Record<AdminLibraryRunStatus, Tone> = { queued: 'neutral', running: 'primary', completed: 'success', partial: 'warning', failed: 'danger' }

/** "2024 · High Court of Delhi · dhcdb · up to 10". */
function paramsLine(run: AdminLibraryRun, courts: AdminLibraryImportOptions['high_courts'], t: TFunction): string {
  const params = run.params ?? {}
  const court = typeof params.court === 'string' ? (courts.find((item) => item.code === params.court)?.name ?? params.court) : null
  return [
    params.year ? String(params.year) : null,
    court,
    typeof params.bench === 'string' ? params.bench : null,
    Number(params.limit) > 0 ? t('adminAi.library.runLimit', { count: Number(params.limit) }) : null,
    Number(params.offset) > 0 ? t('adminAi.library.runOffset', { count: Number(params.offset) }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function RunRow({ run, courts }: { run: AdminLibraryRun; courts: AdminLibraryImportOptions['high_courts'] }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatNumber(value, lang)
  const params = paramsLine(run, courts, t)

  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0" data-testid="library-run" data-status={run.status}>
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[run.status]}>{t(`adminAi.library.runStatus.${run.status}`)}</Badge>
        <span className="text-sm font-medium text-foreground">{t(`adminAi.library.runTypes.${run.type}`)}</span>
        <span className="text-xs text-muted">{formatDateTime(run.finished_at ?? run.started_at ?? run.created_at, lang)}</span>
      </p>
      {params ? <p className="text-xs break-words text-muted">{params}</p> : null}
      <p className="text-xs text-foreground" data-testid="library-run-counts">
        {t('adminAi.library.runCounts', { requested: n(run.requested), created: n(run.created), updated: n(run.updated), unchanged: n(run.unchanged), failed: n(run.failed) })}
      </p>
      {run.errors.length > 0 ? (
        <details className="rounded-control border border-border bg-surface-muted px-3 py-2 text-xs">
          <summary className="cursor-pointer font-medium text-foreground">{t('adminAi.library.runProblems', { count: run.failed || run.errors.length })}</summary>
          <ul className="mt-2 flex flex-col gap-1" data-testid="library-run-errors">
            {run.errors.map((error, index) => (
              <li key={`${error.item}-${index}`} className="break-words text-muted">
                {error.item ? <span className="font-medium text-foreground">{error.item}: </span> : null}
                {t(`adminAi.library.runErrors.${error.code}`, { defaultValue: t('adminAi.library.runErrors.unknown') })}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  )
}

/** Every import, update check and indexing run, with what it really wrote and what it refused. */
export function LibraryRuns({ live, courts }: { live: boolean; courts: AdminLibraryImportOptions['high_courts'] }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const query = useAdminLibraryRuns(page, live)
  const data = query.data

  return (
    <Card role="region" aria-labelledby="library-runs-heading" data-testid="library-runs">
      <CardHeader id="library-runs-heading" title={t('adminAi.library.runsTitle')} description={t('adminAi.library.runsDescription')} />
      <CardBody className="flex flex-col gap-4">
        {!data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : data.items.length === 0 ? (
          <EmptyState icon={History} title={t('adminAi.library.runsEmpty')} as="h3" className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.items.map((run) => (
              <RunRow key={run.uuid} run={run} courts={courts} />
            ))}
          </ul>
        )}
        {data ? <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} /> : null}
      </CardBody>
    </Card>
  )
}
