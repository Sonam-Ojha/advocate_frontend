import { Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, Button, Dialog, Input, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { ConfirmAction } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { useDeleteAiConversation, useUpdateAiConversation } from './queries'
import type { AiConversation } from './types'

/** "Conversation options" (the ⋮ in the chat header): rename, or delete with a confirmation. */
export function OptionsDialog({ conversation, onClose }: { conversation: AiConversation; onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const update = useUpdateAiConversation(conversation.uuid)
  const remove = useDeleteAiConversation()
  const [title, setTitle] = useState(conversation.title)
  const errors = fieldErrors(update.error)
  const message = (errors.title ? null : requestError(update.error, t)) ?? requestError(remove.error, t)
  const trimmed = title.trim()
  const unchanged = trimmed === '' || trimmed === conversation.title

  const rename = (event: FormEvent) => {
    event.preventDefault()
    if (unchanged) return
    update.mutate({ title: trimmed }, { onSuccess: onClose })
  }

  // Stays open while the delete runs: its toast and the way back to a new chat are this dialog's callbacks.
  const close = () => {
    if (!remove.isPending) onClose()
  }

  return (
    <Dialog open onClose={close} title={t('ai.options.title')} closeLabel={t('ui.close')} size="sm">
      <div className="flex flex-col gap-4">
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        <form onSubmit={rename} className="flex flex-col gap-3" noValidate>
          <Input label={t('ai.rename.label')} value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} error={errors.title} />
          <Button type="submit" icon={Pencil} className="self-start" disabled={unchanged} loading={update.isPending}>
            {t('ai.rename.action')}
          </Button>
        </form>
        <div className="flex border-t border-border pt-4">
          <ConfirmAction
            label={t('ai.delete.action')}
            question={t('ai.delete.confirm')}
            confirmLabel={t('ai.delete.confirmButton')}
            icon={Trash2}
            variant="danger"
            pending={remove.isPending}
            onConfirm={() =>
              remove.mutate(conversation.uuid, {
                onSuccess: () => {
                  toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                  void navigate(paths.advocate.ai, { replace: true })
                },
              })
            }
          />
        </div>
      </div>
    </Dialog>
  )
}
