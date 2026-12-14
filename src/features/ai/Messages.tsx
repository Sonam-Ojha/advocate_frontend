import { CircleAlert, FileWarning, RotateCw, Sparkles, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Spinner } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/features/dashboard/format'
import { aiErrorMessage } from './format'
import { CitationsList, SourcesList } from './Grounding'
import { RichText } from './RichText'
import type { LiveAnswer } from './stream'
import type { AiLanguage, AiMessage } from './types'

/** The user's question: right-aligned, plain text with its line breaks. */
export function UserBubble({ content, pending = false }: { content: string; pending?: boolean }) {
  const { t } = useTranslation()
  return (
    <li className="flex justify-end" data-testid="ai-message-user">
      <div className="flex max-w-[85%] min-w-0 flex-col items-end gap-1">
        <span className="sr-only">{t('ai.message.you')}</span>
        <p className={cn('rounded-card rounded-br-sm bg-primary px-4 py-2.5 text-sm break-words whitespace-pre-wrap text-primary-foreground', pending && 'opacity-80')}>
          {content}
        </p>
      </div>
    </li>
  )
}

interface AssistantBubbleProps {
  message: AiMessage
  language: AiLanguage
  /** Offered on the last failed answer: re-sends the question before it. */
  onRetry?: () => void
  retrying?: boolean
}

export function AssistantBubble({ message, language, onRetry, retrying }: AssistantBubbleProps) {
  const { t, i18n } = useTranslation()
  const time = formatDateTime(message.created_at, i18n.resolvedLanguage)

  if (message.status === 'failed' || message.content === null) {
    return (
      <li className="flex justify-start" data-testid="ai-message-failed">
        <div className="flex max-w-[85%] min-w-0 flex-col gap-2 rounded-card rounded-bl-sm border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-foreground">
          <p className="flex items-start gap-2">
            <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-danger-strong" />
            <span>
              <span className="font-medium">{t('ai.message.failed')}</span> {aiErrorMessage(message.error_code, t)}
            </span>
          </p>
          {onRetry ? (
            <Button variant="secondary" size="sm" icon={RotateCw} className="self-start" loading={retrying} onClick={onRetry}>
              {t('ai.message.retry')}
            </Button>
          ) : null}
        </div>
      </li>
    )
  }

  return (
    <li className="flex justify-start" data-testid="ai-message-assistant">
      <div className="flex max-w-[92%] min-w-0 flex-col gap-1.5 sm:max-w-[85%]">
        <div lang={language} className="rounded-card rounded-bl-sm border border-border bg-surface-muted px-4 py-3 text-sm leading-6 text-foreground">
          <span className="sr-only">{t('ai.message.assistant')}</span>
          <RichText text={message.content} />
        </div>
        {message.partial ? (
          <p className="flex items-start gap-2 rounded-control border border-warning/25 bg-warning-soft px-3 py-2 text-xs text-foreground" data-testid="ai-partial">
            <FileWarning size={14} aria-hidden className="mt-0.5 shrink-0 text-warning-strong" />
            {t('ai.message.partial')}
          </p>
        ) : null}
        <CitationsList message={message} />
        <SourcesList sources={message.sources ?? []} />
        <p className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted">
          <Sparkles size={12} aria-hidden />
          {[message.provider === 'library' ? t('ai.message.answeredByLibrary') : message.provider_label ? t('ai.message.answeredBy', { provider: message.provider_label }) : null, time].filter(Boolean).join(' · ')}
          {message.used_fallback ? (
            <Badge tone="warning" data-testid="ai-fallback">
              {t('ai.message.fallback')}
            </Badge>
          ) : null}
        </p>
      </div>
    </li>
  )
}

/**
 * The answer while it streams in: text as it arrives (rendered like the final
 * answer, through RichText), the sources it uses and a stop button.
 */
export function LiveAnswerBubble({ live, language, onStop }: { live: LiveAnswer; language: AiLanguage; onStop: () => void }) {
  const { t } = useTranslation()
  return (
    <li className="flex justify-start" data-testid="ai-message-live">
      <div className="flex max-w-[92%] min-w-0 flex-col gap-1.5 sm:max-w-[85%]">
        {live.text ? (
          <div lang={language} className="rounded-card rounded-bl-sm border border-border bg-surface-muted px-4 py-3 text-sm leading-6 text-foreground">
            <span className="sr-only">{t('ai.message.assistant')}</span>
            <RichText text={live.text} />
          </div>
        ) : (
          <div role="status" className="flex items-center gap-2 rounded-card rounded-bl-sm border border-border bg-surface-muted px-4 py-3 text-sm text-muted">
            <Spinner />
            {live.sources.length > 0 ? t('ai.stream.reading', { count: live.sources.length }) : t('ai.thinking')}
          </div>
        )}
        <SourcesList sources={live.sources} />
        <p className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted">
          {live.text ? <span role="status">{t('ai.stream.writing')}</span> : null}
          <Button variant="secondary" size="sm" icon={Square} onClick={onStop} data-testid="ai-stop">
            {t('ai.stream.stop')}
          </Button>
        </p>
      </div>
    </li>
  )
}
