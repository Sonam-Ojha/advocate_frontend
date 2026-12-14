import { Download, Mic, Pause, Play, Square, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, Skeleton } from '@/components/ui'
import { formatBytes } from '@/features/documents/format'
import { ApiError, saveBlob } from '@/lib/api/client'
import { cn } from '@/lib/cn'
import { useBlobSrc } from './blob'
import { FileTypeIcon } from './FileTypeIcon'
import { recorderMimeType } from './voice'
import { formatDuration } from './format'
import { downloadAttachment, useAttachmentBlob } from './queries'
import type { Attachment } from './types'

/** An image attachment, fetched with the session and shown from memory. */
export function AttachmentImage({ attachment, className }: { attachment: Attachment; className?: string }) {
  const { t } = useTranslation()
  const query = useAttachmentBlob(attachment.uuid)
  const image = useBlobSrc<HTMLImageElement>(query.data?.blob)
  if (query.isPending) return <Skeleton className={cn('h-40 w-56 max-w-full rounded-control', className)} />
  if (!query.data) return <DocumentChip attachment={attachment} />
  return (
    <button type="button" onClick={() => void save(attachment)} className={cn('block overflow-hidden rounded-control', className)} title={t('chat.attachments.download', { name: attachment.name })}>
      <img ref={image} alt={attachment.name} className="max-h-64 w-auto max-w-full object-cover" />
    </button>
  )
}

async function save(attachment: Attachment) {
  const file = await downloadAttachment(attachment.uuid)
  saveBlob(file, attachment.name)
}

