import { History, LogIn, NotebookPen, ShieldAlert } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Dialog, EmptyState, Input, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useAdminWrite } from '../queries'
import { ACCOUNT_TONE, DELETION_TONE, REQUEST_TONE, useLabel, VERIFICATION_TONE } from './format'
import type {
  AccountStatus,
  AdminNote,
  AdvocateVerificationState,
  DeletionRequestStatus,
  ModerationSummary,
  PersonAuditEntry,
  SignInEvent,
  VerificationRequestStatus,
} from './types'

export function AccountStatusBadge({ status }: { status: AccountStatus | null }) {
  const label = useLabel()
  if (!status) return null
  return <Badge tone={ACCOUNT_TONE[status] ?? 'neutral'}>{label('adminPeople.accountStatuses', status)}</Badge>
}

export function VerificationBadge({ status }: { status: AdvocateVerificationState }) {
  const label = useLabel()
  return <Badge tone={VERIFICATION_TONE[status] ?? 'neutral'}>{label('peopleAccount.verificationStates', status)}</Badge>
}

export function RequestStatusBadge({ status }: { status: VerificationRequestStatus }) {
  const label = useLabel()
  return <Badge tone={REQUEST_TONE[status] ?? 'neutral'}>{label('peopleAccount.requestStatuses', status)}</Badge>
}

export function DeletionStatusBadge({ status }: { status: DeletionRequestStatus }) {
  const label = useLabel()
  return <Badge tone={DELETION_TONE[status] ?? 'neutral'}>{label('peopleAccount.deletionStatuses', status)}</Badge>
}

/** Label / value pairs; empty values are left out. Values are plain text nodes. */
export function Facts({ items, testId }: { items: [string, ReactNode][]; testId?: string }) {
  const shown = items.filter(([, value]) => value !== null && value !== undefined && value !== '')
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]" data-testid={testId}>
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="font-medium text-muted-strong">{label}</dt>
          <dd className="break-words text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export interface ActionField {
  name: string
  label: string
  type?: 'textarea' | 'text' | 'number' | 'select' | 'date'
  required?: boolean
  /** Phase 17: earliest date of a `date` field (`YYYY-MM-DD`). */
  min?: string
  /** Minimum length of a required text (the server asks for 3 characters for reasons). */
  minLength?: number
  maxLength?: number
  initial?: string
  hint?: string
  options?: { value: string; label: string }[]
}

/**
 * A console action with its form (reason, message, …): posts the typed values (empty optional fields are left out,
 * numbers sent as numbers) through `useAdminWrite`, shows the server's message as a toast and closes. Re-authentication
 * is asked for by the API client when the server needs it.
 */
