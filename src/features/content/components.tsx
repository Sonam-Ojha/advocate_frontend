import { Download, FileText, Image as ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/components/ui'
import { paragraphs } from '@/features/admin/content/format'
import type { TicketAttachment } from '@/features/admin/content/types'
import { formatBytes } from '@/features/documents/format'
import { formError } from '@/features/auth/formErrors'
import { apiBlob, saveBlob } from '@/lib/api/client'
import { cn } from '@/lib/cn'

/** User-written text (announcements, tickets, pages) as plain paragraphs: text nodes only, never HTML. */
export function PlainText({ text, className }: { text: string | null | undefined; className?: string }) {
  const parts = paragraphs(text)
  return (
    <div className={cn('flex flex-col gap-3 text-sm leading-6 break-words text-foreground', className)}>
      {parts.map((part, index) => (
        <p key={index} className="whitespace-pre-line">
          {part}
        </p>
      ))}
    </div>
  )
}

/**
 * The files of a ticket message. Files are private: each one is fetched through the API after the server's check
 * (`apiBlob`) and saved from a short-lived object URL, never linked directly.
 */
export function AttachmentList({ files, pathFor }: { files: TicketAttachment[]; pathFor: (uuid: string) => string }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  if (files.length === 0) return null

  const open = async (file: TicketAttachment) => {
    setBusy(file.uuid)
    try {
      saveBlob(await apiBlob(pathFor(file.uuid)), file.name)
    } catch (error) {
      toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <ul className="mt-2 flex flex-wrap gap-2" aria-label={t('supportCenter.attachments')}>
      {files.map((file) => {
        const Icon = file.kind === 'image' ? ImageIcon : FileText
        return (
          <li key={file.uuid}>
            <button
              type="button"
              onClick={() => void open(file)}
              disabled={busy === file.uuid}
              aria-label={t('supportCenter.downloadFile', { name: file.name })}
              className="inline-flex max-w-full items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 text-left text-xs font-medium text-foreground hover:border-primary disabled:opacity-60"
            >
              <Icon size={14} aria-hidden className="shrink-0 text-primary" />
              <span className="min-w-0 truncate">{file.name}</span>
              <span className="shrink-0 text-muted">{formatBytes(file.size_bytes, i18n.resolvedLanguage)}</span>
              <Download size={14} aria-hidden className="shrink-0 text-muted" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
