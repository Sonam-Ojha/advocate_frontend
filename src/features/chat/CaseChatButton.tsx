import { MessagesSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui'
import { paths } from '@/routes/paths'
import { errorText } from './format'
import { useOpenCaseConversation } from './queries'

/** "Message about this case": opens (or creates) the case thread, then goes to it. */
export function CaseChatButton({ caseUuid, portal }: { caseUuid: string; portal: 'advocate' }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const open = useOpenCaseConversation(portal)
  const error = errorText(open.error, t)
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="secondary"
        icon={MessagesSquare}
        loading={open.isPending}
        data-testid="case-chat"
        onClick={() =>
          open.mutate(caseUuid, {
            onSuccess: (conversation) => navigate(paths[portal].conversation(conversation.uuid)),
          })
        }
      >
        {t('chat.caseButton')}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-danger-strong">
          {error}
        </p>
      ) : null}
    </div>
  )
}
