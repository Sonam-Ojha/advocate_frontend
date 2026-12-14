import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  open: boolean
  title: ReactNode
  /** What will happen, in one or two sentences (say when it cannot be undone). */
  description?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** Destructive actions use the danger button. */
  tone?: 'primary' | 'danger'
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
  children?: ReactNode
}

/**
 * A question that needs an explicit answer before something happens (delete, revoke, leave). Built on
 * `Dialog`: focus starts on Cancel (the safe choice), Escape cancels. For small inline confirmations
 * keep using `ConfirmAction` (Phase 05).
 */
export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel, tone = 'primary', loading = false, onConfirm, onCancel, children }: ConfirmDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      closeLabel={t('ui.close')}
      onClose={onCancel}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} data-confirm-cancel>
            {cancelLabel ?? t('ui.cancel')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children ?? null}
    </Dialog>
  )
}
