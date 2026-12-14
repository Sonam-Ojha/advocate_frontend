import { Activity, Scale, UserCheck, UserMinus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  FilterBar,
  Input,
  Pagination,
  QueryStates,
  Select,
  Table,
  useToast,
  type TableColumn,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useAuth } from '@/features/auth/context'
import { fieldErrors } from '@/features/auth/formErrors'
import { errorText } from '@/features/chat/format'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'
import { useAssignReport, useModActivity, useModAppeals, useModerators, useSetPriority } from './queries'
import { APPEAL_TONE, PRIORITY_TONE, actionLabel, subjectLine } from './format'
import { APPEAL_STATUSES, REPORT_PRIORITIES, type AppealStatus, type ModAppeal, type ModPriority, type ModReport } from './types'

export function PriorityBadge({ priority }: { priority: ModPriority | undefined }) {
  const { t } = useTranslation()
  if (!priority) return null
  return (
    <Badge tone={PRIORITY_TONE[priority]} data-testid="report-priority">
      {t(`adminModerationQueue.priorities.${priority}`)}
    </Badge>
  )
}

/**
 * Priority and assignment of one open report (Phase 16). The priority comes from the reason until a moderator sets it;
 * a report can be assigned to any active admin who may act on reports (the server checks). Read-only without
 * `moderation.edit` or once the report is closed.
 */
export function QueueCard({ report }: { report: ModReport }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const { user } = useAuth()
  const toast = useToast()
  const editable = can('moderation.edit') && report.status === 'open'
  const [priority, setPriority] = useState<ModPriority>(report.priority ?? 'normal')
  const [reason, setReason] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [moderator, setModerator] = useState('')
  const savePriority = useSetPriority(report.uuid)
  const assign = useAssignReport(report.uuid)
  const moderators = useModerators(choosing)
  const assignee = report.assigned_to ?? null
  const mine = Boolean(user && assignee?.uuid === user.uuid)
  const assignError = errorText(assign.error, t)
  const priorityErrors = fieldErrors(savePriority.error)
  const priorityError = errorText(savePriority.error, t)

  const doAssign = (target: string | null) =>
    assign.mutate(target, {
      onSuccess: () => {
        setChoosing(false)
        setModerator('')
        toast.show({ title: target ? t('adminModerationQueue.queue.assigned') : t('adminModerationQueue.queue.unassigned'), tone: 'success' })
      },
    })

  return (
    <Card data-testid="report-queue">
      <CardHeader title={t('adminModerationQueue.queue.title')} description={t('adminModerationQueue.queue.hint')} />
      <CardBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
            <span className="font-medium">{t('adminModerationQueue.queue.priority')}</span>
            <PriorityBadge priority={report.priority} />
            {report.priority_source ? <span className="text-xs text-muted">{t(`adminModerationQueue.queue.source.${report.priority_source}`)}</span> : null}
          </p>
          {editable ? (
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
              <Select label={t('adminModerationQueue.queue.setPriority')} value={priority} onChange={(event) => setPriority(event.target.value as ModPriority)} error={priorityErrors.priority}>
                {REPORT_PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {t(`adminModerationQueue.priorities.${value}`)}
                  </option>
                ))}
              </Select>
              <Input label={t('adminModerationQueue.queue.priorityReason')} value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={priorityErrors.reason} />
              <Button
                variant="secondary"
                loading={savePriority.isPending}
                disabled={priority === report.priority && report.priority_source === 'moderator'}
                onClick={() =>
                  savePriority.mutate(
                    { priority, ...(reason.trim() ? { reason: reason.trim() } : {}) },
                    {
                      onSuccess: () => {
                        setReason('')
                        toast.show({ title: t('adminModerationQueue.queue.prioritySaved'), tone: 'success' })
                      },
                    },
                  )
                }
              >
                {t('adminModerationQueue.queue.savePriority')}
              </Button>
            </div>
          ) : null}
          {priorityError && Object.keys(priorityErrors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {priorityError}
            </Alert>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
            <span className="font-medium">{t('adminModerationQueue.queue.assignee')}</span>
            <span data-testid="report-assignee">{assignee ? (mine ? t('adminModerationQueue.queue.you', { name: assignee.name }) : assignee.name) : t('adminModerationQueue.queue.nobody')}</span>
            {assignee && report.assigned_at ? <span className="text-xs text-muted">{formatDateTime(report.assigned_at, i18n.resolvedLanguage)}</span> : null}
          </p>
          {editable ? (
            <div className="flex flex-wrap gap-2">
              {!mine && user ? (
                <Button size="sm" icon={UserCheck} loading={assign.isPending && assign.variables === user.uuid} onClick={() => doAssign(user.uuid)}>
                  {t('adminModerationQueue.queue.assignMe')}
                </Button>
              ) : null}
              {!choosing ? (
                <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => setChoosing(true)}>
                  {t('adminModerationQueue.queue.choose')}
                </Button>
              ) : null}
              {assignee ? (
                <Button size="sm" variant="ghost" icon={UserMinus} loading={assign.isPending && assign.variables === null} onClick={() => doAssign(null)}>
                  {t('adminModerationQueue.queue.unassign')}
                </Button>
              ) : null}
            </div>
          ) : null}
          {choosing ? (
            <div className="grid grid-cols-1 items-end gap-3 rounded-control bg-surface-muted p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <Select label={t('adminModerationQueue.queue.moderator')} value={moderator} onChange={(event) => setModerator(event.target.value)} disabled={!moderators.data}>
                <option value="">{moderators.isPending ? t('ui.loading') : t('adminModerationQueue.queue.pick')}</option>
                {(moderators.data?.items ?? []).map((person) => (
                  <option key={person.uuid} value={person.uuid}>
                    {t('adminModerationQueue.queue.moderatorOption', { name: person.name, count: person.open_assigned })}
                  </option>
                ))}
              </Select>
              <Button size="sm" variant="ghost" onClick={() => setChoosing(false)}>
                {t('chat.cancel')}
              </Button>
              <Button size="sm" disabled={!moderator} loading={assign.isPending && assign.variables === moderator} onClick={() => doAssign(moderator)}>
                {t('adminModerationQueue.queue.assign')}
              </Button>
            </div>
          ) : null}
          {assignError ? (
            <Alert tone="danger" role="alert">
              {assignError}
            </Alert>
          ) : null}
        </div>
      </CardBody>
    </Card>
  )
}

