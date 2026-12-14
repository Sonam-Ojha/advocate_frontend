import { SendHorizontal } from 'lucide-react'
import type { FormEvent, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Textarea } from '@/components/ui'
import { formatNumber } from './format'

interface ComposerProps {
  value: string
  onChange: (value: string) => void
  onSend: (text: string) => void
  /** From GET /ai/status (`max_message_length`). */
  maxLength: number
  sending: boolean
  /** The assistant cannot be used right now (status) — typing is still allowed. */
  disabled: boolean
  error?: string
  /** Defaults to "Ask a legal question…". */
  placeholder?: string
}

/** Question box: Enter sends, Shift+Enter adds a line; locked while an answer is on its way. */
export function Composer({ value, onChange, onSend, maxLength, sending, disabled, error, placeholder }: ComposerProps) {
  const { t, i18n } = useTranslation()
  const text = value.trim()
  const canSend = !disabled && !sending && text !== '' && value.length <= maxLength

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

  return (
    <form onSubmit={submit} className="flex flex-col gap-2" noValidate data-testid="ai-composer">
      <Textarea
        label={t('ai.composer.label')}
        hideLabel
        placeholder={placeholder ?? t('ai.composer.placeholder')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        maxLength={maxLength}
        rows={3}
        readOnly={sending}
        error={error}
        textareaClassName="resize-y"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted" aria-live="off">
          {t('ai.composer.hint')} · {formatNumber(value.length, i18n.resolvedLanguage)} / {formatNumber(maxLength, i18n.resolvedLanguage)}
        </span>
        <Button type="submit" icon={SendHorizontal} disabled={!canSend} loading={sending}>
          {t('ai.composer.send')}
        </Button>
      </div>
    </form>
  )
}
