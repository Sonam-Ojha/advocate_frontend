import { BookOpen, DatabaseZap, Link2, RefreshCw, Scale, Search } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Badge, Button, StatCard } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { formError } from '@/features/auth/formErrors'
import { QueryState } from '@/features/practice/components'
import { adminAiKeys, useAdminLibraryOverview, useStartLibraryRun } from '../adminQueries'
import type { AdminLibraryRun } from '../adminTypes'
import { formatNumber } from '../format'

/** "Supreme Court judgments: 12 of 25 processed". */
export function RunProgress({ run }: { run: AdminLibraryRun }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const done = run.created + run.updated + run.unchanged + run.failed
  return (
    <span data-testid="library-active-run">
      {t(run.status === 'queued' ? 'adminAi.library.runQueued' : 'adminAi.library.runRunning', {
        type: t(`adminAi.library.runTypes.${run.type}`),
        done: formatNumber(done, lang),
        total: formatNumber(run.requested, lang),
      })}
    </span>
  )
}

/**
 * What is really in the library: acts with their text, acts that are only an official
 * link, judgments, and how much of it is indexed for retrieval. Figures come from the
 * server; nothing is counted that was not written.
 */
export function LibraryOverview() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const query = useAdminLibraryOverview()
  const start = useStartLibraryRun()
  const queryClient = useQueryClient()
  // Update checks and re-indexing are library writes (`legal.edit`, Phase 16).
  const canRun = useAdminAccess().can('legal.edit')
  const data = query.data
  const active = data?.active_run ?? null

  // When a run finishes, the entries and the counts advocates see are stale.
  const wasActive = useRef(false)
  useEffect(() => {
    if (wasActive.current && !active) {
      void queryClient.invalidateQueries({ queryKey: adminAiKeys.library })
      void queryClient.invalidateQueries({ queryKey: ['ai', 'status'] })
    }
    wasActive.current = active !== null
  }, [active, queryClient])

  if (!data) return <QueryState skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

  const startError = formError(start.error, t('adminAi.library.runStartError'), t('auth.networkError'))
  const courts = data.judgments.by_court.slice(0, 3).map((row) => `${row.court} ${formatNumber(row.total, lang)}`)

  return (
    <section aria-label={t('adminAi.library.overviewTitle')} className="flex flex-col gap-4" data-testid="library-overview">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={BookOpen} label={t('adminAi.library.statActs')} value={formatNumber(data.acts.with_text, lang)} footer={t('adminAi.library.statActsNote')} />
        <StatCard
          icon={Link2}
          tone="warning"
          label={t('adminAi.library.statLinks')}
          value={formatNumber(data.acts.link_only, lang)}
          footer={t('adminAi.library.statLinksNote', { count: data.acts.repealed })}
        />
        <StatCard
          icon={Scale}
          tone="accent"
          label={t('adminAi.library.statJudgments')}
          value={formatNumber(data.judgments.total, lang)}
          footer={courts.length > 0 ? courts.join(' · ') : t('adminAi.library.statJudgmentsNone')}
        />
        <StatCard
          icon={Search}
          tone={data.index.embeddings_available ? 'success' : 'neutral'}
          label={t('adminAi.library.statIndex')}
          value={t('adminAi.library.statIndexValue', { indexed: formatNumber(data.index.indexed, lang), total: formatNumber(data.index.sources, lang) })}
          footer={
            <>
              <span>{t('adminAi.library.statPassages', { count: data.index.passages, formatted: formatNumber(data.index.passages, lang) })}</span>
              {data.index.embeddings_available ? null : <Badge tone="warning">{t('adminAi.library.keywordOnly')}</Badge>}
            </>
          }
        />
      </div>

      {canRun ? (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" icon={RefreshCw} disabled={active !== null} loading={start.isPending && start.variables === 'check-updates'} onClick={() => start.mutate('check-updates')}>
          {t('adminAi.library.checkUpdates')}
        </Button>
        <Button variant="secondary" size="sm" icon={DatabaseZap} disabled={active !== null} loading={start.isPending && start.variables === 'reindex'} onClick={() => start.mutate('reindex')}>
          {t('adminAi.library.reindex')}
        </Button>
        <p className="min-w-0 text-xs text-muted">{t('adminAi.library.actionsHint')}</p>
      </div>
      ) : null}

      {active ? (
        <Alert tone="info" role="status">
          <RunProgress run={active} />
        </Alert>
      ) : null}
      {startError ? (
        <Alert tone="danger" role="alert">
          {startError}
        </Alert>
      ) : null}
    </section>
  )
}