/** This device's calendar date `YYYY-MM-DD`, `offsetDays` ago (the default range; the server counts in the platform timezone). */
function isoDay(offsetDays: number): string {
  const date = new Date()
  date.setDate(date.getDate() - offsetDays)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Moderator activity: actions per moderator over a date range (counts only; from the moderation history). */
export function ActivityPanel() {
  const { t, i18n } = useTranslation()
  const [from, setFrom] = useState(isoDay(29))
  const [to, setTo] = useState(isoDay(0))
  const query = useModActivity({ from, to })
  const data = query.data
  const language = i18n.resolvedLanguage
  type Row = NonNullable<typeof data>['items'][number]
  const columns: TableColumn<Row>[] = [
    { key: 'moderator', header: t('adminModerationQueue.activity.moderator'), cell: (row) => <span className="font-medium text-foreground">{row.moderator?.name ?? t('adminModerationQueue.activity.former')}</span> },
    { key: 'total', header: t('adminModerationQueue.activity.total'), align: 'right', cell: (row) => row.total },
    {
      key: 'actions',
      header: t('adminModerationQueue.activity.byAction'),
      hideBelow: 'md',
      cell: (row) => (
        <span className="flex flex-wrap gap-1">
          {Object.entries(row.by_action).map(([action, count]) => (
            <Badge key={action} tone="neutral">
              {actionLabel(t, action)} · {count}
            </Badge>
          ))}
        </span>
      ),
    },
    { key: 'last', header: t('adminModerationQueue.activity.last'), hideBelow: 'sm', className: 'whitespace-nowrap', cell: (row) => <span className="text-muted-strong">{formatDateTime(row.last_action_at, language)}</span> },
  ]
  return (
    <div className="flex flex-col gap-4" data-testid="moderation-activity">
      <FilterBar>
        <Input type="date" label={t('adminModerationQueue.activity.from')} value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
        <Input type="date" label={t('adminModerationQueue.activity.to')} value={to} min={from} onChange={(event) => setTo(event.target.value)} />
      </FilterBar>
      {query.isError ? (
        <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          {data && Object.keys(data.totals).length > 0 ? (
            <Card>
              <CardHeader title={t('adminModerationQueue.activity.totals')} description={t('adminModerationQueue.activity.timezone', { timezone: data.timezone })} />
              <CardBody>
                <ul className="flex flex-wrap gap-2">
                  {Object.entries(data.totals).map(([action, count]) => (
                    <li key={action}>
                      <Badge tone="primary">
                        {actionLabel(t, action)} · {count}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          <Table<Row>
            caption={t('adminModerationQueue.activity.title')}
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(row) => row.moderator?.uuid ?? 'former'}
            loading={query.isPending}
            empty={{ icon: Activity, title: t('adminModerationQueue.activity.empty') }}
          />
        </>
      )}
    </div>
  )
}

/** Appeals waiting for a decision (oldest first) and decided ones; a decision opens the appeal's page. */
export function AppealsPanel() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as AppealStatus | null) ?? 'pending'
  const subject = params.get('subject') ?? ''
  const page = Number(params.get('page') ?? 1) || 1
  const query = useModAppeals({ status, subject, page })
  const counts = query.data?.counts ?? {}
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  const language = i18n.resolvedLanguage
  const columns: TableColumn<ModAppeal>[] = [
    {
      key: 'appellant',
      header: t('adminModerationQueue.appeals.appellant'),
      cell: (appeal) => (
        <Link to={paths.admin.appeal(appeal.uuid)} className="font-medium text-foreground hover:text-primary hover:underline">
          {appeal.appellant?.name ?? t('adminModerationQueue.appeals.unknown')}
        </Link>
      ),
    },
    { key: 'subject', header: t('adminModerationQueue.appeals.subject'), cell: (appeal) => subjectLine(t, appeal) },
    {
      key: 'date',
      header: t('adminModerationQueue.appeals.sent'),
      hideBelow: 'sm',
      className: 'whitespace-nowrap',
      cell: (appeal) => <span className="text-muted-strong">{appeal.created_at ? formatDateTime(appeal.created_at, language) : '—'}</span>,
    },
    { key: 'status', header: t('adminModerationQueue.appeals.status'), align: 'right', cell: (appeal) => <Badge tone={APPEAL_TONE[appeal.status]}>{t(`adminModerationQueue.appealStatuses.${appeal.status}`)}</Badge> },
  ]
  return (
    <div className="flex flex-col gap-4" data-testid="moderation-appeals">
      <FilterBar>
        <Select label={t('adminModerationQueue.appeals.status')} value={status} onChange={(event) => set('status', event.target.value === 'pending' ? '' : event.target.value)}>
          {APPEAL_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t('adminModerationQueue.withCount', { label: t(`adminModerationQueue.appealStatuses.${value}`), count: counts[value] ?? 0 })}
            </option>
          ))}
        </Select>
        <Select label={t('adminModerationQueue.appeals.subject')} value={subject} onChange={(event) => set('subject', event.target.value)}>
          <option value="">{t('moderation.filters.all')}</option>
          <option value="restriction">{t('adminModerationQueue.appeals.subjects.restriction')}</option>
          <option value="action">{t('adminModerationQueue.appeals.subjects.action')}</option>
        </Select>
      </FilterBar>
      {query.isError ? (
        <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Table<ModAppeal>
          caption={t('adminModerationQueue.appeals.title')}
          columns={columns}
          rows={query.data?.items ?? []}
          rowKey={(appeal) => appeal.uuid}
          loading={query.isPending}
          empty={{ icon: Scale, title: t('adminModerationQueue.appeals.empty') }}
          footer={
            query.data && query.data.pagination.last_page > 1 ? (
              <Pagination
                page={query.data.pagination.page}
                lastPage={query.data.pagination.last_page}
                total={query.data.pagination.total}
                perPage={query.data.pagination.per_page}
                onChange={(value) => set('page', String(value))}
              />
            ) : undefined
          }
        />
      )}
    </div>
  )
}
