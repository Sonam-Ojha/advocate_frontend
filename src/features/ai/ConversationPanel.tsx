import type { UseQueryResult } from '@tanstack/react-query'
import { ArrowLeft, Briefcase, ChevronDown, EllipsisVertical, FileText, History, RotateCw } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, ErrorState, IconButton, Skeleton, SkeletonRows, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { CentreNote } from '@/features/chat/components'
import { dayKey, formatDayLabel } from '@/features/chat/format'
import { useDocument } from '@/features/documents/queries'
import type { PickedCase } from '@/features/practice/CasePicker'
import { useCase } from '@/features/practice/queries'
import { requestError } from '@/features/tasks/errors'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { paths } from '@/routes/paths'
import { Composer } from './Composer'
import { actionLabel, aiErrorMessage, aiLang, aiLanguageName, aiRequestError, DEFAULT_AI_LANGUAGE, userMessageText } from './format'
import { AssistantBubble, LiveAnswerBubble, UserBubble } from './Messages'
import { actionsFor, caseAiAvailable, type NewConversationMode } from './modes'
import { OptionsDialog } from './OptionsDialog'
import { useAiConversation, useSendAiMessage, useStartAiConversation, useUpdateAiConversation } from './queries'
import {
  CASE_OFF_ID,
  CaseAiUnavailable,
  ExplainLawForm,
  GENERAL_OFF_ID,
  GeneralAiUnavailable,
  KindBadge,
  ModeChips,
  NewChatSetup,
  TaskButtons,
  type PickedDocument,
} from './Setup'
import { AiAvailabilityNotice, AiConsentCard, AiDisclaimer } from './StatusPanels'
import { AiTurnFailed, AiTurnStopped } from './stream'
import { AI_LANGUAGES, type AiConversation, type AiConversationKind, type AiLanguage, type AiMessage, type AiStatus, type AiTurnInput } from './types'
import { AiAvatar, AiWelcome } from './Welcome'

/** GET /ai/status as a whole query (data, pending, error, refetch). */
type StatusQuery = UseQueryResult<AiStatus>

/** Router state a new chat hands to its conversation when the first answer failed after the question was stored. */
interface TurnState {
  turnError?: string
  draft?: string
}

const DEFAULT_MAX_LENGTH = 8000

const iconLinkClass =
  'inline-flex size-10 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-primary-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none'

/** Compact "Answer in" select at the right of the toolbar. */
function LanguageSelect({ value, onChange, disabled }: { value: AiLanguage; onChange: (value: AiLanguage) => void; disabled?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="hidden text-xs text-muted sm:inline">
        {t('ai.language')}
      </span>
      <div className="relative">
        <select
          aria-label={t('ai.language')}
          title={t('ai.language')}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as AiLanguage)}
          className="block h-8 w-28 appearance-none rounded-control border border-border bg-surface pr-7 pl-2.5 text-xs text-foreground transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          data-testid="ai-language"
        >
          {AI_LANGUAGES.map((code) => (
            <option key={code} value={code} lang={aiLang(code)}>
              {aiLanguageName(code, t)}
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-muted" />
      </div>
    </div>
  )
}

/** Chips (or tasks) on the left, the answer language on the right. */
function Toolbar({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{left}</div>
      <div className="shrink-0">{right}</div>
    </div>
  )
}

/**
 * The chat pane, like a Messages conversation: a fixed header, the thread (the only part that scrolls with
 * the messages; it follows the newest entry) and the bottom bar with the box.
 */
function ChatFrame({ header, children, bottom, scrollKey }: { header: ReactNode; children: ReactNode; bottom?: ReactNode; scrollKey: string | number }) {
  const thread = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = thread.current
    if (element) element.scrollTop = element.scrollHeight
  }, [scrollKey])
  return (
    <section role="region" aria-labelledby="ai-conversation-heading" className="flex h-full min-h-0 flex-col" data-testid="ai-conversation">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 sm:px-5 lg:h-16">{header}</header>
      <div ref={thread} className="thin-scrollbar min-h-0 flex-1 overflow-y-auto bg-console">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-4 px-4 py-6">{children}</div>
      </div>
      {bottom ? (
        <div className="thin-scrollbar max-h-[60%] shrink-0 overflow-y-auto border-t border-border bg-surface">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-3 py-3 sm:px-4">{bottom}</div>
        </div>
      ) : null}
    </section>
  )
}

