import { ArrowLeft, Briefcase, FileText, MessageSquareText, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, EmptyState, Input, Select, useToast } from '@/components/ui'
import { getLocale } from '@/config/locales'
import { fieldErrors } from '@/features/auth/formErrors'
import { useDocument } from '@/features/documents/queries'
import { CasePicker, type PickedCase } from '@/features/practice/CasePicker'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { useCase } from '@/features/practice/queries'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { Composer } from './Composer'
import { actionLabel, aiRequestError, defaultAiLanguage, userMessageText } from './format'
import { AssistantBubble, LiveAnswerBubble, UserBubble } from './Messages'
import { useAiConversation, useDeleteAiConversation, useSendAiMessage, useStartAiConversation, useUpdateAiConversation } from './queries'
import { actionsFor, caseAiAvailable, type NewConversationMode } from './modes'
import { CaseAiUnavailable, DocumentPicker, ExplainLawForm, KindBadge, ModeChooser, SearchModeNote, TaskButtons, type PickedDocument } from './Setup'
import { AiDisclaimer } from './StatusPanels'
import { AiTurnFailed, AiTurnStopped, turnConversation } from './stream'
import { AI_LANGUAGES, type AiConversation, type AiConversationKind, type AiLanguage, type AiMessage, type AiStatus, type AiTurnInput } from './types'

interface PanelProps {
  status: AiStatus | undefined
  /** Phones and tablets show one pane at a time: a link back to the list. */
  showBack: boolean
}

const DEFAULT_MAX_LENGTH = 8000

function BackLink() {
  const { t } = useTranslation()
  return (
    <ButtonLink to={paths.advocate.ai} variant="ghost" size="sm" icon={ArrowLeft} className="self-start">
      {t('ai.back')}
    </ButtonLink>
  )
}

function LanguageSelect({ value, onChange, disabled }: { value: AiLanguage; onChange: (value: AiLanguage) => void; disabled?: boolean }) {
  const { t } = useTranslation()
  return (
    <Select
      label={t('ai.language')}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as AiLanguage)}
      className="w-full sm:w-44"
      data-testid="ai-language"
    >
      {AI_LANGUAGES.map((code) => (
        <option key={code} value={code} lang={code}>
          {getLocale(code).nativeName}
        </option>
      ))}
    </Select>
  )
}

/** Card frame shared by a new and an existing conversation: header, messages, composer. */
function PanelFrame({ header, children, footer }: { header: ReactNode; children: ReactNode; footer: ReactNode }) {
  return (
    <Card role="region" aria-labelledby="ai-conversation-heading" className="flex min-w-0 flex-col" data-testid="ai-conversation">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:px-5">{header}</div>
      {children}
      <div className="flex flex-col gap-3 border-t border-border p-4 sm:px-5">{footer}</div>
    </Card>
  )
}

/** Scrolls the message list to the newest entry when it grows or the streamed answer gets longer. */
function MessageList({ children, count, busy = false }: { children: ReactNode; count: number | string; busy?: boolean }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const element = ref.current
    if (element) element.scrollTop = element.scrollHeight
  }, [count])
  return (
    <ul
      ref={ref}
      aria-label={t('ai.message.listLabel')}
      aria-live="polite"
      aria-busy={busy || undefined}
      className="flex max-h-[60vh] min-h-64 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:px-5 lg:max-h-[calc(100dvh-24rem)] lg:min-h-96"
    >
      {children}
    </ul>
  )
}

/** Kind badge and a link to the case or document a conversation is about. */
function ContextLine({ conversation }: { conversation: AiConversation }) {
  const kind = conversation.kind ?? 'general'
  if (kind === 'general') return null
  const target = kind === 'case' ? conversation.context?.case : conversation.context?.document
  const Icon = kind === 'case' ? Briefcase : FileText
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm" data-testid="ai-context">
      <KindBadge kind={kind} />
      {target ? (
        <Link
          to={kind === 'case' ? paths.advocate.case(target.uuid) : paths.advocate.document(target.uuid)}
          className="inline-flex min-w-0 items-center gap-1 font-medium text-primary hover:underline"
        >
          <Icon size={14} aria-hidden className="shrink-0" />
          <span className="truncate">
            {target.title}
            {kind === 'case' && conversation.context?.case?.case_number ? ` · ${conversation.context.case.case_number}` : ''}
          </span>
        </Link>
      ) : null}
    </p>
  )
}

/** Whether a turn of this kind can be sent: general questions follow `available`, case / document ones the local model. */
function canAsk(status: AiStatus | undefined, kind: AiConversationKind): boolean {
  return kind === 'general' ? Boolean(status?.available) : caseAiAvailable(status)
}

