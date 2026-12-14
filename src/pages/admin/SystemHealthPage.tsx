import { HeartPulse, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, PageHeader, QueryStates, Table, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import { STATUS_TONE, checkExplanation, checkName } from '@/features/admin/system/format'
import { useSystemHealth } from '@/features/admin/system/queries'
import type { HealthPayload } from '@/features/admin/system/types'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'

type HistoryRow = HealthPayload['history'][number]

/**
 * Super Admin: system health (Phase 19, D7, docs/SYSTEM_OPERATIONS.md). The latest run's checks with a plain-English meaning of each
 * code, the scheduler heartbeat and the runs of the last 24 hours. `system.view`; "Run checks now" needs `system.edit`.
 */
export function SystemHealthPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const query = useSystemHealth()
  const run = useControlWrite(() => ({ path: '/admin/system/health/run', method: 'POST' }))
  const h = 'adminSystem.health'
  const date = (iso: string | null) => formatDateTime(iso, i18n.resolvedLanguage)
  const trigger = (value: string) => t(`${h}.triggers.${value}`, { defaultValue: value })

  const columns: TableColumn<HistoryRow>[] = [
    { key: 'when', header: t(`${h}.columns.when`), cell: (row) => date(row.created_at) },
    { key: 'status', header: t(`${h}.columns.status`), cell: (row) => <Badge tone={STATUS_TONE[row.status]}>{t(`adminSystem.statuses.${row.status}`)}</Badge> },
    { key: 'trigger', header: t(`${h}.columns.trigger`), hideBelow: 'sm', cell: (row) => trigger(row.trigger) },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="system-health">
      <PageHeader
        title={t(`${h}.title`)}
        description={t(`${h}.description`)}
        actions={
          can('system.edit') ? (
            <Button
              icon={RefreshCw}
              loading={run.isPending}
              onClick={() => run.mutate(undefined, { onSuccess: ({ message }) => toast.show({ title: message ?? t(`${h}.ran`), tone: 'success' }) })}
            >
              {t(`${h}.runNow`)}
            </Button>
          ) : undefined
        }
      />
      {run.isError ? (
        <Alert tone="danger" role="alert">
          {formError(run.error, t('auth.genericError'), t('auth.networkError'))}
        </Alert>
      ) : null}
      {!query.data ? (
        <QueryStates skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <Card>
            <CardHeader
              title={t(`${h}.overall`)}
              action={query.data.latest ? <Badge tone={STATUS_TONE[query.data.latest.status]} data-testid="health-overall">{t(`adminSystem.statuses.${query.data.latest.status}`)}</Badge> : undefined}
            />
            <CardBody className="flex flex-col gap-1 text-sm text-muted-strong">
              {query.data.latest ? (
                <p>{t(`${h}.lastRun`, { date: date(query.data.latest.created_at), trigger: trigger(query.data.latest.trigger), ms: query.data.latest.duration_ms ?? '—' })}</p>
              ) : (
                <p>{t(`${h}.noRun`)}</p>
              )}
              <p>{query.data.heartbeat_at ? t(`${h}.heartbeat`, { date: date(query.data.heartbeat_at) }) : t(`${h}.noHeartbeat`)}</p>
            </CardBody>
          </Card>

          {query.data.latest ? (
            <section aria-labelledby="health-checks-heading" className="flex flex-col gap-3">
              <h2 id="health-checks-heading" className="text-lg font-semibold text-foreground">
                {t(`${h}.checksTitle`)}
              </h2>
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="health-checks">
                {(query.data.checks.length > 0 ? query.data.checks : Object.keys(query.data.latest.checks))
                  .filter((name) => query.data.latest?.checks[name])
                  .map((name) => {
                    const check = query.data.latest!.checks[name]
                    const change = query.data.latest!.changes?.[name]
                    return (
                      <li key={name}>
                        <Card className="flex h-full flex-col gap-2 p-4" data-testid={`check-${name}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                              <HeartPulse size={16} aria-hidden className="shrink-0 text-muted" />
                              <span className="break-words">{checkName(t, name)}</span>
                            </p>
                            <Badge tone={STATUS_TONE[check.status]}>{t(`adminSystem.statuses.${check.status}`)}</Badge>
                          </div>
                          <p className="text-sm text-muted-strong">{checkExplanation(t, check)}</p>
                          <p className="text-xs text-muted">
                            <code>{check.code}</code>
                          </p>
                          {change ? (
                            <p className="text-xs text-muted">
                              {t(`${h}.changed`, {
                                from: change.from ? t(`adminSystem.statuses.${change.from}`, { defaultValue: change.from }) : '—',
                                to: t(`adminSystem.statuses.${change.to}`, { defaultValue: change.to }),
                              })}
                            </p>
                          ) : null}
                        </Card>
                      </li>
                    )
                  })}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="health-history-heading" className="flex flex-col gap-3">
            <h2 id="health-history-heading" className="text-lg font-semibold text-foreground">
              {t(`${h}.historyTitle`)}
            </h2>
            <Table<HistoryRow> caption={t(`${h}.historyCaption`)} columns={columns} rows={query.data.history} rowKey={(row) => row.uuid} empty={{ title: t(`${h}.historyEmpty`) }} />
          </section>
        </>
      )}
    </div>
  )
}
