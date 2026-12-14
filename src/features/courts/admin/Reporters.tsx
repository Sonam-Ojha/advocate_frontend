import { Ban, Megaphone, ShieldCheck, Trash2, Undo2, Users } from 'lucide-react'
import { useAdminAccess } from '@/features/admin/access'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, EmptyState, FilterBar, Input, Pagination, SearchField, SectionHeader, Select, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { RoomStatusBadge, SourceBadge } from '../components'
import { describeItem, roomLabel } from '../format'
import { useAdminCourtUpdates, useCourtReporters, useRemoveCourtUpdate, useReporterMutations } from './queries'
import type { CourtReporterRow } from './types'

/** Who may report on the live board: approve advocates (when approval is required) or block someone who misreports. */
export function CourtReportersAdmin() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])
  const query = useCourtReporters({ search: q, status, page })
  const data = query.data

  return (
    <div className="flex flex-col gap-4" data-testid="courts-reporters">
      {data ? <Alert tone="info">{t(`adminCourts.reporters.mode.${data.reporting_mode}`)}</Alert> : null}
      <FilterBar>
        <SearchField label={t('adminCourts.reporters.search')} showLabel placeholder={t('adminCourts.reporters.searchPlaceholder')} value={search} onChange={setSearch} className="lg:min-w-72 lg:flex-1" />
        <Select
          label={t('adminCourts.reporters.filter')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminCourts.reporters.all')}</option>
          <option value="approved">{t('adminCourts.reporters.status.approved')}</option>
          <option value="blocked">{t('adminCourts.reporters.status.blocked')}</option>
          <option value="undecided">{t('adminCourts.reporters.status.undecided')}</option>
        </Select>
      </FilterBar>
      <QueryState skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title={t('adminCourts.reporters.emptyTitle')} description={t('adminCourts.reporters.empty')} as="h2" />
        </Card>
      ) : null}
      {data && data.items.length > 0 ? (
        <Card>
          <ul className="divide-y divide-border">
            {data.items.map((row) => (
              <ReporterRow key={row.uuid} row={row} />
            ))}
          </ul>
        </Card>
      ) : null}
      {data ? <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} /> : null}
    </div>
  )
}

function ReporterRow({ row }: { row: CourtReporterRow }) {
  const canEdit = useAdminAccess().can('courts.edit')
  const { t, i18n } = useTranslation()
  const { decide, clear } = useReporterMutations()
  const [blocking, setBlocking] = useState(false)
  const toast = useToast()
  const saved = () => void toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
  const [reason, setReason] = useState('')
  const errors = fieldErrors(decide.error)
  const message = requestError(decide.error, t)
  const status = row.decision?.status ?? 'undecided'

  return (
    <li className="flex flex-col gap-3 px-5 py-4" data-testid="reporter-row">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          <p className="text-sm font-medium break-words text-foreground">{row.name}</p>
          <p className="text-xs break-all text-muted">{[row.phone, row.email].filter(Boolean).join(' · ')}</p>
          <p className="mt-1 text-xs text-muted">
            {t('adminCourts.reporters.reports', { count: row.reports })}
            {row.last_report_at ? ` · ${t('adminCourts.reporters.lastReport', { when: formatDateTime(row.last_report_at, i18n.resolvedLanguage) })}` : ''}
          </p>
          {row.decision?.reason ? <p className="mt-1 text-xs break-words text-muted">{t('adminCourts.reporters.reason', { reason: row.decision.reason })}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status === 'approved' ? 'success' : status === 'blocked' ? 'danger' : 'neutral'}>{t(`adminCourts.reporters.status.${status}`)}</Badge>
          <Badge tone={row.state === 'allowed' ? 'success' : 'warning'}>{t(`adminCourts.reporters.state.${row.state}`)}</Badge>
        </div>
      </div>
      {message && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {blocking ? (
        <div className="flex flex-col gap-3 rounded-control border border-border p-4">
          <Input label={t('adminCourts.reporters.blockReason')} hint={t('adminCourts.reporters.blockReasonHint')} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              size="sm"
              icon={Ban}
              loading={decide.isPending}
              disabled={reason.trim() === ''}
              onClick={() =>
                decide.mutate(
                  { uuid: row.uuid, status: 'blocked', reason: reason.trim() },
                  {
                    onSuccess: () => {
                      setBlocking(false)
                      saved()
                    },
                  },
                )
              }
            >
              {t('adminCourts.reporters.block')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setBlocking(false)}>
              {t('practice.cancel')}
            </Button>
          </div>
        </div>
      ) : !canEdit ? null : (
        <div className="flex flex-wrap gap-2">
          {status !== 'approved' ? (
            <Button variant="secondary" size="sm" icon={ShieldCheck} loading={decide.isPending} onClick={() => decide.mutate({ uuid: row.uuid, status: 'approved' }, { onSuccess: saved })}>
              {t('adminCourts.reporters.approve')}
            </Button>
          ) : null}
          {status !== 'blocked' ? (
            <Button variant="ghost" size="sm" icon={Ban} onClick={() => setBlocking(true)}>
              {t('adminCourts.reporters.block')}
            </Button>
          ) : null}
          {row.decision ? (
            <Button variant="ghost" size="sm" icon={Undo2} loading={clear.isPending} onClick={() => clear.mutate(row.uuid, { onSuccess: saved })}>
              {t('adminCourts.reporters.clear')}
            </Button>
          ) : null}
        </div>
      )}
    </li>
  )
}

/** Recent board reports, newest first: remove one that is wrong or abusive (the room falls back to the report before it). */
export function CourtReportsAdmin() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [page, setPage] = useState(1)
  const query = useAdminCourtUpdates(page)
  const remove = useRemoveCourtUpdate()
  const toast = useToast()
  const data = query.data

  return (
    <div className="flex flex-col gap-4" data-testid="courts-reports">
      <SectionHeader title={t('adminCourts.tabs.reports')} description={t('adminCourts.reports.intro')} />
      <QueryState skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={Megaphone} title={t('adminCourts.reports.emptyTitle')} description={t('adminCourts.reports.empty')} as="h2" />
        </Card>
      ) : null}
      {data && data.items.length > 0 ? (
        <Card>
          <CardBody className="p-0">
            <ul className="divide-y divide-border">
              {data.items.map((update) => (
                <li key={update.uuid} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" data-testid="report-row">
                  <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                      <span className="break-words">{describeItem(update, t) || t(`courts.roomStatus.${update.status}`)}</span>
                      {describeItem(update, t) ? null : <RoomStatusBadge status={update.status} />}
                    </p>
                    <p className="mt-0.5 text-sm break-words text-muted">{roomLabel(update.courtroom)}</p>
                    <p className="mt-0.5 text-xs break-words text-muted">
                      {[
                        formatDate(update.board_date, lang),
                        formatDateTime(update.reported_at, lang),
                        update.reported_by ? t('courts.board.reportedBy', { name: update.reported_by.name }) : null,
                        update.note,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SourceBadge source={update.source} providerLabel={update.provider_label} />
                    <ConfirmAction
                      label={t('adminCourts.reports.remove')}
                      question={t('adminCourts.reports.removeQuestion')}
                      confirmLabel={t('adminCourts.reports.remove')}
                      icon={Trash2}
                      variant="danger"
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(update.uuid, { onSuccess: () => void toast.show({ title: t('ui.feedback.deleted'), tone: 'success' }) })}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
      {data ? <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} /> : null}
    </div>
  )
}