/** A document (PDF, Word, …): a chip that downloads through the protected endpoint. */
export function DocumentChip({ attachment, tone = 'default' }: { attachment: Attachment; tone?: 'default' | 'mine' }) {
  const { t, i18n } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setError(null)
          save(attachment)
            .catch((cause: unknown) => setError(cause instanceof ApiError ? cause.message : t('chat.attachments.downloadFailed')))
            .finally(() => setBusy(false))
        }}
        className={cn(
          'flex w-64 max-w-full items-center gap-3 rounded-control border p-2 text-left transition-colors',
          tone === 'mine' ? 'border-primary/20 bg-surface/70 hover:bg-surface' : 'border-border bg-surface-muted hover:bg-surface',
        )}
        aria-label={t('chat.attachments.download', { name: attachment.name })}
        data-testid="attachment-chip"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-primary">
          <FileTypeIcon extension={attachment.extension} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{attachment.name}</span>
          <span className="block text-xs text-muted">
            {attachment.extension.toUpperCase()} · {formatBytes(attachment.size_bytes, i18n.resolvedLanguage)}
          </span>
        </span>
        <Download size={16} aria-hidden className="shrink-0 text-muted" />
      </button>
      {error ? (
        <p role="alert" className="text-xs text-danger-strong">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Voice message: fetched with the session, played from memory. */
export function VoicePlayer({ attachment }: { attachment: Attachment }) {
  const { t } = useTranslation()
  const query = useAttachmentBlob(attachment.uuid)
  const audio = useBlobSrc<HTMLAudioElement>(query.data?.blob)
  if (query.isPending) return <Skeleton className="h-10 w-56 rounded-pill" />
  if (!query.data) return <DocumentChip attachment={attachment} />
  return (
    <div className="flex flex-col gap-1" data-testid="voice-player">
      <audio ref={audio} controls preload="metadata" className="h-10 w-64 max-w-full" aria-label={t('chat.attachments.voiceLength', { length: formatDuration(attachment.duration_seconds) })} />
      <span className="text-xs text-muted">{formatDuration(attachment.duration_seconds)}</span>
    </div>
  )
}

export function AttachmentView({ attachment, mine }: { attachment: Attachment; mine: boolean }) {
  if (attachment.kind === 'image') return <AttachmentImage attachment={attachment} />
  if (attachment.kind === 'audio') return <VoicePlayer attachment={attachment} />
  return <DocumentChip attachment={attachment} tone={mine ? 'mine' : 'default'} />
}

/** Files picked in the composer, before sending (with remove buttons). */
export function PickedFiles({ files, onRemove }: { files: File[]; onRemove: (index: number) => void }) {
  const { t, i18n } = useTranslation()
  if (files.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t('chat.composer.attachedFiles')}>
      {files.map((file, index) => {
        return (
          <li key={`${file.name}-${index}`} className="flex max-w-full items-center gap-2 rounded-control border border-border bg-surface-muted py-1 pr-1 pl-2">
            <FileTypeIcon extension={file.name.split('.').pop() ?? ''} size={16} className="shrink-0 text-primary" />
            <span className="min-w-0 truncate text-xs font-medium text-foreground">{file.name}</span>
            <span className="shrink-0 text-xs text-muted">{formatBytes(file.size, i18n.resolvedLanguage)}</span>
            <IconButton icon={X} label={t('chat.composer.removeFile', { name: file.name })} onClick={() => onRemove(index)} className="size-7" />
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Voice recorder (D10): MediaRecorder, WebM/Opus, stopped automatically at the
 * limit. The recording is offered for listening before it is sent.
 */
export function VoiceRecorder({ maxSeconds, onSend, onCancel }: { maxSeconds: number; onSend: (file: File, seconds: number) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const [state, setState] = useState<'starting' | 'recording' | 'recorded' | 'error'>('starting')
  const [seconds, setSeconds] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [playing, setPlaying] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const started = useRef(0)
  const preview = useBlobSrc<HTMLAudioElement>(file)

  useEffect(() => {
    let cancelled = false
    const chunks: Blob[] = []
    const type = recorderMimeType() ?? 'audio/webm'
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((media) => {
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream.current = media
        const next = new MediaRecorder(media, { mimeType: type })
        recorder.current = next
        next.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data)
        }
        next.onstop = () => {
          media.getTracks().forEach((track) => track.stop())
          if (cancelled) return
          const extension = type.includes('ogg') ? 'ogg' : 'webm'
          setFile(new File(chunks, `voice-${Date.now()}.${extension}`, { type: type.split(';')[0] }))
          setState('recorded')
        }
        started.current = Date.now()
        next.start()
        setState('recording')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
      if (recorder.current?.state === 'recording') recorder.current.stop()
      stream.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => {
    if (state !== 'recording') return
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - started.current) / 1000)
      setSeconds(elapsed)
      if (elapsed >= maxSeconds && recorder.current?.state === 'recording') recorder.current.stop()
    }, 250)
    return () => window.clearInterval(timer)
  }, [maxSeconds, state])

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface p-2" role="group" aria-label={t('chat.voice.recorder')}>
      {state === 'error' ? (
        <p role="alert" className="min-w-0 flex-1 text-sm text-danger-strong">
          {t('chat.voice.noMicrophone')}
        </p>
      ) : state === 'recorded' && file ? (
        <>
          <audio ref={preview} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} className="hidden" />
          <IconButton
            icon={playing ? Pause : Play}
            label={playing ? t('chat.voice.pause') : t('chat.voice.listen')}
            onClick={() => (playing ? preview.current?.pause() : void preview.current?.play())}
          />
          <span className="min-w-0 flex-1 text-sm text-foreground">{t('chat.voice.recorded', { length: formatDuration(seconds) })}</span>
        </>
      ) : (
        <>
          <span className="flex size-9 items-center justify-center rounded-pill bg-danger-soft text-danger-strong">
            <Mic size={18} aria-hidden />
          </span>
          <span className="min-w-0 flex-1 text-sm text-foreground" role="timer" aria-live="off">
            {t('chat.voice.recording', { length: formatDuration(seconds), max: formatDuration(maxSeconds) })}
          </span>
          <IconButton icon={Square} label={t('chat.voice.stop')} onClick={stop} disabled={state !== 'recording'} />
        </>
      )}
      <IconButton icon={Trash2} label={t('chat.voice.discard')} onClick={onCancel} />
      {state === 'recorded' && file ? (
        <Button size="sm" onClick={() => onSend(file, Math.max(1, seconds))}>
          {t('chat.composer.send')}
        </Button>
      ) : null}
    </div>
  )
}
