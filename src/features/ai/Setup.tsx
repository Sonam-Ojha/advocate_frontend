import {
  BookOpenText,
  Briefcase,
  Check,
  ClipboardList,
  FileSearch,
  FileText,
  Info,
  ListChecks,
  Lock,
  MessageCircle,
  MessageCircleQuestion,
  ScrollText,
  Search,
  Sparkles,
  Square,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, Input, SkeletonRows, Spinner } from '@/components/ui'
import { useDocuments } from '@/features/documents/queries'
import { CasePicker, type PickedCase } from '@/features/practice/CasePicker'
import { useDebouncedValue } from '@/features/practice/hooks'
import { cn } from '@/lib/cn'
import { actionLabel } from './format'
import { caseAiAvailable, NEW_CONVERSATION_MODES, type NewConversationMode } from './modes'
import type { AiAction, AiActionParams, AiConversationKind, AiStatus } from './types'

/** id of the "case and document questions are off" text that the locked chips point to. */
export const CASE_OFF_ID = 'ai-case-off'

/** id of the "the assistant cannot answer" text that the locked general and law chips point to. */
export const GENERAL_OFF_ID = 'ai-general-off'

const MODE_ICONS: Record<NewConversationMode, LucideIcon> = {
  general: MessageCircle,
  case: Briefcase,
  document: FileText,
  explain_law: ScrollText,
}

const TASK_ICONS: Record<AiAction, LucideIcon> = {
  explain_law: ScrollText,
  case_summary: ClipboardList,
  court_questions: MessageCircleQuestion,
  case_preparation: ListChecks,
  document_summary: FileText,
  document_analysis: FileSearch,
}

/**
 * What a new question is about, as one row of chips (real radios): general question, about a case, about a
 * document, explain a law section. Case and document need the local model; general and law need `available`
 * (or only the consent, which their pane asks for). One sideways-scrolling row on phones; wraps from `sm`.
 */
