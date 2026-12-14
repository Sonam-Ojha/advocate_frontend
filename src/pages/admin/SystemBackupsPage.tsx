import { CalendarClock, DatabaseBackup, FolderArchive, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, FilterBar, PageHeader, Pagination, QueryStates, Select, StatCard, Table, useToast, type TableColumn, type Tone } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import { formatBytes, shortChecksum } from '@/features/admin/system/format'
import { useSystemBackups } from '@/features/admin/system/queries'
import { SystemSettingsForm } from '@/features/admin/system/SettingsForm'
import type { BackupRun, BackupStatus, BackupType } from '@/features/admin/system/types'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'

const STATUSES: BackupStatus[] = ['queued', 'running', 'succeeded', 'failed']
const TYPES: BackupType[] = ['database', 'files']
const STATUS_TONES: Record<BackupStatus, Tone> = { queued: 'neutral', running: 'primary', succeeded: 'success', failed: 'danger' }

/**
 * Super Admin: backups (Phase 19, D8, docs/BACKUPS.md). The list of backup runs, the last success and the schedule; "Back up now" (reason
 * + password again) and verify. There is no download and no restore here: restore is a server procedure.
 */
export function SystemBackupsPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const editable = can('system.edit')
  const [status, setStatus] = useState<BackupStatus | ''>('')
  const [type, setType] = useState<BackupType | ''>('')
  const [page, setPage] = useState(1)
  const [starting, setStarting] = useState(false)
  const query = useSystemBackups({ status, type, page })
  const backUp = useControlWrite((vars: { reason: string }) => ({ path: '/admin/system/backups', method: 'POST', body: vars }))
  const verify = useControlWrite((uuid: string) => ({ path: `/admin/system/backups/${uuid}/verify`, method: 'POST' }))
  const b = 'adminSystem.backups'
  const lang = i18n.resolvedLanguage
  const date = (iso: string | null) => formatDateTime(iso, lang)

  const runVerify = (uuid: string) =>
    verify.mutate(uuid, {
      onSuccess: ({ message, data }) => {
        const result = (data as BackupRun | undefined)?.verify_result
        toast.show({ title: message ?? (result ? t(`${b}.verifyResults.${result}`) : ''), tone: result === 'ok' ? 'success' : 'warning' })
      },
      onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }),
    })

  const columns: TableColumn<BackupRun>[] = [
    {
      key: 'when',
      header: t(`${b}.columns.when`),
      cell: (row) => (
        <div className="flex min-w-36 flex-col gap-1">
          <span>{date(row.started_at ?? row.created_at)}</span>
          {row.pruned_at ? <span className="text-xs text-muted">{t(`${b}.pruned`, { date: date(row.pruned_at) })}</span> : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: t(`${b}.columns.status`),
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <Badge tone={STATUS_TONES[row.status]}>{t(`${b}.statuses.${row.status}`)}</Badge>
          {row.error_code ? <span className="text-xs text-danger-strong">{t(`${b}.errorCodes.${row.error_code}`, { defaultValue: row.error_code })}</span> : null}
        </div>
      ),
    },
    { key: 'type', header: t(`${b}.columns.type`), hideBelow: 'md', cell: (row) => t(`${b}.types.${row.type}`) },
    { key: 'size', header: t(`${b}.columns.size`), align: 'right', cell: (row) => <span className="tabular-nums">{row.size_bytes === null ? '—' : formatBytes(row.size_bytes, lang)}</span> },
    {
      key: 'checksum',
      header: t(`${b}.columns.checksum`),
      hideBelow: 'lg',
      cell: (row) => (
        <code className="text-xs" title={row.checksum_sha256 ?? undefined}>
          {shortChecksum(row.checksum_sha256)}
        </code>
      ),
    },
    {
      key: 'by',
      header: t(`${b}.columns.by`),
      hideBelow: 'lg',
      cell: (row) => row.triggered_by?.name ?? (row.trigger === 'schedule' ? t(`${b}.scheduled`) : '—'),
    },
    {
      key: 'verify',
      header: t(`${b}.columns.verify`),
      cell: (row) => (
        <div className="flex min-w-32 flex-col items-start gap-1">
          {row.verify_result ? (
            <Badge tone={row.verify_result === 'ok' ? 'success' : 'danger'}>{t(`${b}.verifyResults.${row.verify_result}`)}</Badge>
          ) : null}
          {row.verified_at ? <span className="text-xs text-muted">{t(`${b}.verified`, { date: date(row.verified_at) })}</span> : null}
          {editable && row.status === 'succeeded' && !row.pruned_at ? (
            <Button size="sm" variant="secondary" icon={ShieldCheck} loading={verify.isPending && verify.variables === row.uuid} onClick={() => runVerify(row.uuid)}>
              {t(`${b}.verify`)}
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  const data = query.data

  return (
    <div className="flex flex-col gap-6" data-testid="system-backups">
      <PageHeader
        title={t(`${b}.title`)}
        description={t(`${b}.description`)}
        actions={
          editable ? (
            <Button icon={DatabaseBackup} disabled={data?.in_progress} onClick={() => setStarting(true)}>
              {t(`${b}.backUpNow`)}
            </Button>
          ) : undefined
        }
      />
      <Alert tone="info">{t(`${b}.restoreNotice`)}</Alert>
      {data?.in_progress ? (
        <Alert tone="warning" role="status">
          {t(`${b}.inProgress`)}
        </Alert>
      ) : null}

      {data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard
            icon={DatabaseBackup}
            tone={data.last_success ? 'success' : 'warning'}
            label={t(`${b}.lastSuccess`)}
            value={<span className="text-lg">{data.last_success ? date(data.last_success.finished_at ?? data.last_success.created_at) : t(`${b}.noSuccess`)}</span>}
            footer={data.last_success?.size_bytes != null ? formatBytes(data.last_success.size_bytes, lang) : undefined}
          />
          <StatCard
            icon={CalendarClock}
            tone={data.settings.enabled ? 'primary' : 'warning'}
            label={t(`${b}.schedule`)}
            value={
              <span className="text-lg">
                {data.settings.enabled ? t(`${b}.scheduleOn`, { hour: String(data.settings.hour).padStart(2, '0'), days: data.settings.retention_days }) : t(`${b}.scheduleOff`)}
              </span>
            }
            footer={t(`${b}.driver`, { driver: data.driver })}
          />
          <StatCard icon={FolderArchive} tone="neutral" label={t(`${b}.files`)} value={<span className="text-lg">{t(data.settings.include_files ? `${b}.filesOn` : `${b}.filesOff`)}</span>} />
        </div>
      ) : null}

      <FilterBar label={t(`${b}.title`)}>
        <Select
          label={t(`${b}.filters.status`)}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as BackupStatus | '')
            setPage(1)
          }}
        >
          <option value="">{t('adminSystem.common.all')}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`${b}.statuses.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t(`${b}.filters.type`)}
          value={type}
          onChange={(event) => {
            setType(event.target.value as BackupType | '')
            setPage(1)
          }}
        >
          <option value="">{t('adminSystem.common.all')}</option>
          {TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`${b}.types.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>

      {data ? (
        <Table<BackupRun>
          caption={t(`${b}.caption`)}
          columns={columns}
          rows={data.items}
          rowKey={(row) => row.uuid}
          loading={query.isFetching && query.isPlaceholderData}
          empty={{ icon: DatabaseBackup, title: t(`${b}.empty`) }}
          footer={data.pagination.last_page > 1 ? <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} /> : undefined}
        />
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}

      <SystemSettingsForm group="backups" title={t(`${b}.settingsTitle`)} help={t(`${b}.settingsHelp`)} fields={['enabled', 'hour', 'retention_days', 'include_files']} />

      <ReasonDialog
        open={starting}
        title={t(`${b}.backUpTitle`)}
        description={t(`${b}.backUpHelp`)}
        confirmLabel={t(`${b}.backUpConfirm`)}
        loading={backUp.isPending}
        error={backUp.error}
        onConfirm={(reason) =>
          backUp.mutate(
            { reason },
            {
              onSuccess: ({ message }) => {
                setStarting(false)
                toast.show({ title: message ?? t(`${b}.inProgress`), tone: 'success' })
              },
            },
          )
        }
        onCancel={() => {
          setStarting(false)
          backUp.reset()
        }}
      />
    </div>
  )
}
