import { ArrowUp, Square } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { formatNumber } from './format'

interface ComposerProps {
  value: string
  onChange: (value: string) => void
  onSend: (text: string) => void
  /** From GET /ai/status (`max_message_length`). */
  maxLength: number
  sending: boolean
  /** Nothing can be asked here right now; the placeholder says why. */
  disabled: boolean
  /** The assistant's status is still loading: typing is kept, sending waits. */
  waiting?: boolean
  error?: string
  /** Defaults to "Ask a legal question…". */
  placeholder?: string
  /** While an answer streams in, the send button becomes "Stop the answer". */
  onStop?: () => void
  /** The question box, for the suggestions and the consent card to focus. */
  inputRef?: RefObject<HTMLTextAreaElement | null>
  /** Desktop with a mouse only, so phones do not open the keyboard. */
  autoFocus?: boolean
}

const MAX_HEIGHT = 160

/**
 * The question box: grows with its text up to 160 px, Enter sends, Shift+Enter adds a line (and an IME
 * composition is never sent). The round send button turns into a stop button while the answer streams in.
 */
export function Composer({ value, onChange, onSend, maxLength, sending, disabled, waiting = false, error, placeholder, onStop, inputRef, autoFocus = false }: ComposerProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const own = useRef<HTMLTextAreaElement | null>(null)
  const text = value.trim()
  const canSend = !disabled && !sending && text !== '' && value.length <= maxLength
  const showCount = value.length >= maxLength * 0.9
  const locked = disabled && !waiting

  const setRef = (element: HTMLTextAreaElement | null) => {
    own.current = element
    if (inputRef) inputRef.current = element
  }

  useLayoutEffect(() => {
    const element = own.current
    if (!element) return
    element.style.height = 'auto'
    if (element.scrollHeight > 0) element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT)}px`
  }, [value])

  useEffect(() => {
    if (autoFocus && !locked) own.current?.focus()
  }, [autoFocus, locked])

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (canSend) onSend(text)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  const lang = i18n.resolvedLanguage
  return (
    <form onSubmit={submit} className="flex flex-col gap-1" noValidate data-testid="ai-composer">
      <div
        className={cn(
          'flex items-end gap-2 rounded-card border bg-surface py-1.5 pr-1.5 pl-3 transition-colors focus-within:border-primary',
          error ? 'border-danger' : 'border-border',
          locked && 'opacity-60',
        )}
      >
        <label htmlFor={id} className="sr-only">
          {t('ai.composer.label')}
        </label>
        <textarea
          ref={setRef}
          id={id}
          rows={1}
          value={value}
          placeholder={placeholder ?? t('ai.composer.placeholder')}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={maxLength}
          readOnly={sending}
          disabled={locked}
          aria-invalid={error ? true : undefined}
          aria-describedby={[`${id}-hint`, error && `${id}-error`, showCount && `${id}-count`].filter(Boolean).join(' ')}
          className="thin-scrollbar block max-h-40 min-w-0 flex-1 resize-none self-center bg-transparent py-2 text-sm leading-6 text-foreground placeholder:text-muted focus:outline-none disabled:cursor-not-allowed"
        />
        <span id={`${id}-hint`} className="sr-only">
          {t('ai.composer.hint')}
        </span>
        {sending && onStop ? (
          <button
            type="button"
            onClick={onStop}
            aria-label={t('ai.composer.stop')}
            title={t('ai.composer.stop')}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-pill border border-danger bg-danger-soft text-danger-strong transition-colors hover:bg-danger/15"
            data-testid="ai-stop"
          >
            <Square size={14} fill="currentColor" aria-hidden />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label={t('ai.composer.send')}
            title={t('ai.composer.send')}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-primary"
          >
            <ArrowUp size={18} aria-hidden />
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger-strong">
          {error}
        </p>
      ) : null}
      {showCount ? (
        <p id={`${id}-count`} aria-live="polite" className={cn('text-right text-xs', value.length >= maxLength ? 'text-danger-strong' : 'text-muted')} data-testid="ai-count">
          {t('ai.composer.length', { count: formatNumber(value.length, lang), max: formatNumber(maxLength, lang) } as Record<string, string>)}
        </p>
      ) : null}
    </form>
  )
}