/** "Stopped" notice: the server still finishes and stores the answer. */
function StoppedNotice({ onRefresh }: { onRefresh: () => void }) {
  const { t } = useTranslation()
  return (
    <Alert tone="info" role="status">
      <span data-testid="ai-stopped">{t('ai.stream.stopped')}</span>
      <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-2" onClick={onRefresh}>
        {t('ai.stream.refresh')}
      </Button>
    </Alert>
  )
}

/**
 * Start a conversation: a general question, a question or task about a case
 * or a document (local AI only), or "explain a law section". The first turn
 * creates it. Deep links: ?case=<uuid>, ?document=<uuid>.
 */
export function NewConversationPanel({ status, showBack }: PanelProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const caseParam = params.get('case') ?? ''
  const documentParam = params.get('document') ?? ''
  const start = useStartAiConversation()
  const [language, setLanguage] = useState<AiLanguage>(() => defaultAiLanguage(i18n.resolvedLanguage))
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState<NewConversationMode>(documentParam ? 'document' : caseParam ? 'case' : 'general')
  // undefined = not chosen here yet: the deep link's case / document applies.
  const [chosenCase, setChosenCase] = useState<PickedCase | null | undefined>(undefined)
  const [chosenDocument, setChosenDocument] = useState<PickedDocument | null | undefined>(undefined)
  const linkedCase = useCase(documentParam ? '' : caseParam)
  const linkedDocument = useDocument(documentParam)

  const linkedDoc = linkedDocument.data?.document
  const fromLink: PickedCase | null = linkedDoc
    ? { uuid: linkedDoc.case.uuid, title: linkedDoc.case.title, case_number: linkedDoc.case.case_number }
    : linkedCase.data
      ? { uuid: linkedCase.data.case.uuid, title: linkedCase.data.case.title, case_number: linkedCase.data.case.case_number, court_name: linkedCase.data.case.court_name }
      : null
  const pickedCase = chosenCase === undefined ? fromLink : chosenCase
  const pickedDocument =
    chosenDocument === undefined ? (linkedDoc ? { uuid: linkedDoc.uuid, title: linkedDoc.title, readable: linkedDoc.text?.status === 'completed' } : null) : chosenDocument
  const linkFailed = (caseParam !== '' && linkedCase.isError) || (documentParam !== '' && linkedDocument.isError)
  const linkLoading = chosenCase === undefined && (documentParam !== '' ? linkedDocument.isPending : caseParam !== '' && linkedCase.isPending)

  const caseAi = caseAiAvailable(status)
  const confidential = mode === 'case' || mode === 'document'
  const target = mode === 'case' ? pickedCase : mode === 'document' ? pickedDocument : null
  const ready = confidential ? caseAi && target !== null : Boolean(status?.available)
  const error = aiRequestError(start.error, t, i18n.resolvedLanguage)
  const errors = fieldErrors(start.error)
  const failedIn = start.error instanceof AiTurnFailed ? start.error.conversationUuid : null

  const run = (input: AiTurnInput) => {
    const context =
      mode === 'case' && pickedCase
        ? { kind: 'case' as const, case: pickedCase.uuid }
        : mode === 'document' && pickedDocument
          ? { kind: 'document' as const, document: pickedDocument.uuid }
          : {}
    start.mutate(
      { ...input, language, ...context },
      {
        onSuccess: (turn) => navigate(paths.advocate.aiConversation(turn.conversation.uuid)),
        onError: (failure) => {
          // Stopped: the question is stored and the answer still arrives there.
          const uuid = turnConversation(failure)
          if (uuid && failure instanceof AiTurnStopped) navigate(paths.advocate.aiConversation(uuid))
        },
      },
    )
  }

  const chooseCase = (next: PickedCase | null) => {
    setChosenCase(next)
    setChosenDocument(null)
  }

  const pendingQuestion = start.isPending && start.variables ? (start.variables.content ?? (start.variables.action ? actionLabel(start.variables.action, t, start.variables.params) : '')) : null

  return (
    <PanelFrame
      header={
        <>
          {showBack ? <BackLink /> : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2 id="ai-conversation-heading" className="text-base font-semibold text-foreground">
                {t('ai.new.title')}
              </h2>
              <p className="text-sm text-muted">{t('ai.new.description')}</p>
            </div>
            <LanguageSelect value={language} onChange={setLanguage} disabled={start.isPending} />
          </div>
        </>
      }
      footer={
        <>
          {error ? (
            <Alert tone="danger" role="alert">
              <span data-testid="ai-request-error">{error}</span>
              {failedIn ? (
                <ButtonLink to={paths.advocate.aiConversation(failedIn)} variant="secondary" size="sm" className="mt-2">
                  {t('ai.stream.openConversation')}
                </ButtonLink>
              ) : null}
            </Alert>
          ) : null}
          {mode !== 'explain_law' ? (
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={(content) => run({ content })}
              maxLength={status?.max_message_length ?? DEFAULT_MAX_LENGTH}
              sending={start.isPending}
              disabled={!ready}
              error={errors.content}
              placeholder={mode === 'case' ? t('ai.composer.placeholderCase') : mode === 'document' ? t('ai.composer.placeholderDocument') : undefined}
            />
          ) : null}
          <AiDisclaimer kind={confidential ? mode : 'general'} />
        </>
      }
    >
      {start.isPending && pendingQuestion !== null ? (
        <MessageList count={start.live.text.length} busy>
          <UserBubble content={pendingQuestion} pending />
          <LiveAnswerBubble live={start.live} language={language} onStop={start.stop} />
        </MessageList>
      ) : (
        <div className="flex flex-1 flex-col gap-4 p-4 sm:px-5" data-testid="ai-new-setup">
          <ModeChooser value={mode} onChange={setMode} status={status} />

          {confidential && status && !caseAi ? <CaseAiUnavailable /> : null}
          {linkFailed && confidential ? (
            <Alert tone="warning" role="status">
              {t('ai.new.linkUnavailable')}
            </Alert>
          ) : null}

          {confidential && caseAi && linkLoading ? <QueryState isPending isError={false} onRetry={() => undefined} /> : null}
          {confidential && caseAi && !linkLoading ? (
            <div className="flex flex-col gap-4">
              <CasePicker value={pickedCase} onChange={chooseCase} label={t('ai.new.case')} />
              {mode === 'document' && pickedCase ? <DocumentPicker caseUuid={pickedCase.uuid} value={pickedDocument} onChange={setChosenDocument} /> : null}
              <SearchModeNote status={status} />
              {target ? (
                <TaskButtons
                  actions={actionsFor(status, mode === 'case' ? 'case' : 'document')}
                  onRun={(action) => run({ action })}
                  disabled={!ready || start.isPending}
                  pending={start.isPending ? (start.variables?.action ?? null) : null}
                />
              ) : null}
            </div>
          ) : null}

          {mode === 'explain_law' ? (
            <ExplainLawForm
              onSubmit={(lawParams) => run({ action: 'explain_law', params: lawParams })}
              disabled={!status?.available}
              pending={start.isPending}
              errors={errors}
            />
          ) : null}

          {mode === 'general' ? (
            <EmptyState icon={MessageSquareText} title={t('ai.new.emptyTitle')} description={t('ai.new.empty')} as="h3" className="py-4" />
          ) : null}
        </div>
      )}
    </PanelFrame>
  )
}

/** The question or task asked before the message at `index` (for "Try again"). */
function turnBefore(messages: AiMessage[], index: number): AiTurnInput | null {
  for (let i = index - 1; i >= 0; i--) {
    const message = messages[i]
    if (message.role !== 'user') continue
    if (message.content) return { content: message.content }
    if (message.action) {
      return message.action === 'explain_law' && message.params?.act && message.params.section
        ? { action: message.action, params: { act: message.params.act, section: message.params.section } }
        : { action: message.action }
    }
  }
  return null
}

function RenameForm({ uuid, title, onDone }: { uuid: string; title: string; onDone: () => void }) {
  const { t } = useTranslation()
  const update = useUpdateAiConversation(uuid)
  const [value, setValue] = useState(title)
  const errors = fieldErrors(update.error)
  const message = errors.title ? null : requestError(update.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (value.trim() === '') return
    update.mutate({ title: value.trim() }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end" noValidate>
      <Input label={t('ai.rename.label')} value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} error={errors.title ?? message ?? undefined} className="min-w-0 flex-1" autoFocus />
      <div className="flex gap-2">
        <Button type="submit" loading={update.isPending} disabled={value.trim() === ''}>
          {t('ai.rename.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </form>
  )
}

/** One conversation: history, rename, language, delete, prepared tasks and the composer. */
export function ConversationPanel({ uuid, status, showBack }: PanelProps & { uuid: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const query = useAiConversation(uuid)
  const send = useSendAiMessage(uuid)
  const update = useUpdateAiConversation(uuid)
  const remove = useDeleteAiConversation()
  const toast = useToast()
  const [draft, setDraft] = useState('')
  const [renaming, setRenaming] = useState(false)

  if (!query.data) {
    return (
      <div className="flex min-w-0 flex-col gap-3">
        {showBack ? <BackLink /> : null}
        {query.isError ? (
          <Alert tone="danger" role="alert" title={t('ai.notFound')}>
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => void query.refetch()}>
              {t('dashboard.retry')}
            </Button>
          </Alert>
        ) : (
          <QueryState isPending={query.isPending} isError={false} onRetry={() => void query.refetch()} />
        )}
      </div>
    )
  }

  const { conversation, messages } = query.data
  const kind = conversation.kind ?? 'general'
  const allowed = canAsk(status, kind)
  const error = aiRequestError(send.error, t, i18n.resolvedLanguage)
  const changeError = requestError(update.error ?? remove.error, t)
  const last = messages.at(-1)
  const retryTurn = last && last.role === 'assistant' && last.status === 'failed' ? turnBefore(messages, messages.length - 1) : null
  const ask = (content: string) => send.mutate({ content }, { onSuccess: () => setDraft('') })
  const tasks = kind === 'general' ? [] : actionsFor(status, kind)
  const pendingQuestion = send.isPending && send.variables ? (send.variables.content ?? (send.variables.action ? actionLabel(send.variables.action, t, send.variables.params) : '')) : null

  return (
    <PanelFrame
      header={
        <>
          {showBack ? <BackLink /> : null}
          {renaming ? (
            <RenameForm uuid={uuid} title={conversation.title} onDone={() => setRenaming(false)} />
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex min-w-0 flex-col gap-1.5 sm:pb-2.5">
                <h2 id="ai-conversation-heading" className="min-w-0 text-base font-semibold break-words text-foreground">
                  {conversation.title}
                </h2>
                <ContextLine conversation={conversation} />
              </div>
              <LanguageSelect value={conversation.language} disabled={update.isPending} onChange={(language) => update.mutate({ language })} />
            </div>
          )}
          {!renaming ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setRenaming(true)}>
                {t('ai.rename.action')}
              </Button>
              <ConfirmAction
                label={t('ai.delete.action')}
                question={t('ai.delete.confirm')}
                confirmLabel={t('ai.delete.action')}
                icon={Trash2}
                variant="danger"
                pending={remove.isPending}
                onConfirm={() =>
                  remove.mutate(uuid, {
                    onSuccess: () => {
                      toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                      void navigate(paths.advocate.ai, { replace: true })
                    },
                  })
                }
              />
            </div>
          ) : null}
          {changeError ? (
            <Alert tone="danger" role="alert">
              {changeError}
            </Alert>
          ) : null}
        </>
      }
      footer={
        <>
          {send.error instanceof AiTurnStopped ? (
            <StoppedNotice
              onRefresh={() => {
                send.reset()
                void query.refetch()
              }}
            />
          ) : null}
          {error ? (
            <Alert tone="danger" role="alert">
              <span data-testid="ai-request-error">{error}</span>
            </Alert>
          ) : null}
          {kind !== 'general' && status && !allowed ? <CaseAiUnavailable /> : null}
          {tasks.length > 0 ? (
            <TaskButtons actions={tasks} onRun={(action) => send.mutate({ action })} disabled={!allowed || send.isPending} pending={send.isPending ? (send.variables?.action ?? null) : null} />
          ) : null}
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={ask}
            maxLength={status?.max_message_length ?? DEFAULT_MAX_LENGTH}
            sending={send.isPending}
            disabled={!allowed}
            error={fieldErrors(send.error).content}
            placeholder={kind === 'case' ? t('ai.composer.placeholderCase') : kind === 'document' ? t('ai.composer.placeholderDocument') : undefined}
          />
          {kind !== 'general' ? <SearchModeNote status={status} /> : null}
          <AiDisclaimer kind={kind} />
        </>
      }
    >
      <MessageList count={`${messages.length}:${send.isPending ? send.live.text.length : -1}`} busy={send.isPending}>
        {messages.map((message, index) =>
          message.role === 'user' ? (
            <UserBubble key={message.uuid} content={userMessageText(message, t)} />
          ) : (
            <AssistantBubble
              key={message.uuid}
              message={message}
              language={conversation.language}
              onRetry={index === messages.length - 1 && retryTurn && allowed && !send.isPending ? () => send.mutate(retryTurn) : undefined}
            />
          ),
        )}
        {pendingQuestion !== null ? (
          <>
            <UserBubble content={pendingQuestion} pending />
            <LiveAnswerBubble live={send.live} language={conversation.language} onStop={send.stop} />
          </>
        ) : null}
      </MessageList>
    </PanelFrame>
  )
}
