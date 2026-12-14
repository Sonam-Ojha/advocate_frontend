import { Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, ConfirmDialog, SkeletonRows, Textarea, useToast } from '@/components/ui'
import { DeletionStatusBadge } from '@/features/admin/people/components'
import type { DeletionRequest } from '@/features/admin/people/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useDeletionRequestWrite, useMyDeletionRequest } from './queries'

/**
 * Phase 16 (advocates and clients): ask the platform team to close the account. An approved request deactivates the
 * account; nothing is erased (the card says so before the request is sent). Pending requests can be cancelled.
 */
export function DeletionRequestCard() {
  const { t } = useTranslation()
  const query = useMyDeletionRequest()
  const request = query.data?.request ?? null

  return (
    <Card role="region" aria-labelledby="deletion-card-heading" data-testid="deletion-card">
      <CardHeader id="deletion-card-heading" title={t('peopleAccount.deletion.title')} description={t('peopleAccount.deletion.description')} />
      <CardBody className="flex flex-col gap-4">
        {query.isPending ? (
          <SkeletonRows rows={2} avatar={false} label={t('ui.loading')} />
        ) : query.isError ? (
          <Alert tone="danger">
            {formError(query.error, t('auth.genericError'), t('auth.networkError'))}{' '}
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => void query.refetch()}>
              {t('peopleAccount.retry')}
            </button>
          </Alert>
        ) : (
          <>
            {request ? <CurrentDeletion request={request} /> : null}
            {request?.status === 'pending' ? null : <RequestForm />}
          </>
        )}
      </CardBody>
    </Card>
  )
}

function CurrentDeletion({ request }: { request: DeletionRequest }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const cancel = useDeletionRequestWrite()
  const language = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-2 rounded-card border border-border p-3" data-testid="my-deletion-request">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 basis-full text-sm font-medium text-foreground sm:flex-1">
          {t('peopleAccount.deletion.requestedOn', { date: formatDateTime(request.requested_at, language) })}
        </p>
        <DeletionStatusBadge status={request.status} />
      </div>
      {request.reason ? <p className="text-sm break-words text-muted-strong">{request.reason}</p> : null}
      {request.status === 'pending' ? <p className="text-xs text-muted">{t('peopleAccount.deletion.pendingHelp')}</p> : null}
      {request.response ? (
        <Alert tone={request.status === 'declined' ? 'warning' : 'info'} title={t('peopleAccount.deletion.response')}>
          <span className="break-words">{request.response}</span>
        </Alert>
      ) : null}
      {request.status === 'pending' ? (
        <Button variant="ghost" size="sm" icon={X} className="self-start" onClick={() => setConfirm(true)}>
          {t('peopleAccount.deletion.cancel')}
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirm}
        title={t('peopleAccount.deletion.cancelTitle')}
        confirmLabel={t('peopleAccount.deletion.cancel')}
        cancelLabel={t('peopleAccount.keep')}
        loading={cancel.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          cancel.mutate(
            { kind: 'cancel' },
            {
              onSuccess: (result) => {
                setConfirm(false)
                toast.show({ title: result.message ?? t('account.saved'), tone: 'success' })
              },
              onError: (error) => {
                setConfirm(false)
                toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' })
              },
            },
          )
        }
      />
    </div>
  )
}

function RequestForm() {
  const { t } = useTranslation()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const write = useDeletionRequestWrite()
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))

  if (!open) {
    return (
      <Button variant="danger" icon={Trash2} className="self-start" onClick={() => setOpen(true)}>
        {t('peopleAccount.deletion.start')}
      </Button>
    )
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(
      { kind: 'request', reason },
      {
        onSuccess: (result) => {
          toast.show({ title: result.message ?? t('account.saved'), tone: 'success' })
          setOpen(false)
          setReason('')
          setConfirmed(false)
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="deletion-form">
      <Alert tone="warning" title={t('peopleAccount.deletion.whatHappensTitle')}>
        {t('peopleAccount.deletion.whatHappens')}
      </Alert>
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <Textarea label={t('peopleAccount.deletion.reason')} hint={t('peopleAccount.deletion.reasonHint')} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} error={errors.reason} />
      <Checkbox label={t('peopleAccount.deletion.confirm')} checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
      {errors.confirm ? <p className="text-xs font-medium text-danger-strong">{errors.confirm}</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          {t('ui.cancel')}
        </Button>
        <Button type="submit" variant="danger" loading={write.isPending} disabled={!confirmed}>
          {t('peopleAccount.deletion.send')}
        </Button>
      </div>
    </form>
  )
}
