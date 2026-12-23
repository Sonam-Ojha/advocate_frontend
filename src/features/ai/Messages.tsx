import { CircleAlert, Copy, FileWarning, RotateCw, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Spinner, useToast } from '@/components/ui'
import { formatMessageTime } from '@/features/chat/format'
import { cn } from '@/lib/cn'
import { aiErrorMessage, aiLang } from './format'
import { CitationsList, SourcesList } from './Grounding'
import { RichText } from './RichText'
import type { LiveAnswer } from './stream'
import type { AiLanguage, AiMessage } from './types'

/** The user's question: right-aligned, plain text with its line breaks, and the clock time. */
export function UserBubble({ content, time, pending = false }: { content: string; time?: string | null; pending?: boolean }) {
  const { t, i18n } = useTranslation()
  const clock = time ? formatMessageTime(time, i18n.resolvedLanguage) : ''
  return (
    <li className="flex justify-end" data-testid="ai-message-user">
      <div
        className={cn(
          'flex max-w-[86%] min-w-0 flex-col gap-1 rounded-card rounded-tr-sm bg-primary px-4 py-2.5 text-primary-foreground',
          pending && 'opacity-80',
        )}
      >
        <span className="sr-only">{t('ai.message.you')}</span>
        <p className="text-sm break-words whitespace-pre-wrap">{content}</p>
        {clock ? <span className="self-end text-xs opacity-80">{clock}</span> : null}
      </div>
    </li>
  )
}

/** "Copy answer": copies the text and says so (hidden where the browser has no clipboard). */
function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  if (typeof navigator === 'undefined' || !navigator.clipboard) return null
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast.show({ title: t('ai.message.copied'), tone: 'success' }),
      () => toast.show({ title: t('ai.message.copyFailed'), tone: 'danger' }),
    )
  return (
    <button
      type="button"
      aria-label={t('ai.message.copy')}
      title={t('ai.message.copy')}
      onClick={() => void copy()}
      className="inline-flex size-8 items-center justify-center rounded-pill border border-border bg-surface text-muted transition-colors hover:bg-primary-soft hover:text-primary"
    >
      <Copy size={14} aria-hidden />
    </button>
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
  const time = formatMessageTime(message.created_at, i18n.resolvedLanguage)

  if (message.status === 'failed' || message.content === null) {
    return (
      <li className="flex justify-start" data-testid="ai-message-failed">
        <div className="flex max-w-[86%] min-w-0 flex-col gap-2 rounded-card rounded-tl-sm border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-foreground">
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

  const by = message.provider === 'library' ? t('ai.message.answeredByLibrary') : message.provider_label ? t('ai.message.answeredBy', { provider: message.provider_label }) : null
  return (
    <li className="flex flex-col items-start gap-1.5" data-testid="ai-message-assistant">
      <div className="flex max-w-[86%] min-w-0 flex-col gap-3 rounded-card rounded-tl-sm border border-border bg-surface px-4 py-3 text-sm leading-6 text-foreground shadow-card">
        <div lang={aiLang(language)}>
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
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <Sparkles size={12} aria-hidden />
          {[by, time].filter(Boolean).join(' · ')}
          {message.used_fallback ? (
            <Badge tone="warning" data-testid="ai-fallback">
              {t('ai.message.fallback')}
            </Badge>
          ) : null}
        </p>
      </div>
      <CopyButton text={message.content} />
    </li>
  )
}

/**
 * The answer while it streams in: "Thinking…" (or the sources being read), then the text as it arrives
 * (rendered like the final answer, through RichText) with "Writing…", and the sources it uses.
 * Stopping is the box's stop button.
 */
export function LiveAnswerBubble({ live, language }: { live: LiveAnswer; language: AiLanguage }) {
  const { t } = useTranslation()
  return (
    <li className="flex justify-start" data-testid="ai-message-live">
      <div className="flex max-w-[86%] min-w-0 flex-col gap-3 rounded-card rounded-tl-sm border border-border bg-surface px-4 py-3 text-sm leading-6 text-foreground shadow-card">
        {live.text ? (
          <div lang={aiLang(language)}>
            <span className="sr-only">{t('ai.message.assistant')}</span>
            <RichText text={live.text} />
          </div>
        ) : (
          <div role="status" className="flex items-center gap-2 text-muted">
            <Spinner />
            {live.sources.length > 0 ? t('ai.stream.reading', { count: live.sources.length }) : t('ai.thinking')}
          </div>
        )}
        <SourcesList sources={live.sources} />
        {live.text ? (
          <p role="status" className="flex items-center gap-2 text-xs text-muted">
            <Spinner />
            {t('ai.stream.writing')}
          </p>
        ) : null}
      </div>
    </li>
  )
}
