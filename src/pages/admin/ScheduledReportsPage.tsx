import { Archive, Download, Pencil, Play, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  FilterBar,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  Select,
  Table,
  useToast,
  type TableColumn,
  type Tone,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { longDate } from '@/features/admin/business/format'
import { useAdminWrite } from '@/features/admin/queries'
import { downloadReportRun, useReportRuns, useReportSchedule, useReportSchedules, useReportTypes } from '@/features/admin/reports/queries'
import { ScheduleFormDialog } from '@/features/admin/reports/ScheduleForm'
import { RUN_STATUSES, SCHEDULE_STATUS_FILTERS, type ReportRun, type ReportSchedule, type ReportTypesPayload, type ScheduleStatusFilter } from '@/features/admin/reports/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'

const RUN_TONE: Record<string, Tone> = { queued: 'primary', running: 'primary', completed: 'success', failed: 'danger', unavailable: 'warning' }

/**
 * Super Admin: scheduled business reports (Phase 17, D18, §23; docs/SCHEDULED_REPORTS.md). Schedules (daily / weekly / monthly /
 * custom, time zone, recipients, format, metrics, channel), archive, run now for a period and the run history with downloads
 * (`apiBlob`, re-auth). `reports.view` sees the page, `reports.edit` changes schedules; the server checks every type's permission.
 */
export function ScheduledReportsPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const mayEdit = can('reports.edit')
  const types = useReportTypes()
  const [creating, setCreating] = useState(false)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-scheduled-reports">
      <PageHeader
        title={t('adminRevenue.reports.title')}
        description={t('adminRevenue.reports.description')}
        actions={
          mayEdit && types.data ? (
            <Button icon={Plus} onClick={() => setCreating(true)} data-testid="schedule-new">
              {t('adminRevenue.reports.new')}
            </Button>
          ) : null
        }
      />

      {types.data ? (
        <>
          <SchedulesSection meta={types.data} mayEdit={mayEdit} />
          <RunsSection meta={types.data} />
          {creating ? <ScheduleFormDialog meta={types.data} onClose={() => setCreating(false)} /> : null}
        </>
      ) : (
        <QueryStates skeleton="table" isPending={types.isPending} isError={types.isError} error={types.error} onRetry={() => void types.refetch()} />
      )}
    </div>
  )
}

function useLabels() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return {
    type: (key: string) => t(`adminRevenue.reportTypes.${key}`, { defaultValue: key }),
    when: (s: ReportSchedule) => {
      const frequency = t(`adminRevenue.frequencies.${s.frequency}`, { defaultValue: s.frequency })
      const weekdays = s.days_of_week.map((d) => t(`adminRevenue.weekdaysShort.${d}`)).join(', ')
      const monthDays = s.days_of_month.join(', ')
      const days = [s.frequency !== 'monthly' ? weekdays : '', s.frequency !== 'weekly' ? monthDays : ''].filter(Boolean).join(' · ')
      return t('adminRevenue.reports.whenLine', { frequency, days: days ? ` · ${days}` : '', time: s.run_time, timezone: s.timezone })
    },
    dateTime: (iso: string | null) => (iso ? formatDateTime(iso, lang) : '—'),
    period: (run: ReportRun) => t('adminRevenue.reports.periodLine', { from: longDate(run.period_start, lang), to: longDate(run.period_end, lang) }),
  }
}

