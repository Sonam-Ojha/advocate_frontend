import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, Textarea, useToast } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { useDeletionRequestWrite } from './queries'

/**
 * Advocates and clients close their own account here: it is deactivated at once and signed out everywhere; nothing is
 * erased (the card says so before anything is sent).
 */
export function DeletionRequestCard() {
  const { t } = useTranslation()
  return (
    <Card role="region" aria-labelledby="deletion-card-heading" data-testid="deletion-card">
      <CardHeader id="deletion-card-heading" title={t('peopleAccount.deletion.title')} description={t('peopleAccount.deletion.description')} />
      <CardBody className="flex flex-col gap-4">
        <RequestForm />
      </CardBody>
    </Card>
  )
}

function RequestForm() {
  const { t } = useTranslation()
  const toast = useToast()
  const { setUser } = useAuth()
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
        // The account is closed and every session ended: leave the signed-in area.
        onSuccess: (result) => {
          toast.show({ title: result.message ?? t('account.saved'), tone: 'success' })
          setUser(null)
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