export function AdminActionDialog({
  title,
  description,
  notice,
  path,
  method = 'POST',
  fields,
  confirmLabel,
  danger = false,
  onClose,
  onDone,
}: {
  title: string
  description?: string
  notice?: ReactNode
  path: string
  /** Phase 17: the request method (POST by default; DELETE for a scheduled change that is cancelled). */
  method?: 'POST' | 'DELETE'
  fields: ActionField[]
  confirmLabel?: string
  danger?: boolean
  onClose: () => void
  onDone?: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((field) => [field.name, field.initial ?? ''])))
  const write = useAdminWrite(() => ({
    path,
    method,
    body: Object.fromEntries(
      fields
        .filter((field) => values[field.name].trim() !== '')
        .map((field) => [field.name, field.type === 'number' ? Number(values[field.name]) : values[field.name].trim()]),
    ),
  }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const ready = fields.every((field) => !field.required || values[field.name].trim().length >= (field.minLength ?? 1))
  const set = (name: string, value: string) => setValues((current) => ({ ...current, [name]: value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(undefined, {
      onSuccess: (message) => {
        toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
        onDone?.()
        onClose()
      },
    })
  }

  return (
    <Dialog open title={title} description={description} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="people-action-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {notice}
        {fields.map((field) =>
          field.type === 'select' ? (
            <Select key={field.name} label={field.label} value={values[field.name]} onChange={(e) => set(field.name, e.target.value)} error={errors[field.name]} hint={field.hint} required={field.required}>
              {(field.options ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          ) : field.type === 'text' || field.type === 'number' || field.type === 'date' ? (
            <Input
              key={field.name}
              label={field.label}
              type={field.type}
              min={field.type === 'number' ? 1 : field.type === 'date' ? field.min : undefined}
              value={values[field.name]}
              maxLength={field.maxLength}
              onChange={(e) => set(field.name, e.target.value)}
              error={errors[field.name]}
              hint={field.hint}
              required={field.required}
            />
          ) : (
            <Textarea
              key={field.name}
              label={field.label}
              value={values[field.name]}
              maxLength={field.maxLength ?? 1000}
              rows={3}
              onChange={(e) => set(field.name, e.target.value)}
              error={errors[field.name]}
              hint={field.hint}
              required={field.required}
            />
          ),
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={write.isPending} disabled={!ready}>
            {confirmLabel ?? t('adminConsole.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Sign-in history: time, type, method, channel, portal and reason only (no IP address or device). */
export function SignInHistoryCard({ events }: { events: SignInEvent[] }) {
  const { t, i18n } = useTranslation()
  const label = useLabel()
  return (
    <Card role="region" aria-labelledby="people-sign-ins">
      <CardHeader id="people-sign-ins" title={t('adminPeople.detail.signIns')} description={t('adminPeople.detail.signInsHelp')} />
      <CardBody>
        {events.length === 0 ? (
          <EmptyState icon={LogIn} title={t('adminPeople.detail.noSignIns')} as="h3" className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y divide-border" data-testid="sign-in-events">
            {events.map((event) => (
              <li key={event.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 basis-full font-medium text-foreground sm:flex-1">{label('adminPeople.signInTypes', event.type)}</span>
                {event.method ? <Badge tone="neutral">{label('adminPeople.signInMethods', event.method)}</Badge> : null}
                {event.portal ? <Badge tone="neutral">{label('adminPeople.portals', event.portal)}</Badge> : null}
                {event.reason ? <span className="text-xs text-muted">{label('adminPeople.signInReasons', event.reason)}</span> : null}
                <span className="text-xs whitespace-nowrap text-muted">{formatDateTime(event.occurred_at, i18n.resolvedLanguage)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

/** Internal notes: visible to admins only, never to the account holder. */
export function NotesCard({ notes, path, canAdd }: { notes: AdminNote[]; path: string; canAdd: boolean }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [body, setBody] = useState('')
  const write = useAdminWrite(() => ({ path, method: 'POST', body: { body: body.trim() } }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(undefined, {
      onSuccess: (message) => {
        setBody('')
        toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
      },
    })
  }
  return (
    <Card role="region" aria-labelledby="people-notes">
      <CardHeader id="people-notes" title={t('adminPeople.detail.notes')} description={t('adminPeople.detail.notesHelp')} />
      <CardBody className="flex flex-col gap-4">
        {canAdd ? (
          <form onSubmit={submit} className="flex flex-col gap-3" noValidate data-testid="note-form">
            {failure && Object.keys(errors).length === 0 ? (
              <Alert tone="danger" role="alert">
                {failure}
              </Alert>
            ) : null}
            <Textarea label={t('adminPeople.detail.newNote')} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={3} error={errors.body} />
            <Button type="submit" variant="secondary" icon={NotebookPen} className="self-start" loading={write.isPending} disabled={body.trim().length < 2}>
              {t('adminPeople.detail.addNote')}
            </Button>
          </form>
        ) : null}
        {notes.length === 0 ? (
          <p className="text-sm text-muted">{t('adminPeople.detail.noNotes')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border" data-testid="admin-notes">
            {notes.map((note) => (
              <li key={note.uuid} className="flex flex-col gap-1 py-2">
                <p className="text-sm break-words whitespace-pre-line text-foreground">{note.body}</p>
                <p className="text-xs text-muted">
                  {note.author?.name ?? '—'} · {formatDateTime(note.created_at, i18n.resolvedLanguage)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

/** Admin audit entries about the account (and its verification / deletion requests). */
export function AuditCard({ entries }: { entries: PersonAuditEntry[] }) {
  const { t, i18n } = useTranslation()
  const label = useLabel()
  const action = (value: string) => {
    const key = `adminPeople.auditActions.${value.replace(/\./g, '_')}`
    if (i18n.exists(key)) return t(key)
    return label('adminConsole.audit.actionNames', value)
  }
  return (
    <Card role="region" aria-labelledby="people-audit">
      <CardHeader id="people-audit" title={t('adminPeople.detail.audit')} description={t('adminPeople.detail.auditHelp')} />
      <CardBody>
        {entries.length === 0 ? (
          <EmptyState icon={History} title={t('adminPeople.detail.noAudit')} as="h3" className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y divide-border" data-testid="people-audit">
            {entries.map((entry) => (
              <li key={entry.uuid} className="flex flex-col gap-1 py-2 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{action(entry.action)}</span>
                  {entry.result !== 'succeeded' ? <Badge tone="warning">{label('adminConsole.audit.results', entry.result)}</Badge> : null}
                </p>
                {entry.reason ? <p className="break-words text-muted-strong">{entry.reason}</p> : null}
                <p className="text-xs text-muted">
                  {entry.admin?.name ?? t('adminConsole.audit.system')} · {formatDateTime(entry.created_at, i18n.resolvedLanguage)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

/** Open reports (counts by reason, never their content) and restrictions. */
export function ModerationCard({ moderation, action }: { moderation: ModerationSummary; action?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const label = useLabel()
  const reasons = Object.entries(moderation.open_reports_by_reason)
  return (
    <Card role="region" aria-labelledby="people-moderation">
      <CardHeader id="people-moderation" title={t('adminPeople.detail.moderation')} action={action} />
      <CardBody className="flex flex-col gap-4" data-testid="people-moderation">
        <Facts
          items={[
            [t('adminPeople.detail.openReports'), String(moderation.open_reports)],
            [t('adminPeople.detail.reportsTotal'), String(moderation.reports_total)],
            [t('adminPeople.detail.activeRestrictions'), String(moderation.active_restrictions)],
          ]}
        />
        {reasons.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label={t('adminPeople.detail.reportsByReason')}>
            {reasons.map(([reason, count]) => (
              <li key={reason}>
                <Badge tone="warning">
                  {label('chat.report.reasons', reason)}: {count}
                </Badge>
              </li>
            ))}
          </ul>
        ) : null}
        {moderation.restrictions.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <ShieldAlert size={16} aria-hidden />
            {t('adminPeople.detail.noRestrictions')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {moderation.restrictions.map((restriction) => (
              <li key={restriction.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 basis-full font-medium text-foreground sm:flex-1">{label('moderation.restrictionKinds', restriction.kind)}</span>
                <Badge tone={restriction.active ? 'danger' : 'neutral'}>{t(restriction.active ? 'adminPeople.detail.active' : 'adminPeople.detail.ended')}</Badge>
                <span className="text-xs text-muted">
                  {restriction.ends_at ? t('adminPeople.detail.until', { date: formatDateTime(restriction.ends_at, i18n.resolvedLanguage) }) : t('adminPeople.detail.noEnd')}
                </span>
                {restriction.reason ? <p className="basis-full text-xs break-words text-muted-strong">{restriction.reason}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
