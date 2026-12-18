import { Activity, UserCheck, UserMinus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  FilterBar,
  Input,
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
import { useAssignReport, useModActivity, useModerators, useSetPriority } from './queries'
import { PRIORITY_TONE, actionLabel } from './format'
import { REPORT_PRIORITIES, type ModPriority, type ModReport } from './types'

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
