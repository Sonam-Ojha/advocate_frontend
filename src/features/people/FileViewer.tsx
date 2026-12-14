import { Download, ExternalLink, FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Dialog, EmptyState, Skeleton } from '@/components/ui'
import type { VerificationDocument } from '@/features/admin/people/types'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { formatBytes } from '@/features/documents/format'
import { apiBlob, saveBlob, type ApiFile } from '@/lib/api/client'
import { useDocumentKindLabel } from './format'

/**
 * A protected verification file, fetched through `apiBlob` with the session and shown from an object URL that is
 * created in an effect and revoked when the dialog closes. Never a public or pre-signed link.
 */
export function ProtectedFileDialog({ path, document, onClose }: { path: string; document: VerificationDocument; onClose: () => void }) {
  const { t } = useTranslation()
  const [file, setFile] = useState<ApiFile | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    apiBlob(path)
      .then((result) => {
        if (active) setFile(result)
      })
      .catch((failure: unknown) => {
        if (active) setError(formError(failure, t('auth.genericError'), t('auth.networkError')))
      })
    return () => {
      active = false
    }
  }, [path, t])

  const type = file?.blob.type || document.mime_type || ''
  const kind = type.startsWith('image/') ? 'image' : type === 'application/pdf' ? 'pdf' : 'other'

  return (
    <Dialog open size="lg" title={document.original_name} closeLabel={t('ui.close')} onClose={onClose}>
      <div className="flex flex-col gap-4" data-testid="protected-file">
        {error ? (
          <Alert tone="danger" role="alert">
            {error}
          </Alert>
        ) : !file ? (
          <Skeleton className="h-96 w-full" />
        ) : kind === 'other' ? (
          <EmptyState icon={FileText} title={t('peopleAccount.files.noPreview')} as="h3" className="py-6" />
        ) : (
          <BlobView blob={file.blob} kind={kind} title={document.original_name} />
        )}
        {file ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" icon={ExternalLink} onClick={() => openInNewTab(file.blob)}>
              {t('peopleAccount.files.openNewTab')}
            </Button>
            <Button variant="secondary" icon={Download} onClick={() => saveBlob(file, document.original_name)}>
              {t('peopleAccount.files.download')}
            </Button>
          </div>
        ) : null}
      </div>
    </Dialog>
  )
}

function BlobView({ blob, kind, title }: { blob: Blob; kind: 'pdf' | 'image'; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (frame.current) frame.current.src = url
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return kind === 'pdf' ? (
    <iframe ref={frame} title={title} className="h-[70vh] min-h-96 w-full rounded-control border border-border bg-surface-muted" />
  ) : (
    <div className="flex justify-center rounded-control border border-border bg-surface-muted p-2">
      <img ref={image} alt={title} className="max-h-[70vh] max-w-full object-contain" />
    </div>
  )
}

function openInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener,noreferrer')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** The documents of a verification request; "Open" shows the protected file. `pathOf` builds the API path. */
export function VerificationDocumentList({ documents, pathOf }: { documents: VerificationDocument[]; pathOf: (document: VerificationDocument) => string }) {
  const { t, i18n } = useTranslation()
  const kindLabel = useDocumentKindLabel()
  const [open, setOpen] = useState<VerificationDocument | null>(null)
  if (documents.length === 0) return <p className="text-sm text-muted">{t('peopleAccount.files.none')}</p>
  return (
    <>
      <ul className="flex flex-col divide-y divide-border rounded-card border border-border" data-testid="verification-documents">
        {documents.map((document) => (
          <li key={document.uuid} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <div className="min-w-0 basis-full sm:flex-1">
              <p className="text-sm font-medium break-words text-foreground">{document.original_name}</p>
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <Badge tone="neutral">{kindLabel(document.kind)}</Badge>
                {document.size_bytes !== null ? <span>{formatBytes(document.size_bytes, i18n.resolvedLanguage)}</span> : null}
                {document.uploaded_at ? <span>{formatDateTime(document.uploaded_at, i18n.resolvedLanguage)}</span> : null}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={FileText}
              onClick={() => setOpen(document)}
              aria-label={t('peopleAccount.files.openLabel', { name: document.original_name })}
            >
              {t('peopleAccount.files.open')}
            </Button>
          </li>
        ))}
      </ul>
      {open ? <ProtectedFileDialog path={pathOf(open)} document={open} onClose={() => setOpen(null)} /> : null}
    </>
  )
}