export function ModeChips({ value, onChange, status }: { value: NewConversationMode; onChange: (mode: NewConversationMode) => void; status: AiStatus | undefined }) {
  const { t } = useTranslation()
  const caseAi = caseAiAvailable(status)
  const generalOff = !status?.available && status?.reason !== 'consent_required'

  return (
    <fieldset className="min-w-0" data-testid="ai-mode">
      <legend className="sr-only">{t('ai.new.modeLabel')}</legend>
      <div className="no-scrollbar flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible">
        {NEW_CONVERSATION_MODES.map((mode) => {
          const Icon = MODE_ICONS[mode]
          const needsLocal = mode === 'case' || mode === 'document'
          const off = needsLocal ? !caseAi : generalOff
          const selected = value === mode
          return (
            <label
              key={mode}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-pill border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30',
                selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-muted',
                off ? 'cursor-not-allowed opacity-45' : cn('cursor-pointer', !selected && 'hover:text-foreground'),
              )}
            >
              <input
                type="radio"
                name="ai-mode"
                value={mode}
                checked={selected}
                disabled={off}
                onChange={() => onChange(mode)}
                aria-describedby={off ? (needsLocal ? CASE_OFF_ID : GENERAL_OFF_ID) : undefined}
                className="sr-only"
              />
              <Icon size={14} aria-hidden />
              {t(`ai.new.modes.${mode}.title`)}
              {off ? <Lock size={12} aria-hidden /> : null}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/**
 * Honest reason why case / document questions cannot be asked: one muted line under the chips, or an alert
 * in a case / document conversation (and in the setup card of a deep link).
 */
export function CaseAiUnavailable({ variant = 'alert', id }: { variant?: 'line' | 'alert'; id?: string }) {
  const { t } = useTranslation()
  const text = (
    <span id={id} data-testid="ai-case-unavailable">
      {t('ai.caseAi.unavailable')}
    </span>
  )
  if (variant === 'line') {
    return (
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <Info size={12} aria-hidden className="mt-0.5 shrink-0" />
        {text}
      </p>
    )
  }
  return (
    <Alert tone="warning" role="status">
      {text}
    </Alert>
  )
}

/** Why general and law questions cannot be asked: one muted line under the chips while a case or document is chosen. */
export function GeneralAiUnavailable({ status }: { status: AiStatus }) {
  const { t } = useTranslation()
  if (status.available || status.reason === null || status.reason === 'consent_required') return null
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted">
      <Info size={12} aria-hidden className="mt-0.5 shrink-0" />
      <span id={GENERAL_OFF_ID} data-testid="ai-general-unavailable">
        {t(`ai.reason.${status.reason}.body`)}
      </span>
    </p>
  )
}

/** "Relevant passages are found by meaning / by keywords", or that document search is not available. */
export function SearchModeNote({ status }: { status: AiStatus | undefined }) {
  const { t } = useTranslation()
  const mode = status?.document_search
  if (mode !== 'semantic' && mode !== 'keyword' && mode !== 'unavailable') return null
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted" data-testid="ai-search-mode">
      <Search size={12} aria-hidden className="mt-0.5 shrink-0" />
      {t(`ai.caseAi.search.${mode}`)}
    </p>
  )
}

/**
 * Prepared tasks for a case or document (summary, court questions, …): a labelled group in the setup card,
 * or one sideways-scrolling row of chips above the box of a case / document conversation.
 */
export function TaskButtons({
  actions,
  onRun,
  disabled,
  pending,
  variant = 'card',
}: {
  actions: AiAction[]
  onRun: (action: AiAction) => void
  disabled: boolean
  pending?: AiAction | null
  variant?: 'card' | 'chips'
}) {
  const { t } = useTranslation()
  const labelId = useId()
  const tasks = actions.filter((action) => action !== 'explain_law')
  if (tasks.length === 0) return null
  const buttons = tasks.map((action) => {
    const Icon = TASK_ICONS[action] ?? Sparkles
    return (
      <button
        key={action}
        type="button"
        disabled={disabled}
        aria-busy={pending === action || undefined}
        onClick={() => onRun(action)}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill border border-border bg-surface px-3 text-sm font-medium whitespace-nowrap text-foreground shadow-card transition-colors hover:bg-surface-muted disabled:pointer-events-none disabled:opacity-50"
      >
        {pending === action ? <Spinner /> : <Icon size={16} aria-hidden className="text-primary" />}
        {actionLabel(action, t)}
      </button>
    )
  })

  if (variant === 'chips') {
    return (
      <div role="group" aria-label={t('ai.tasks.title')} className="no-scrollbar flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible" data-testid="ai-tasks">
        {buttons}
      </div>
    )
  }
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2" data-testid="ai-tasks">
      <p id={labelId} className="text-sm font-medium text-foreground">
        {t('ai.tasks.title')}
      </p>
      <div className="flex flex-wrap gap-2">{buttons}</div>
    </div>
  )
}

/**
 * Act + section → "Explain Section 103 of BNS" (answered from the library when it has the act). In place of
 * the box. The parent keeps the act and section, so a refused turn keeps them; Stop replaces Explain while
 * the answer streams in.
 */
export function ExplainLawForm({
  act,
  section,
  onAct,
  onSection,
  onSubmit,
  onStop,
  disabled,
  pending,
  errors,
}: {
  act: string
  section: string
  onAct: (value: string) => void
  onSection: (value: string) => void
  onSubmit: (params: AiActionParams) => void
  onStop?: () => void
  disabled: boolean
  pending: boolean
  errors: Record<string, string>
}) {
  const { t } = useTranslation()
  const id = useId()
  const ready = act.trim() !== '' && section.trim() !== ''
  const actError = errors['params.act']
  const sectionError = errors['params.section']

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready && !disabled && !pending) onSubmit({ act: act.trim(), section: section.trim() })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1" noValidate data-testid="ai-explain-law">
      <div className="grid items-center gap-2 rounded-card border border-border bg-surface p-1.5 focus-within:border-primary sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
        <Input
          label={t('ai.explain.act')}
          hideLabel
          placeholder={t('ai.explain.actPlaceholder')}
          value={act}
          maxLength={120}
          readOnly={pending}
          onChange={(event) => onAct(event.target.value)}
          aria-invalid={actError ? true : undefined}
          aria-describedby={actError ? `${id}-act-error` : undefined}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:contents">
          <Input
            label={t('ai.explain.section')}
            hideLabel
            placeholder={t('ai.explain.sectionPlaceholder')}
            value={section}
            maxLength={20}
            readOnly={pending}
            onChange={(event) => onSection(event.target.value)}
            aria-invalid={sectionError ? true : undefined}
            aria-describedby={sectionError ? `${id}-section-error` : undefined}
          />
          {pending && onStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={t('ai.composer.stop')}
              title={t('ai.composer.stop')}
              className="inline-flex size-10 shrink-0 items-center justify-center justify-self-end rounded-pill border border-danger bg-danger-soft text-danger-strong transition-colors hover:bg-danger/15"
              data-testid="ai-stop"
            >
              <Square size={14} fill="currentColor" aria-hidden />
            </button>
          ) : (
            <Button type="submit" icon={BookOpenText} disabled={!ready || disabled} loading={pending}>
              {t('ai.explain.submit')}
            </Button>
          )}
        </div>
      </div>
      {actError ? (
        <p id={`${id}-act-error`} className="text-xs font-medium text-danger-strong">
          {actError}
        </p>
      ) : null}
      {sectionError ? (
        <p id={`${id}-section-error`} className="text-xs font-medium text-danger-strong">
          {sectionError}
        </p>
      ) : null}
    </form>
  )
}

