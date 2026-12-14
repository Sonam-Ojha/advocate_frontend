import { Mic, Paperclip, Pencil, SendHorizontal, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, IconButton } from '@/components/ui'
import { formatBytes } from '@/features/documents/format'
import { uploadLimitText, useUploadLimitMb } from '@/features/system/uploads'
import { ApiError } from '@/lib/api/client'
import { cn } from '@/lib/cn'
import { PickedFiles, VoiceRecorder } from './Attachments'
import { canRecordVoice } from './voice'
import { ReplyQuoteView } from './MessageBubble'
import type { OutgoingInput } from './outbox'
import { sendTyping } from './queries'
import type { ChatLimits, Message, ReplyQuote } from './types'

interface ComposerProps {
  conversation: string
  limits: ChatLimits
  replyTo: ReplyQuote | null
  onCancelReply: () => void
  editing: Message | null
  onCancelEdit: () => void
  onSaveEdit: (message: Message, body: string) => Promise<unknown>
  /** Group admins may post announcements. */
  canAnnounce: boolean
  onSend: (input: OutgoingInput) => void
}

const TYPING_EVERY_MS = 4000

/** Text with Enter to send (Shift+Enter: new line), files, voice, reply and edit modes. */
export function Composer({ conversation, limits, replyTo, onCancelReply, editing, onCancelEdit, onSaveEdit, canAnnounce, onSend }: ComposerProps) {
  const { t, i18n } = useTranslation()
  // Phase 19 (D6): the chat file limit set in the console (the conversation's own limit until the config arrives).
  const fileMb = useUploadLimitMb('chat', limits.max_upload_mb)
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [announcement, setAnnouncement] = useState(false)
  const [recording, setRecording] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const lastTyping = useRef(0)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [editingUuid, setEditingUuid] = useState<string | null>(null)

  // Entering edit mode puts the message text in the box; leaving it clears the box.
  if ((editing?.uuid ?? null) !== editingUuid) {
    setEditingUuid(editing?.uuid ?? null)
    setBody(editing ? (editing.body ?? '') : '')
    setFiles([])
    setProblem(null)
  }

  useEffect(() => {
    if (editing || replyTo) textarea.current?.focus()
  }, [editing, replyTo])

  // Grow with the text up to about six lines.
  useEffect(() => {
    const element = textarea.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 168)}px`
  }, [body])

  const onType = (value: string) => {
    setBody(value)
    setProblem(null)
    const now = Date.now()
    if (!editing && value.trim() !== '' && now - lastTyping.current > TYPING_EVERY_MS) {
      lastTyping.current = now
      void sendTyping(conversation).catch(() => undefined)
    }
  }

  const pickFiles = (list: FileList | null) => {
    if (!list) return
    const picked = Array.from(list)
    const allowed = new Set(limits.types.map((type) => type.toLowerCase()))
    const maxBytes = fileMb * 1024 * 1024
    for (const file of picked) {
      const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
      if (allowed.size > 0 && !allowed.has(extension)) {
        setProblem(t('chat.composer.fileType', { name: file.name }))
        return
      }
      if (file.size > maxBytes) {
        setProblem(t('chat.composer.fileSize', { name: file.name, max: formatBytes(maxBytes, i18n.resolvedLanguage) }))
        return
      }
    }
    const next = [...files, ...picked]
    if (next.length > limits.max_files) {
      setProblem(t('chat.composer.tooManyFiles', { count: limits.max_files }))
      return
    }
    setFiles(next)
    setProblem(null)
  }

  const submit = async () => {
    const text = body.trim()
    if (text.length > limits.max_length) {
      setProblem(t('chat.composer.tooLong', { count: limits.max_length }))
      return
    }
    if (editing) {
      if (text === '' || text === editing.body) {
        onCancelEdit()
        return
      }
      setSaving(true)
      try {
        await onSaveEdit(editing, text)
        onCancelEdit()
      } catch (error) {
        setProblem(error instanceof ApiError ? error.message : t('chat.errors.generic'))
      } finally {
        setSaving(false)
      }
      return
    }
    if (text === '' && files.length === 0) return
    onSend({ conversation, body: text, files, reply_to: replyTo, announcement: canAnnounce && announcement })
    setBody('')
    setFiles([])
    setAnnouncement(false)
    onCancelReply()
    textarea.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      if (editing) onCancelEdit()
      else if (replyTo) onCancelReply()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit()
    }
  }

  if (recording) {
    return (
      <div className="border-t border-border bg-surface p-3">
        <VoiceRecorder
          maxSeconds={limits.voice_max_seconds}
          onCancel={() => setRecording(false)}
          onSend={(file, seconds) => {
            setRecording(false)
            onSend({ conversation, body: '', files: [file], voice: true, duration: seconds, reply_to: replyTo })
            onCancelReply()
          }}
        />
      </div>
    )
  }

  const empty = body.trim() === '' && files.length === 0
  return (
    <div className="flex flex-col gap-2 border-t border-border bg-surface p-3" data-testid="composer">
      {editing ? (
        <div className="flex items-center gap-2 rounded-control bg-primary-soft px-3 py-1.5 text-sm text-foreground">
          <Pencil size={14} aria-hidden className="text-primary" />
          <span className="min-w-0 flex-1 truncate">{t('chat.composer.editing')}</span>
          <IconButton icon={X} label={t('chat.composer.cancelEdit')} onClick={onCancelEdit} className="size-8" />
        </div>
      ) : replyTo ? (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <ReplyQuoteView quote={replyTo} />
          </div>
          <IconButton icon={X} label={t('chat.composer.cancelReply')} onClick={onCancelReply} className="size-8" />
        </div>
      ) : null}
      <PickedFiles files={files} onRemove={(index) => setFiles((list) => list.filter((_, i) => i !== index))} />
      {files.length > 0 ? (
        <p className="text-xs text-muted" data-testid="chat-file-limit">
          {uploadLimitText(t, fileMb)}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-xs font-medium text-danger-strong">
          {problem}
        </p>
      ) : null}
      <div className="flex items-end gap-1">
        {!editing ? (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              accept={limits.types.map((type) => `.${type}`).join(',')}
              onChange={(event) => {
                pickFiles(event.target.files)
                event.target.value = ''
              }}
              data-testid="composer-files"
            />
            <IconButton icon={Paperclip} label={`${t('chat.composer.attach')} (${uploadLimitText(t, fileMb)})`} onClick={() => fileInput.current?.click()} />
          </>
        ) : null}
        <label htmlFor={`${hintId}-text`} className="sr-only">
          {t('chat.composer.label')}
        </label>
        <textarea
          id={`${hintId}-text`}
          ref={textarea}
          rows={1}
          value={body}
          onChange={(event) => onType(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('chat.composer.placeholder')}
          aria-describedby={hintId}
          maxLength={limits.max_length + 100}
          className={cn(
            'block min-h-11 flex-1 resize-none rounded-control border border-border bg-surface px-3 py-2.5 text-sm leading-6 text-foreground placeholder:text-muted',
            'focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none',
          )}
        />
        {!editing && empty && canRecordVoice() ? (
          <IconButton icon={Mic} label={t('chat.voice.record')} onClick={() => setRecording(true)} />
        ) : (
          <button
            type="button"
            onClick={() => void submit()}
            disabled={(empty && !editing) || saving}
            aria-label={editing ? t('chat.composer.saveEdit') : t('chat.composer.send')}
            title={editing ? t('chat.composer.saveEdit') : t('chat.composer.send')}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground shadow-card transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            <SendHorizontal size={20} aria-hidden />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={hintId} className="text-xs text-muted">
          {t('chat.composer.hint')}
        </p>
        {canAnnounce && !editing ? <Checkbox label={t('chat.composer.announcement')} checked={announcement} onChange={(event) => setAnnouncement(event.target.checked)} /> : null}
      </div>
    </div>
  )
}
