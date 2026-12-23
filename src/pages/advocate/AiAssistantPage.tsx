import { useTranslation } from 'react-i18next'
import { useLocation, useMatch, useParams } from 'react-router'
import { Card } from '@/components/ui'
import { ConversationList } from '@/features/ai/ConversationList'
import { ConversationPanel, NewConversationPanel } from '@/features/ai/ConversationPanel'
import { useAiStatus } from '@/features/ai/queries'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { paths } from '@/routes/paths'

/**
 * Advocate: Legal AI assistant, one chat card like Messages. From 1024 px the chat history sits next to
 * the chat; below that /advocate/ai (and /new, ?case=, ?document=) opens a new chat, /advocate/ai/history
 * shows the history on its own and /advocate/ai/:uuid one conversation with a way back to the history.
 */
export function AiAssistantPage() {
  const { t } = useTranslation()
  const { uuid = null } = useParams()
  const location = useLocation()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const isHistory = Boolean(useMatch(paths.advocate.aiHistory))
  const status = useAiStatus()
  const showRail = desktop || isHistory
  const showChat = desktop || !isHistory

  return (
    <div className="flex flex-col gap-4" data-testid="ai-page">
      <h1 className="sr-only">{t('ai.title')}</h1>
      <Card
        className={cn(
          'grid min-h-[28rem] grid-cols-1 overflow-hidden p-0',
          'h-[calc(100dvh-12.5rem)] md:h-[calc(100dvh-8rem)] lg:h-[calc(100dvh-8.5rem)] lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]',
        )}
      >
        {showRail ? <ConversationList activeUuid={uuid} newChatActive={desktop && !uuid} status={status} className="lg:border-r lg:border-border" /> : null}
        {showChat ? (
          <div className="min-h-0 min-w-0">
            {uuid ? <ConversationPanel key={uuid} uuid={uuid} status={status} /> : <NewConversationPanel key={location.key} status={status} />}
          </div>
        ) : null}
      </Card>
    </div>
  )
}
