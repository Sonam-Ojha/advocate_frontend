import { Ban, Check, EyeOff, Gavel, MessageSquareOff, ShieldCheck, TriangleAlert, Undo2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Input, Select, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors } from '@/features/auth/formErrors'
import { errorText } from '@/features/chat/format'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'
import { useLiftRestriction } from './queries'
import { actionLabel } from './format'
import type { ModAction, ModReport, ModRestriction, ModUserRecord, ReportActionInput, ReportActionKind } from './types'

/** What the report pointed at, as copied when it was made (text only; never the rest of the conversation). */
export function SnapshotView({ report }: { report: Pick<ModReport, 'type' | 'snapshot'> }) {
  const { t } = useTranslation()
  const snapshot = report.snapshot ?? {}
  const text = (key: string) => (typeof snapshot[key] === 'string' ? (snapshot[key] as string) : null)
  const files = Array.isArray(snapshot.files) ? (snapshot.files as unknown[]).map((file) => (typeof file === 'string' ? file : typeof file === 'object' && file && 'name' in file ? String((file as { name: unknown }).name) : '')) : []
  const heading = text('title') ?? text('name')
  const body = text('text') ?? text('description')
  return (
    <div className="flex flex-col gap-2 rounded-control border border-border bg-surface-muted p-3" data-testid="report-snapshot">
      <p className="text-xs font-medium text-muted">{t('moderation.snapshot.label', { type: t(`moderation.subjects.${report.type}`) })}</p>
      {heading ? <p className="text-sm font-semibold break-words text-foreground">{heading}</p> : null}
      {body ? <p className="text-sm break-words whitespace-pre-line text-foreground">{body}</p> : null}
      {files.filter(Boolean).length > 0 ? <p className="text-xs text-muted">{t('moderation.snapshot.files', { names: files.filter(Boolean).join(', ') })}</p> : null}
      {!heading && !body && files.length === 0 ? <p className="text-sm text-muted">{t('moderation.snapshot.empty')}</p> : null}
    </div>
  )
}

const ACTIONS: { value: ReportActionKind; icon: typeof Check }[] = [
  { value: 'dismiss', icon: X },
  { value: 'remove_content', icon: EyeOff },
  { value: 'warn', icon: TriangleAlert },
  { value: 'restrict', icon: MessageSquareOff },
  { value: 'suspend', icon: Ban },
]

/**
 * The moderator's decision: an action, a reason (required, kept in the audit log) and, for
 * restrictions and suspensions, what is restricted and for how many days (empty = until lifted).
 * Destructive actions ask for confirmation first.
 */