function SchedulesSection({ meta, mayEdit }: { meta: ReportTypesPayload; mayEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const labels = useLabels()
  const [status, setStatus] = useState<ScheduleStatusFilter>('current')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<string | null>(null)
  const [running, setRunning] = useState<ReportSchedule | null>(null)
  const [archiving, setArchiving] = useState<ReportSchedule | null>(null)
  const query = useReportSchedules({ status, page })
  const archive = useAdminWrite((uuid: string) => ({ path: `/admin/reports/schedules/${uuid}`, method: 'DELETE' }))

  const columns: TableColumn<ReportSchedule>[] = [
    {
      key: 'name',
      header: t('adminRevenue.reports.name'),
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-foreground">{row.name}</span>
          <span className="truncate text-xs text-muted">{labels.type(row.type)}</span>
        </span>
      ),
    },
    { key: 'when', header: t('adminRevenue.reports.when'), hideBelow: 'md', cell: (row) => <span className="text-sm">{labels.when(row)}</span> },
    {
      key: 'delivery',
      header: t('adminRevenue.reports.delivery'),
      hideBelow: 'lg',
      cell: (row) => (
        <span className="flex flex-col text-sm">
          <span>{t(`adminRevenue.formats.${row.format}`, { defaultValue: row.format.toUpperCase() })} · {t(`adminRevenue.channels.${row.channel}`, { defaultValue: row.channel })}</span>
          <span className="text-xs text-muted">{t('adminRevenue.reports.recipientCount', { count: row.recipient_count })}</span>
        </span>
      ),
    },
    { key: 'next', header: t('adminRevenue.reports.nextRun'), hideBelow: 'lg', className: 'whitespace-nowrap', cell: (row) => labels.dateTime(row.next_run_at) },
    {
      key: 'status',
      header: t('adminRevenue.reports.status'),
      cell: (row) =>
        row.archived ? (
          <Badge tone="neutral">{t('adminRevenue.reports.archived')}</Badge>
        ) : row.active ? (
          <Badge tone="success">{t('adminRevenue.reports.active')}</Badge>
        ) : (
          <Badge tone="warning">{t('adminRevenue.reports.inactive')}</Badge>
        ),
    },
  ]
  if (mayEdit) {
    columns.push({
      key: 'actions',
      header: <span className="sr-only">{t('adminRevenue.reports.actions')}</span>,
      align: 'right',
      cell: (row) =>
        row.archived ? null : (
          <span className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(row.uuid)} aria-label={t('adminRevenue.reports.editNamed', { name: row.name })}>
              {t('adminRevenue.reports.edit')}
            </Button>
            <Button size="sm" variant="secondary" icon={Play} onClick={() => setRunning(row)} aria-label={t('adminRevenue.reports.runNamed', { name: row.name })} data-testid={`run-${row.uuid}`}>
              {t('adminRevenue.reports.runNow')}
            </Button>
            <Button size="sm" variant="ghost" icon={Archive} onClick={() => setArchiving(row)} aria-label={t('adminRevenue.reports.archiveNamed', { name: row.name })} data-testid={`archive-${row.uuid}`}>
              {t('adminRevenue.reports.archive')}
            </Button>
          </span>
        ),
    })
  }

  return (
    <section aria-labelledby="schedules-heading" className="flex min-w-0 flex-col gap-3" data-testid="report-schedules">
      <h2 id="schedules-heading" className="text-lg font-semibold text-foreground">
        {t('adminRevenue.reports.schedules')}
      </h2>
      <FilterBar label={t('adminRevenue.reports.scheduleFilters')}>
        <Select
          label={t('adminRevenue.reports.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ScheduleStatusFilter)
            setPage(1)
          }}
        >
          {SCHEDULE_STATUS_FILTERS.map((value) => (
            <option key={value} value={value}>
              {t(`adminRevenue.reports.statusFilter.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.data ? (
        <>
          <Table<ReportSchedule>
            caption={t('adminRevenue.reports.schedules')}
            columns={columns}
            rows={query.data.items}
            rowKey={(row) => row.uuid}
            empty={{ title: t('adminRevenue.reports.noSchedules'), description: mayEdit ? t('adminRevenue.reports.noSchedulesHint') : undefined }}
          />
          <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
        </>
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}

      {editing ? <EditSchedule uuid={editing} meta={meta} onClose={() => setEditing(null)} /> : null}
      {running ? <RunNowDialog schedule={running} onClose={() => setRunning(null)} /> : null}
      <ConfirmDialog
        open={archiving !== null}
        tone="danger"
        title={t('adminRevenue.reports.archiveTitle', { name: archiving?.name ?? '' })}
        description={t('adminRevenue.reports.archiveText')}
        confirmLabel={t('adminRevenue.reports.archive')}
        loading={archive.isPending}
        onCancel={() => setArchiving(null)}
        onConfirm={() =>
          archiving &&
          archive.mutate(archiving.uuid, {
            onSuccess: (message) => {
              toast.show({ title: message ?? t('adminRevenue.reports.archivedToast'), tone: 'success' })
              setArchiving(null)
            },
            onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }),
          })
        }
      />
    </section>
  )
}

/** Loads the schedule with its recipients before the form opens. */
function EditSchedule({ uuid, meta, onClose }: { uuid: string; meta: ReportTypesPayload; onClose: () => void }) {
  const { t } = useTranslation()
  const query = useReportSchedule(uuid)
  if (query.data) return <ScheduleFormDialog meta={meta} schedule={query.data} onClose={onClose} />
  return (
    <Dialog open title={t('adminRevenue.reports.form.editTitle')} closeLabel={t('ui.close')} onClose={onClose}>
      <QueryStates inline skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
    </Dialog>
  )
}

/** "Run now": the latest completed period, or a chosen one (not in the future). */
function RunNowDialog({ schedule, onClose }: { schedule: ReportSchedule; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const run = useAdminWrite((body: { from?: string; to?: string }) => ({ path: `/admin/reports/schedules/${schedule.uuid}/run`, method: 'POST', body }))
  const errors = fieldErrors(run.error)
  const failure = formError(run.error, t('auth.genericError'), t('auth.networkError'))
  const half = (from === '') !== (to === '')
  const reversed = from !== '' && to !== '' && from > to
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (half || reversed) return
    run.mutate(from && to ? { from, to } : {}, {
      onSuccess: (message) => {
        toast.show({ title: message ?? t('adminRevenue.reports.queued'), tone: 'success' })
        onClose()
      },
    })
  }
  return (
    <Dialog open title={t('adminRevenue.reports.runTitle', { name: schedule.name })} description={t('adminRevenue.reports.runHint')} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="run-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('adminBusiness.filters.from')} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} error={errors.from} />
          <Input
            label={t('adminBusiness.filters.to')}
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            error={half ? t('adminRevenue.reports.bothDates') : reversed ? t('adminBusiness.filters.invalidRange') : errors.to}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" icon={Play} loading={run.isPending} data-testid="run-submit">
            {t('adminRevenue.reports.runNow')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function RunsSection({ meta }: { meta: ReportTypesPayload }) {
  const { t } = useTranslation()
  const toast = useToast()
  const labels = useLabels()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState<string | null>(null)
  const query = useReportRuns({ status, page })
  const download = async (run: ReportRun) => {
    setBusy(run.uuid)
    try {
      await downloadReportRun(run)
    } catch (error) {
      toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }
  const knownTypes = new Set(meta.types.map((entry) => entry.type))

  const columns: TableColumn<ReportRun>[] = [
    {
      key: 'schedule',
      header: t('adminRevenue.reports.report'),
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-foreground">{row.schedule?.name ?? '—'}</span>
          <span className="truncate text-xs text-muted">{row.schedule && knownTypes.has(row.schedule.type) ? labels.type(row.schedule.type) : (row.schedule?.type ?? '')}</span>
        </span>
      ),
    },
    { key: 'period', header: t('adminRevenue.reports.period'), hideBelow: 'md', cell: (row) => labels.period(row) },
    { key: 'trigger', header: t('adminRevenue.reports.trigger'), hideBelow: 'lg', cell: (row) => t(`adminRevenue.reports.triggers.${row.trigger}`, { defaultValue: row.trigger }) },
    {
      key: 'status',
      header: t('adminRevenue.reports.status'),
      cell: (row) => (
        <span className="flex flex-col items-start gap-1">
          <Badge tone={RUN_TONE[row.status] ?? 'neutral'}>{t(`adminRevenue.runStatuses.${row.status}`, { defaultValue: row.status })}</Badge>
          {row.error_code ? <span className="text-xs text-muted">{t(`adminRevenue.reasons.${row.error_code}`, { defaultValue: row.error_code })}</span> : null}
        </span>
      ),
    },
    {
      key: 'delivery',
      header: t('adminRevenue.reports.delivered'),
      hideBelow: 'lg',
      cell: (row) =>
        row.recipients_notified === null && row.recipients_skipped === null
          ? '—'
          : t('adminRevenue.reports.deliveredLine', { notified: row.recipients_notified ?? 0, skipped: row.recipients_skipped ?? 0 }),
    },
    { key: 'created', header: t('adminRevenue.reports.created'), hideBelow: 'lg', className: 'whitespace-nowrap', cell: (row) => labels.dateTime(row.completed_at ?? row.created_at) },
    {
      key: 'download',
      header: <span className="sr-only">{t('adminRevenue.reports.download')}</span>,
      align: 'right',
      cell: (row) =>
        row.downloadable ? (
          <Button
            size="sm"
            variant="secondary"
            icon={Download}
            loading={busy === row.uuid}
            onClick={() => void download(row)}
            aria-label={t('adminRevenue.reports.downloadNamed', { name: row.schedule?.name ?? '', format: row.format.toUpperCase() })}
            data-testid={`download-${row.uuid}`}
          >
            {row.format.toUpperCase()}
          </Button>
        ) : null,
    },
  ]

  return (
    <section aria-labelledby="runs-heading" className="flex min-w-0 flex-col gap-3" data-testid="report-runs">
      <div className="flex flex-col gap-1">
        <h2 id="runs-heading" className="text-lg font-semibold text-foreground">
          {t('adminRevenue.reports.history')}
        </h2>
        <p className="text-sm text-muted">{t('adminRevenue.reports.historyHint')}</p>
      </div>
      <FilterBar label={t('adminRevenue.reports.runFilters')}>
        <Select
          label={t('adminRevenue.reports.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminRevenue.reports.anyStatus')}</option>
          {RUN_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`adminRevenue.runStatuses.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.data ? (
        <>
          <Table<ReportRun> caption={t('adminRevenue.reports.history')} columns={columns} rows={query.data.items} rowKey={(row) => row.uuid} empty={{ title: t('adminRevenue.reports.noRuns') }} />
          <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
        </>
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </section>
  )
}