function MessageList({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('ai.message.listLabel')} aria-live="polite" aria-busy={busy || undefined} className="flex flex-col gap-4">
      {children}
    </ul>
  )
}

/** Kind badge and a link to the case or document a conversation is about (under the title). */
function ContextLine({ conversation }: { conversation: AiConversation }) {
  const kind = conversation.kind ?? 'general'
  if (kind === 'general') return null
  const target = kind === 'case' ? conversation.context?.case : conversation.context?.document
  const Icon = kind === 'case' ? Briefcase : FileText
  return (
    <p className="flex min-w-0 items-center gap-1.5 truncate text-xs" data-testid="ai-context">
      <KindBadge kind={kind} />
      {target ? (
        <Link
          to={kind === 'case' ? paths.advocate.case(target.uuid) : paths.advocate.document(target.uuid)}
          className="inline-flex min-w-0 items-center gap-1 font-medium text-primary hover:underline"
        >
          <Icon size={12} aria-hidden className="shrink-0" />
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
function StoppedNotice({ onReload }: { onReload: () => void }) {
  const { t } = useTranslation()
  return (
    <Alert tone="info" role="status">
      <span data-testid="ai-stopped">{t('ai.stream.stopped')}</span>
      <Button variant="secondary" size="sm" icon={RotateCw} className="mt-2" onClick={onReload}>
        {t('ai.stream.refresh')}
      </Button>
    </Alert>
  )
}

/** Whether a general chat shows the consent card or the "cannot answer" notice. */
function hasGeneralNotice(status: AiStatus | undefined): status is AiStatus {
  if (!status) return false
  return (status.uses_external_provider && !status.external_consent_at) || (!status.available && status.reason !== null && status.reason !== 'consent_required')
}

/** The consent card, or the notice why a general chat cannot ask. */
function GeneralNotice({ status, onAccepted, id }: { status: AiStatus; onAccepted?: () => void; id?: string }) {
  if (status.uses_external_provider && !status.external_consent_at) return <AiConsentCard status={status} onAccepted={onAccepted} />
  return <AiAvailabilityNotice status={status} id={id} />
}

/** GET /ai/status failed (and nothing was loaded before): why the box is off, and a way to try again. */
function StatusError({ status }: { status: StatusQuery }) {
  const { t } = useTranslation()
  return (
    <Alert tone="danger" role="alert">
      <span data-testid="ai-status-error">{t('ai.statusError')}</span>
      <Button variant="secondary" size="sm" icon={RotateCw} className="mt-2" loading={status.isFetching} onClick={() => void status.refetch()}>
        {t('ui.errorState.retry')}
      </Button>
    </Alert>
  )
}

function RequestError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <Alert tone="danger" role="alert">
      <span data-testid="ai-request-error">{message}</span>
    </Alert>
  )
}

/** Whether the question box may take the focus by itself (desktop with a mouse; phones would open the keyboard). */
function useAutoFocus(): boolean {
  const desktop = useMediaQuery('(min-width: 1024px)')
  const finePointer = useMediaQuery('(pointer: fine)', false)
  return desktop && finePointer
}

/**
 * A new chat: the greeting with suggestions (or the case / document setup card), the mode chips and the
 * answer language above the box. The first question or task creates the conversation. Deep links:
 * ?case=<uuid>, ?document=<uuid>. Nothing here writes to the URL (that would reset the typed question).
 */
export function NewConversationPanel({ status }: { status: StatusQuery }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const caseParam = params.get('case') ?? ''
  const documentParam = params.get('document') ?? ''
  const start = useStartAiConversation()
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const autoFocus = useAutoFocus()
  const [language, setLanguage] = useState<AiLanguage>(DEFAULT_AI_LANGUAGE)
  const [draft, setDraft] = useState('')
  // Explain a law section: kept here, so a refused turn keeps what was typed.
  const [act, setAct] = useState('')
  const [section, setSection] = useState('')
  const [mode, setMode] = useState<NewConversationMode>(documentParam ? 'document' : caseParam ? 'case' : 'general')
  // undefined = not chosen here yet: the deep link's case / document applies.
  const [chosenCase, setChosenCase] = useState<PickedCase | null | undefined>(undefined)
  const [chosenDocument, setChosenDocument] = useState<PickedDocument | null | undefined>(undefined)
  const linkedCase = useCase(documentParam ? '' : caseParam)
  const linkedDocument = useDocument(documentParam)

  const data = status.data
  const loading = !data && !status.isError
  // A failed refetch keeps the data: only a status that never loaded counts as failed.
  const statusFailed = status.isError && !data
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

  const caseAi = caseAiAvailable(data)
  const available = Boolean(data?.available)
  const confidential = mode === 'case' || mode === 'document'
  const kind: AiConversationKind = mode === 'case' ? 'case' : mode === 'document' ? 'document' : 'general'
  const blocked = Boolean(data && (kind === 'general' ? !data.available : !data.case_ai_available))
  const needsConsent = Boolean(data?.uses_external_provider && !data.external_consent_at)
  const readable = mode !== 'document' || pickedDocument?.readable === true
  const target = mode === 'case' ? pickedCase : mode === 'document' ? pickedDocument : null
  const ready = confidential ? caseAi && target !== null && readable : available
  const error = aiRequestError(start.error, t, i18n.resolvedLanguage)
  const errors = fieldErrors(start.error)
  const showToolbar = !statusFailed && !start.isPending && (loading || available || caseAi)

  // "I understand, continue": the box is enabled only once the new status renders, so focus it then.
  const focusWhenReady = useRef(false)
  useEffect(() => {
    if (focusWhenReady.current && ready) {
      focusWhenReady.current = false
      inputRef.current?.focus()
    }
  }, [ready])

  const placeholder = (() => {
    if (!data) return mode === 'case' ? t('ai.composer.placeholderCase') : mode === 'document' ? t('ai.composer.placeholderDocument') : t('ai.composer.placeholder')
    if (blocked) return kind === 'general' && needsConsent ? t('ai.composer.placeholderConsent') : t('ai.composer.placeholderBlocked')
    if (mode === 'case') return pickedCase ? t('ai.composer.placeholderCase') : t('ai.composer.placeholderPickCase')
    if (mode === 'document') {
      if (!pickedDocument) return t('ai.composer.placeholderPickDocument')
      return pickedDocument.readable ? t('ai.composer.placeholderDocument') : t('ai.composer.placeholderNoText')
    }
    return t('ai.composer.placeholder')
  })()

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
        onSuccess: (turn) => void navigate(paths.advocate.aiConversation(turn.conversation.uuid), { replace: true }),
        onError: (failure) => {
          // The question is stored: the conversation shows the rest (a stopped answer still arrives there).
          if (failure instanceof AiTurnStopped && failure.conversationUuid) {
            void navigate(paths.advocate.aiConversation(failure.conversationUuid, 'stopped'), { replace: true })
          } else if (failure instanceof AiTurnFailed && failure.conversationUuid) {
            const state: TurnState = { turnError: failure.errorCode, draft: input.content ?? '' }
            void navigate(paths.advocate.aiConversation(failure.conversationUuid), { replace: true, state })
          } else if (input.content) {
            // Refused before anything was stored (limit, consent, validation): the question goes back in the box.
            const question = input.content
            setDraft((current) => (current === '' ? question : current))
          }
        },
      },
    )
  }

  const chooseCase = (next: PickedCase | null) => {
    setChosenCase(next)
    setChosenDocument(null)
  }

  const focusBox = () => inputRef.current?.focus()
  const pick = (question: string) => {
    setDraft(question)
    focusBox()
  }

  const pendingQuestion = start.isPending && start.variables ? (start.variables.content ?? (start.variables.action ? actionLabel(start.variables.action, t, start.variables.params) : '')) : null

  let thread: ReactNode
  if (statusFailed) {
    thread = (
      <div className="flex flex-1 items-center justify-center">
        <ErrorState title={t('ai.statusError')} description={t('ai.checkConnection')} onRetry={() => void status.refetch()} retrying={status.isFetching} className="w-full max-w-xl shadow-none" />
      </div>
    )
  } else if (pendingQuestion !== null) {
    thread = (
      <MessageList busy>
        <UserBubble content={pendingQuestion} pending />
        <LiveAnswerBubble live={start.live} language={language} />
      </MessageList>
    )
  } else if (confidential) {
    thread = (
      <div className="my-auto w-full">
        <NewChatSetup
          mode={mode}
          status={data}
          pickedCase={pickedCase}
          onCase={chooseCase}
          pickedDocument={pickedDocument}
          onDocument={setChosenDocument}
          linkLoading={linkLoading}
          linkFailed={linkFailed && confidential}
          onRun={(action) => run({ action })}
          tasksDisabled={!ready || start.isPending}
          pending={start.isPending ? (start.variables?.action ?? null) : null}
          actions={actionsFor(data, mode)}
        />
      </div>
    )
  } else {
    thread = (
      <AiWelcome blocked={!available} onPick={mode === 'general' ? pick : undefined}>
        {hasGeneralNotice(data) ? (
          <GeneralNotice
            status={data}
            id={GENERAL_OFF_ID}
            onAccepted={() => {
              focusWhenReady.current = true
            }}
          />
        ) : null}
      </AiWelcome>
    )
  }

  return (
    <ChatFrame
      scrollKey={`${pendingQuestion ?? ''}:${start.live.text.length}`}
      header={
        <>
          <AiAvatar />
          <div className="min-w-0 flex-1">
            <h2 id="ai-conversation-heading" className="truncate text-base font-semibold text-foreground">
              {t('ai.title')}
            </h2>
          </div>
          <Link to={paths.advocate.aiHistory} aria-label={t('ai.history.title')} title={t('ai.history.title')} className={`${iconLinkClass} lg:hidden`}>
            <History size={20} aria-hidden />
          </Link>
        </>
      }
      bottom={
        <>
          <RequestError message={error} />
          {showToolbar ? (
            loading ? (
              <Skeleton className="h-8 w-80 max-w-full" />
            ) : (
              <Toolbar left={<ModeChips value={mode} onChange={setMode} status={data} />} right={<LanguageSelect value={language} onChange={setLanguage} disabled={start.isPending} />} />
            )
          ) : null}
          {showToolbar && data && !caseAi && !confidential ? <CaseAiUnavailable variant="line" id={CASE_OFF_ID} /> : null}
          {showToolbar && data && confidential ? <GeneralAiUnavailable status={data} /> : null}
          {mode === 'explain_law' ? (
            <ExplainLawForm
              act={act}
              section={section}
              onAct={setAct}
              onSection={setSection}
              onSubmit={(lawParams) => run({ action: 'explain_law', params: lawParams })}
              onStop={start.stop}
              disabled={!available}
              pending={start.isPending}
              errors={errors}
            />
          ) : (
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={(content) => {
                // The question leaves the box as soon as it is sent; it comes back only if the server refuses it.
                setDraft('')
                run({ content })
              }}
              maxLength={data?.max_message_length ?? DEFAULT_MAX_LENGTH}
              sending={start.isPending}
              disabled={!ready}
              waiting={loading}
              error={errors.content}
              placeholder={placeholder}
              onStop={start.stop}
              inputRef={inputRef}
              autoFocus={autoFocus}
            />
          )}
          <AiDisclaimer kind={kind} />
        </>
      }
    >
      {thread}
    </ChatFrame>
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

/** The messages with a day pill ("Today", "Yesterday", a date) wherever the day changes. */
function withDayPills(messages: AiMessage[], render: (message: AiMessage, index: number) => ReactNode, label: (value: string | null) => string): ReactNode[] {
  let previous = ''
  return messages.map((message, index) => {
    const day = dayKey(message.created_at)
    const pill = day !== '' && day !== previous ? <li>
        <CentreNote>{label(message.created_at)}</CentreNote>
      </li> : null
    previous = day || previous
    return (
      <Fragment key={message.uuid}>
        {pill}
        {render(message, index)}
      </Fragment>
    )
  })
}

/** One conversation: the thread, prepared tasks and the answer language above the box, and the ⋮ options. */
export function ConversationPanel({ uuid, status }: { uuid: string; status: StatusQuery }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const query = useAiConversation(uuid)
  const send = useSendAiMessage(uuid)
  const update = useUpdateAiConversation(uuid)
  const toast = useToast()
  const autoFocus = useAutoFocus()
  // A failed first turn from a new chat: its error and the question, read once.
  const [handover] = useState<TurnState | null>(() => (location.state as TurnState | null) ?? null)
  const [turnError, setTurnError] = useState<string | null>(handover?.turnError ?? null)
  const [draft, setDraft] = useState(handover?.draft ?? '')
  const [options, setOptions] = useState(false)

  useEffect(() => {
    if (location.state) void navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate])

  const data = status.data
  const statusFailed = status.isError && !data
  const maxLength = data?.max_message_length ?? DEFAULT_MAX_LENGTH
  const backLink = (
    <Link to={paths.advocate.aiHistory} aria-label={t('ai.history.title')} title={t('ai.history.title')} className={`${iconLinkClass} lg:hidden`}>
      <ArrowLeft size={20} aria-hidden />
    </Link>
  )

  if (!query.data) {
    return (
      <ChatFrame
        scrollKey="loading"
        bottom={
          // The bar is there while the chat loads (so nothing jumps); typing is kept, sending waits.
          query.isError ? undefined : (
            <>
              <Skeleton className="h-8 w-80 max-w-full" />
              <Composer key="composer" value={draft} onChange={setDraft} onSend={() => undefined} maxLength={maxLength} sending={false} disabled waiting autoFocus={autoFocus} />
              <AiDisclaimer />
            </>
          )
        }
        header={
          <>
            {backLink}
            <AiAvatar />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h2 id="ai-conversation-heading" className={query.isError ? 'truncate text-base font-semibold text-foreground' : 'sr-only'}>
                {t('ai.title')}
              </h2>
              {query.isError ? null : <Skeleton className="h-4 w-48 max-w-full" />}
            </div>
          </>
        }
      >
        {query.isError ? (
          <div className="flex flex-1 items-center justify-center">
            <ErrorState title={t('ai.notFound')} description={t('ai.checkConnection')} onRetry={() => void query.refetch()} retrying={query.isFetching} className="w-full max-w-xl shadow-none" />
          </div>
        ) : (
          <SkeletonRows rows={3} label={t('practice.loading')} />
        )}
      </ChatFrame>
    )
  }

  const { conversation, messages } = query.data
  const kind = conversation.kind ?? 'general'
  const allowed = canAsk(data, kind)
  const error = aiRequestError(send.error, t, i18n.resolvedLanguage) ?? (turnError ? aiErrorMessage(turnError, t) : null) ?? requestError(update.error, t)
  const stopped = send.error instanceof AiTurnStopped || params.get('notice') === 'stopped'
  const last = messages.at(-1)
  const retryTurn = last && last.role === 'assistant' && last.status === 'failed' ? turnBefore(messages, messages.length - 1) : null
  const tasks = kind === 'general' ? [] : actionsFor(data, kind)
  const pendingQuestion = send.isPending && send.variables ? (send.variables.content ?? (send.variables.action ? actionLabel(send.variables.action, t, send.variables.params) : '')) : null

  // Drops ?notice=stopped: after a reload, or once the chat goes on, the notice no longer applies.
  const dropNotice = () => {
    if (params.has('notice')) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.delete('notice')
          return next
        },
        { replace: true },
      )
    }
  }

  const turn = (input: AiTurnInput, onSuccess?: () => void, onError?: (failure: Error) => void) => {
    setTurnError(null)
    dropNotice()
    send.mutate(input, { onSuccess, onError })
  }

  const reload = () => {
    send.reset()
    void query.refetch()
    dropNotice()
  }

  const changeLanguage = (language: AiLanguage) =>
    update.mutate({ language }, { onSuccess: () => toast.show({ title: language === 'auto' ? t('ai.languageAutoChanged') : t('ai.languageChanged', { language: aiLanguageName(language, t) }), tone: 'success' }) })

  return (
    <ChatFrame
      scrollKey={`${messages.length}:${send.isPending ? send.live.text.length : -1}`}
      header={
        <>
          {backLink}
          <AiAvatar />
          <div className="min-w-0 flex-1">
            <h2 id="ai-conversation-heading" className="truncate text-base font-semibold text-foreground">
              {conversation.title}
            </h2>
            <ContextLine conversation={conversation} />
          </div>
          <IconButton icon={EllipsisVertical} label={t('ai.options.title')} aria-haspopup="dialog" onClick={() => setOptions(true)} className="shrink-0" />
          {options ? <OptionsDialog conversation={conversation} onClose={() => setOptions(false)} /> : null}
        </>
      }
      bottom={
        <>
          <RequestError message={error} />
          {kind !== 'general' && data && !allowed ? <CaseAiUnavailable variant="alert" /> : null}
          {statusFailed ? <StatusError status={status} /> : null}
          {data && allowed ? (
            <Toolbar
              left={
                tasks.length > 0 ? (
                  <TaskButtons variant="chips" actions={tasks} onRun={(action) => turn({ action })} disabled={send.isPending} pending={send.isPending ? (send.variables?.action ?? null) : null} />
                ) : null
              }
              right={<LanguageSelect value={conversation.language} disabled={send.isPending || update.isPending} onChange={changeLanguage} />}
            />
          ) : !data && !status.isError ? (
            <Skeleton className="h-8 w-80 max-w-full" />
          ) : null}
          <Composer
            key="composer"
            value={draft}
            onChange={setDraft}
            onSend={(content) => {
              // The question leaves the box as soon as it is sent. It comes back if the turn fails, but not
              // after Stop: the question is stored and its answer still arrives.
              setDraft('')
              turn({ content }, undefined, (failure) => {
                if (!(failure instanceof AiTurnStopped)) setDraft((current) => (current === '' ? content : current))
              })
            }}
            maxLength={maxLength}
            sending={send.isPending}
            disabled={!allowed}
            waiting={!data && !status.isError}
            error={fieldErrors(send.error).content}
            placeholder={
              statusFailed
                ? t('ai.composer.placeholderBlocked')
                : data && !allowed
                ? kind === 'general' && data.uses_external_provider && !data.external_consent_at
                  ? t('ai.composer.placeholderConsent')
                  : t('ai.composer.placeholderBlocked')
                : kind === 'case'
                  ? t('ai.composer.placeholderCase')
                  : kind === 'document'
                    ? t('ai.composer.placeholderDocument')
                    : undefined
            }
            onStop={send.stop}
            autoFocus={autoFocus}
          />
          <AiDisclaimer kind={kind} />
        </>
      }
    >
      <MessageList busy={send.isPending}>
        {withDayPills(
          messages,
          (message, index) =>
            message.role === 'user' ? (
              <UserBubble content={userMessageText(message, t)} time={message.created_at} />
            ) : (
              <AssistantBubble
                message={message}
                language={conversation.language}
                onRetry={index === messages.length - 1 && retryTurn && allowed ? () => turn(retryTurn) : undefined}
                retrying={send.isPending}
              />
            ),
          (value) => formatDayLabel(value, t, i18n.resolvedLanguage),
        )}
        {pendingQuestion !== null ? (
          <>
            <UserBubble content={pendingQuestion} pending />
            <LiveAnswerBubble live={send.live} language={conversation.language} />
          </>
        ) : null}
      </MessageList>
      {stopped ? <StoppedNotice onReload={reload} /> : null}
      {kind === 'general' && hasGeneralNotice(data) ? <GeneralNotice status={data} /> : null}
    </ChatFrame>
  )
}
