import { useTranslation } from 'react-i18next'
import { useMatch, useParams } from 'react-router'
import { ErrorState, PageHeader } from '@/components/ui'
import { ConversationList } from '@/features/ai/ConversationList'
import { ConversationPanel, NewConversationPanel } from '@/features/ai/ConversationPanel'
import { useAiStatus } from '@/features/ai/queries'
import { AiAvailabilityNotice, AiConsentCard, AiDisclaimer, AiUsagePanel } from '@/features/ai/StatusPanels'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { paths } from '@/routes/paths'

/**
 * Advocate: Legal AI assistant (Phase 09). General legal questions in
 * personal conversations; no case, client or document data is sent.
 *
 * From 1024 px the conversation list and the open conversation sit side by
 * side; below that one pane is shown at a time (/advocate/ai = list,
 * /advocate/ai/new and /advocate/ai/:uuid = conversation with a back link).
 */
export function AiAssistantPage() {
  const { t } = useTranslation()
  const { uuid = null } = useParams()
  const isNew = useMatch(paths.advocate.newAiConversation) !== null
  const desktop = useMediaQuery('(min-width: 1024px)')
  const status = useAiStatus()

  const conversationPane = uuid ? (
    <ConversationPanel key={uuid} uuid={uuid} status={status.data} showBack={!desktop} />
  ) : (
    <NewConversationPanel key="new" status={status.data} showBack={!desktop} />
  )
  const listPane = (
    <div className="flex min-w-0 flex-col gap-6">
      <ConversationList activeUuid={uuid} />
      {status.data ? <AiUsagePanel status={status.data} /> : null}
    </div>
  )
  const showList = desktop || (!uuid && !isNew)
  const showConversation = desktop || uuid !== null || isNew

  return (
    <div className="flex flex-col gap-6" data-testid="ai-page">
      <PageHeader title={t('ai.title')} description={t('ai.description')} />

      {status.isError ? (
        <ErrorState title={t('ai.statusError')} onRetry={() => void status.refetch()} retrying={status.isFetching} />
      ) : null}
      {status.data ? <AiAvailabilityNotice status={status.data} /> : null}
      {status.data ? <AiConsentCard status={status.data} /> : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {showList ? listPane : null}
        {showConversation ? conversationPane : null}
      </div>

      {showList && !desktop ? <AiDisclaimer /> : null}
    </div>
  )
}