export function ActionForm({
  actions = ACTIONS.map((item) => item.value),
  pending,
  error,
  onSubmit,
}: {
  actions?: ReportActionKind[]
  pending: boolean
  error: unknown
  onSubmit: (input: ReportActionInput) => void
}) {
  const { t } = useTranslation()
  const [action, setAction] = useState<ReportActionKind>(actions[0])
  const [reason, setReason] = useState('')
  const [kind, setKind] = useState<'community' | 'messaging'>('community')
  const [days, setDays] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [reasonMissing, setReasonMissing] = useState(false)
  const errors = fieldErrors(error)
  const destructive = action !== 'dismiss'
  const general = errorText(error, t)

  const input = (): ReportActionInput => ({
    action,
    reason: reason.trim(),
    ...(action === 'restrict' ? { kind } : {}),
    ...((action === 'restrict' || action === 'suspend') && days.trim() !== '' ? { days: Number(days) } : {}),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (reason.trim().length < 3) {
      setReasonMissing(true)
      return
    }
    if (destructive && !confirming) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    onSubmit(input())
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="moderation-action-form">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-foreground">{t('moderation.action.label')}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ACTIONS.filter((item) => actions.includes(item.value)).map((item) => (
            <label
              key={item.value}
              className="flex cursor-pointer items-center gap-2 rounded-control border border-border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary-soft"
            >
              <input
                type="radio"
                name="moderation-action"
                value={item.value}
                checked={action === item.value}
                onChange={() => {
                  setAction(item.value)
                  setConfirming(false)
                }}
                className="accent-primary"
              />
              <item.icon size={16} aria-hidden className="text-muted" />
              {t(`moderation.action.${item.value}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {action === 'restrict' ? (
        <Select label={t('moderation.action.kind')} value={kind} onChange={(event) => setKind(event.target.value as 'community' | 'messaging')} error={errors.kind}>
          <option value="community">{t('moderation.restrictionKinds.community')}</option>
          <option value="messaging">{t('moderation.restrictionKinds.messaging')}</option>
        </Select>
      ) : null}
      {action === 'restrict' || action === 'suspend' ? (
        <Input label={t('moderation.action.days')} hint={t('moderation.action.daysHint')} type="number" min={1} max={3650} inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value)} error={errors.days} />
      ) : null}
      <Textarea
        label={t('moderation.action.reason')}
        hint={t('moderation.action.reasonHint')}
        required
        rows={3}
        maxLength={1000}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value)
          setReasonMissing(false)
        }}
        error={reasonMissing ? t('moderation.action.reasonRequired') : errors.reason}
      />
      {general ? (
        <Alert tone="danger" role="alert">
          {general}
        </Alert>
      ) : null}
      {confirming ? (
        <Alert tone="warning" role="alert" title={t('moderation.action.confirmTitle')}>
          {t(`moderation.action.confirm.${action}`)}
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {confirming ? (
          <Button variant="secondary" onClick={() => setConfirming(false)}>
            {t('chat.cancel')}
          </Button>
        ) : null}
        <Button type="submit" variant={destructive ? 'danger' : 'primary'} icon={Gavel} loading={pending}>
          {confirming ? t('moderation.action.confirmSubmit') : t('moderation.action.submit')}
        </Button>
      </div>
    </form>
  )
}

function RestrictionRow({ restriction }: { restriction: ModRestriction }) {
  const { t, i18n } = useTranslation()
  const lift = useLiftRestriction()
  const toast = useToast()
  const { can } = useAdminAccess()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <li className="flex flex-col gap-2 py-3" data-testid="restriction">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={restriction.active ? 'danger' : 'neutral'}>{t(`moderation.restrictionKinds.${restriction.kind}`)}</Badge>
        <span className="text-xs text-muted">
          {restriction.active
            ? restriction.ends_at
              ? t('moderation.record.until', { date: formatDateTime(restriction.ends_at, i18n.resolvedLanguage) })
              : t('moderation.record.untilLifted')
            : restriction.lifted_at
              ? t('moderation.record.lifted', { date: formatDateTime(restriction.lifted_at, i18n.resolvedLanguage) })
              : t('moderation.record.ended')}
        </span>
        {restriction.active && !open && can('moderation.edit') ? (
          <Button size="sm" variant="secondary" icon={Undo2} className="ml-auto" onClick={() => setOpen(true)}>
            {t('moderation.record.lift')}
          </Button>
        ) : null}
      </div>
      {restriction.reason ? <p className="text-sm break-words text-foreground">{restriction.reason}</p> : null}
      {open ? (
        <div className="flex flex-col gap-2 rounded-control bg-surface-muted p-3">
          <Input label={t('moderation.action.reason')} value={reason} onChange={(event) => setReason(event.target.value)} error={fieldErrors(lift.error).reason} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              {t('chat.cancel')}
            </Button>
            <Button
              size="sm"
              icon={ShieldCheck}
              disabled={reason.trim().length < 3}
              loading={lift.isPending}
              onClick={() =>
                lift.mutate(
                  { restriction: restriction.uuid, reason: reason.trim() },
                  {
                    onSuccess: () => {
                      setOpen(false)
                      toast.show({ title: t('ui.feedback.done'), tone: 'success' })
                    },
                  },
                )
              }
            >
              {t('moderation.record.liftSubmit')}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

export function HistoryList({ items, showTarget = false }: { items: ModAction[]; showTarget?: boolean }) {
  const { t, i18n } = useTranslation()
  if (items.length === 0) return <p className="text-sm text-muted">{t('moderation.history.empty')}</p>
  return (
    <ul className="flex flex-col divide-y divide-border">
      {items.map((item) => (
        <li key={item.uuid} className="flex flex-col gap-1 py-3" data-testid="moderation-history">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="primary">{actionLabel(t, item.action)}</Badge>
            {showTarget && item.target ? (
              <Link to={paths.admin.moderationUser(item.target.uuid)} className="font-medium text-primary hover:underline">
                {item.target.name}
              </Link>
            ) : null}
            <span className="text-xs text-muted">
              {[item.moderator, item.created_at ? formatDateTime(item.created_at, i18n.resolvedLanguage) : null].filter(Boolean).join(' · ')}
            </span>
          </p>
          {item.reason ? <p className="text-sm break-words text-foreground">{item.reason}</p> : null}
        </li>
      ))}
    </ul>
  )
}

/** A person's moderation record: status, counts, restrictions (with Lift) and history. */
export function UserRecordView({ record }: { record: ModUserRecord }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader title={t('moderation.record.restrictions')} description={t('moderation.record.counts', { reports: record.reports_against, warnings: record.warnings })} />
        <CardBody>
          {record.restrictions.length === 0 ? (
            <p className="text-sm text-muted">{t('moderation.record.noRestrictions')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {record.restrictions.map((restriction) => (
                <RestrictionRow key={restriction.uuid} restriction={restriction} />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t('moderation.record.history')} />
        <CardBody>
          <HistoryList items={record.history} />
        </CardBody>
      </Card>
    </div>
  )
}
