import { BookOpen, Briefcase, Check, FileText, MessageSquare, Search, Sparkles, type LucideIcon } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Input } from '@/components/ui'
import { useDocuments } from '@/features/documents/queries'
import { useDebouncedValue } from '@/features/practice/hooks'
import { cn } from '@/lib/cn'
import { actionLabel } from './format'
import { caseAiAvailable, NEW_CONVERSATION_MODES, type NewConversationMode } from './modes'
import type { AiAction, AiActionParams, AiConversationKind, AiStatus } from './types'

const MODE_ICONS: Record<NewConversationMode, LucideIcon> = {
  general: MessageSquare,
  case: Briefcase,
  document: FileText,
  explain_law: BookOpen,
}

/** Radio cards: general question, about a case, about a document, explain a law section. */
export function ModeChooser({
  value,
  onChange,
  status,
  disabled,
}: {
  value: NewConversationMode
  onChange: (mode: NewConversationMode) => void
  status: AiStatus | undefined
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const name = useId()
  const caseAi = caseAiAvailable(status)

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" data-testid="ai-mode">
      <legend className="mb-2 text-sm font-medium text-foreground">{t('ai.new.modeLabel')}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {NEW_CONVERSATION_MODES.map((mode) => {
          const Icon = MODE_ICONS[mode]
          const needsLocal = mode === 'case' || mode === 'document'
          const off = disabled || (needsLocal && status !== undefined && !caseAi)
          const selected = value === mode
          return (
            <label
              key={mode}
              className={cn(
                'flex min-w-0 items-start gap-3 rounded-control border p-3 transition-colors focus-within:ring-2 focus-within:ring-primary/30',
                selected ? 'border-primary bg-primary-soft' : 'border-border bg-surface',
                off ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-surface-muted',
              )}
            >
              <input type="radio" name={name} value={mode} checked={selected} disabled={off} onChange={() => onChange(mode)} className="sr-only" />
              <Icon size={18} aria-hidden className={cn('mt-0.5 shrink-0', selected ? 'text-primary' : 'text-muted')} />
              <span className="min-w-0">
                <span className={cn('block text-sm font-medium', selected ? 'text-primary' : 'text-foreground')}>{t(`ai.new.modes.${mode}.title`)}</span>
                <span className="block text-xs text-muted">{t(`ai.new.modes.${mode}.description`)}</span>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Honest reason why case / document questions cannot be asked right now. */
export function CaseAiUnavailable() {
  const { t } = useTranslation()
  return (
    <Alert tone="warning" role="status" title={t('ai.caseAi.unavailableTitle')}>
      <span data-testid="ai-case-unavailable">{t('ai.caseAi.unavailable')}</span>
    </Alert>
  )
}

/** "Passages are found by meaning / by keywords" for case and document questions. */
export function SearchModeNote({ status }: { status: AiStatus | undefined }) {
  const { t } = useTranslation()
  const mode = status?.document_search
  if (mode !== 'semantic' && mode !== 'keyword') return null
  return (
    <p className="flex items-start gap-2 text-xs text-muted" data-testid="ai-search-mode">
      <Search size={12} aria-hidden className="mt-0.5 shrink-0" />
      {t(`ai.caseAi.search.${mode}`)}
    </p>
  )
}

/** Prepared tasks for a case or document (summary, court questions, …). */
export function TaskButtons({
  actions,
  onRun,
  disabled,
  pending,
}: {
  actions: AiAction[]
  onRun: (action: AiAction) => void
  disabled: boolean
  pending?: AiAction | null
}) {
  const { t } = useTranslation()
  if (actions.length === 0) return null
  return (
    <div role="group" aria-label={t('ai.tasks.title')} className="flex flex-col gap-2" data-testid="ai-tasks">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t('ai.tasks.title')}</p>
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button key={action} variant="secondary" size="sm" icon={Sparkles} disabled={disabled} loading={pending === action} onClick={() => onRun(action)}>
            {actionLabel(action, t)}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** Act + section → "Explain Section 103 of BNS" (answered from the library when it has the act). */
export function ExplainLawForm({
  onSubmit,
  disabled,
  pending,
  errors,
}: {
  onSubmit: (params: AiActionParams) => void
  disabled: boolean
  pending: boolean
  errors: Record<string, string>
}) {
  const { t } = useTranslation()
  const [act, setAct] = useState('')
  const [section, setSection] = useState('')
  const ready = act.trim() !== '' && section.trim() !== ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready && !disabled && !pending) onSubmit({ act: act.trim(), section: section.trim() })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate data-testid="ai-explain-law">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Input
          label={t('ai.explain.act')}
          hint={t('ai.explain.actHint')}
          value={act}
          maxLength={120}
          onChange={(event) => setAct(event.target.value)}
          error={errors['params.act']}
        />
        <Input
          label={t('ai.explain.section')}
          hint={t('ai.explain.sectionHint')}
          value={section}
          maxLength={20}
          onChange={(event) => setSection(event.target.value)}
          error={errors['params.section']}
        />
      </div>
      <Button type="submit" icon={BookOpen} className="self-start" disabled={!ready || disabled} loading={pending}>
        {t('ai.explain.submit')}
      </Button>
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
  const results = useDocuments({ case: caseUuid, q, sort: 'recent', per_page: 10 }, value === null && caseUuid !== '')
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
      <ul id={listId} className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-control border border-border" aria-label={t('ai.new.documentResults')}>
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

/** "Case" / "Document" / "General" pill for a conversation. */
export function KindBadge({ kind }: { kind: AiConversationKind }) {
  const { t } = useTranslation()
  return (
    <Badge tone={kind === 'case' ? 'primary' : kind === 'document' ? 'accent' : 'neutral'} data-testid="ai-kind">
      {t(`ai.kinds.${kind}`)}
    </Badge>
  )
}
