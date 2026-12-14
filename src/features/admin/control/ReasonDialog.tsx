import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Dialog, Textarea } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'

interface ReasonDialogProps {
  open: boolean
  title: ReactNode
  description?: ReactNode
  confirmLabel: string
  tone?: 'primary' | 'danger'
  loading?: boolean
  error?: unknown
  onConfirm: (reason: string) => void
  onCancel: () => void
  children?: ReactNode
}

/**
 * Phase 18: every console change that matters asks for a reason (stored in the audit log). The server may also ask for the
 * password again (handled by the API client), so the dialog stays open until the request settles.
 */
export function ReasonDialog({ open, title, description, confirmLabel, tone = 'primary', loading = false, error, onConfirm, onCancel, children }: ReasonDialogProps) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  const errors = fieldErrors(error)
  const failure = formError(error, t('auth.genericError'), t('auth.networkError'))
  const fieldMessages = Object.entries(errors).filter(([field]) => field !== 'reason')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    // The dialog is portalled, but React events still bubble to a form that renders it.
    event.stopPropagation()
    if (reason.trim().length >= 3) onConfirm(reason.trim())
  }
  const close = () => {
    setReason('')
    onCancel()
  }

  return (
    <Dialog open={open} title={title} description={description} closeLabel={t('ui.close')} onClose={close} size="md">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="reason-dialog">
        {children}
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {fieldMessages.length > 0 ? (
          <Alert tone="danger" role="alert">
            <ul className="list-disc pl-4">
              {fieldMessages.map(([field, message]) => (
                <li key={field}>{message}</li>
              ))}
            </ul>
          </Alert>
        ) : null}
        <Textarea
          label={t('adminControl.common.reason')}
          hint={t('adminControl.common.reasonHint')}
          value={reason}
          rows={2}
          maxLength={500}
          onChange={(event) => setReason(event.target.value)}
          error={errors.reason}
          required
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} disabled={reason.trim().length < 3}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
