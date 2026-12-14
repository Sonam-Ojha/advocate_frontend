import { Globe, LogOut, Smartphone } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Dialog, EmptyState, QueryStates, Textarea, useToast } from '@/components/ui'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useAdminAccess } from '../access'
import { SEVERITY_TONE, STATUS_TONE, useSecurityLabel } from './format'
import { usePersonSessions, useSecurityWrite } from './queries'
import type { AlertSeverity, AlertStatus, PersonSessionItem } from './types'

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const label = useSecurityLabel()
  return <Badge tone={SEVERITY_TONE[severity] ?? 'neutral'}>{label('severities', severity)}</Badge>
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  const label = useSecurityLabel()
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{label('statuses', status)}</Badge>
}

export function TwoFactorBadge({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation()
  return <Badge tone={enabled ? 'success' : 'warning'}>{enabled ? t('adminSecurity.twoFactor.on') : t('adminSecurity.twoFactor.notSetUp')}</Badge>
}

/** A note for acknowledging (optional) or resolving (required) a security alert. */
export function NoteDialog({
  open,
  title,
  description,
  confirmLabel,
  required,
  loading,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: ReactNode
  description?: ReactNode
  confirmLabel: string
  required: boolean
  loading: boolean
  error: unknown
  onConfirm: (note: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [note, setNote] = useState('')
  const errors = fieldErrors(error)
  const failure = errors.note ? null : formError(error, t('auth.genericError'), t('auth.networkError'))
  const valid = !required || note.trim().length >= 3
  const submit = (event: FormEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (valid) onConfirm(note.trim())
  }
  return (
    <Dialog open={open} title={title} description={description} closeLabel={t('ui.close')} onClose={onCancel} size="md">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="note-dialog">
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Textarea
          label={required ? t('adminSecurity.alerts.note') : t('adminSecurity.alerts.noteOptional')}
          hint={t('adminSecurity.alerts.noteHint')}
          value={note}
          rows={3}
          maxLength={1000}
          onChange={(event) => setNote(event.target.value)}
          error={errors.note}
          required={required}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={loading} disabled={!valid}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/**
 * Sessions and devices of one advocate or client (Phase 19, D3): mobile app sign-ins and website sessions with the device
 * label and masked network; `security.edit` ends one (reason, audited). Accounts with console access are managed elsewhere.
 */
export function PersonSessionsCard({ userUuid, manageable }: { userUuid: string; manageable: boolean }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const query = usePersonSessions(userUuid)
  const [ending, setEnding] = useState<PersonSessionItem | null>(null)
  const end = useSecurityWrite((vars: { id: string; reason: string }) => ({
    path: `/admin/people/${userUuid}/sessions/${encodeURIComponent(vars.id)}/end`,
    body: { reason: vars.reason },
  }))
  const editable = can('security.edit') && manageable
  const language = i18n.resolvedLanguage

  return (
    <Card role="region" aria-labelledby="people-sessions">
      <CardHeader id="people-sessions" title={t('adminSecurity.people.title')} description={t('adminSecurity.people.description')} />
      <CardBody data-testid="people-sessions">
        {!query.data ? (
          <QueryStates inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState icon={Smartphone} title={t('adminSecurity.people.empty')} as="h3" className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {query.data.items.map((item) => (
              <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0" data-testid="person-session">
                {item.kind === 'web' ? <Globe size={18} aria-hidden className="shrink-0 text-muted" /> : <Smartphone size={18} aria-hidden className="shrink-0 text-muted" />}
                <div className="min-w-0 basis-full sm:flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    <span className="break-words">{item.device || t('adminSecurity.unknownDevice')}</span>
                    <Badge tone={item.kind === 'web' ? 'primary' : 'neutral'}>{t(`adminSecurity.kinds.${item.kind}`)}</Badge>
                  </p>
                  <p className="text-xs text-muted">
                    {[
                      item.network ? t('adminSecurity.network', { network: item.network }) : null,
                      item.last_seen_at ? t('adminSecurity.lastSeen', { date: formatDateTime(item.last_seen_at, language) }) : t('adminSecurity.notUsedYet'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {editable ? (
                  <Button variant="secondary" size="sm" icon={LogOut} onClick={() => setEnding(item)} aria-label={t('adminSecurity.people.endLabel', { device: item.device ?? '' })}>
                    {t('adminSecurity.people.end')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {!manageable && query.data && query.data.items.length > 0 ? <p className="mt-3 text-xs text-muted">{t('adminSecurity.people.adminNote')}</p> : null}
      </CardBody>
      {ending ? (
        <ReasonDialog
          open
          title={t('adminSecurity.people.endTitle', { device: ending.device ?? '' })}
          description={t(ending.kind === 'web' ? 'adminSecurity.people.endWebHelp' : 'adminSecurity.people.endAppHelp')}
          confirmLabel={t('adminSecurity.people.end')}
          tone="danger"
          loading={end.isPending}
          error={end.error}
          onCancel={() => {
            setEnding(null)
            end.reset()
          }}
          onConfirm={(reason) =>
            end.mutate(
              { id: ending.id, reason },
              {
                onSuccess: (message) => {
                  toast.show({ title: message ?? t('adminSecurity.people.ended'), tone: 'success' })
                  setEnding(null)
                },
              },
            )
          }
        />
      ) : null}
    </Card>
  )
}