export interface PickedDocument {
  uuid: string
  title: string
  /** false when the document has no extracted text yet (the assistant cannot read it). */
  readable: boolean
}

/** One of the chosen case's documents: search, then choose; the choice shows as a card with "Change". */
export function DocumentPicker({
  caseUuid,
  value,
  onChange,
}: {
  caseUuid: string
  value: PickedDocument | null
  onChange: (next: PickedDocument | null) => void
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search, 250)
  const results = useDocuments({ case: caseUuid, q, sort: 'recent', per_page: 8 }, value === null && caseUuid !== '')
  const listId = useId()
  const label = t('ai.new.document')

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-primary/30 bg-primary-soft p-3" data-testid="picked-document">
          <span className="flex min-w-0 items-center gap-2">
            <FileText size={18} aria-hidden className="shrink-0 text-primary" />
            <span className="min-w-0 truncate text-sm font-medium text-foreground">{value.title}</span>
          </span>
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            {t('casePicker.change')}
          </Button>
        </div>
        {!value.readable ? <p className="text-xs text-warning-strong">{t('ai.new.documentNoText')}</p> : null}
      </div>
    )
  }

  const options = results.data?.items ?? []
  return (
    <div className="flex flex-col gap-2">
      <Input type="search" label={label} placeholder={t('ai.new.documentSearch')} value={search} onChange={(event) => setSearch(event.target.value)} aria-controls={listId} />
      <ul id={listId} className="thin-scrollbar flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-control border border-border" aria-label={t('ai.new.documentResults')}>
        {options.length === 0 ? (
          <li className="px-3 py-2.5 text-sm text-muted">{results.isFetching ? t('practice.loading') : t('ai.new.noDocuments')}</li>
        ) : (
          options.map((item) => (
            <li key={item.uuid}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none"
                onClick={() => onChange({ uuid: item.uuid, title: item.title, readable: item.text?.status === 'completed' })}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{item.title}</span>
                  {item.text?.status !== 'completed' ? <span className="block truncate text-xs text-muted">{t('ai.new.noTextYet')}</span> : null}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-primary">
                  <Check size={16} aria-hidden />
                  {t('casePicker.choose')}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}

/**
 * The card that replaces the greeting in case and document mode: the case (and document) to ask about,
 * how passages are found and the prepared tasks. A deep link (?case= / ?document=) fills it in.
 */
export function NewChatSetup({
  mode,
  status,
  pickedCase,
  onCase,
  pickedDocument,
  onDocument,
  linkLoading,
  linkFailed,
  onRun,
  tasksDisabled,
  pending,
  actions,
}: {
  mode: 'case' | 'document'
  status: AiStatus | undefined
  pickedCase: PickedCase | null
  onCase: (next: PickedCase | null) => void
  pickedDocument: PickedDocument | null
  onDocument: (next: PickedDocument | null) => void
  linkLoading: boolean
  linkFailed: boolean
  onRun: (action: AiAction) => void
  tasksDisabled: boolean
  pending: AiAction | null
  actions: AiAction[]
}) {
  const { t } = useTranslation()
  const caseAi = caseAiAvailable(status)
  const target = mode === 'case' ? pickedCase : pickedDocument
  // How passages are found: once the case (or a readable document) is picked.
  const showSearchNote = mode === 'case' ? pickedCase !== null : pickedDocument?.readable === true

  return (
    <Card className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4" data-testid="ai-new-setup">
      {linkFailed ? (
        <Alert tone="warning" role="status">
          {t('ai.new.linkUnavailable')}
        </Alert>
      ) : null}
      {status && !caseAi ? (
        <CaseAiUnavailable variant="alert" id={CASE_OFF_ID} />
      ) : !status || linkLoading ? (
        <SkeletonRows rows={3} avatar={false} label={t('practice.loading')} className="-mx-4" />
      ) : (
        <>
          <CasePicker value={pickedCase} onChange={onCase} label={mode === 'document' ? t('ai.new.documentCase') : t('ai.new.case')} />
          {mode === 'document' && pickedCase ? <DocumentPicker caseUuid={pickedCase.uuid} value={pickedDocument} onChange={onDocument} /> : null}
          {showSearchNote ? <SearchModeNote status={status} /> : null}
          {target ? <TaskButtons actions={actions} onRun={onRun} disabled={tasksDisabled} pending={pending} /> : null}
        </>
      )}
    </Card>
  )
}

/** "Case" / "Document" / "General" pill for a conversation. */
export function KindBadge({ kind }: { kind: AiConversationKind }) {
  const { t } = useTranslation()
  return (
    <Badge tone={kind === 'case' ? 'primary' : kind === 'document' ? 'accent' : 'neutral'} data-testid="ai-kind">
      {t(`ai.kinds.${kind}`)}
    </Badge>
  )
}
