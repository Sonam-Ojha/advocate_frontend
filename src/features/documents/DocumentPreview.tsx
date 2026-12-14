import { Download, ExternalLink, FileWarning } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, EmptyState, Skeleton } from '@/components/ui'
import { apiBlob, ApiError, saveBlob } from '@/lib/api/client'
import { useDocumentFile } from './queries'

/**
 * Shows a blob in an <iframe> (PDF) or <img>: the object URL is created and
 * revoked in an effect and set on the element directly, so the file stays in
 * memory only while it is on screen.
 */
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
    // Shown by the browser's own PDF viewer, from memory (blob URL).
    <iframe ref={frame} title={title} className="h-[70vh] min-h-96 w-full rounded-control border border-border bg-surface-muted" />
  ) : (
    <div className="flex justify-center rounded-control border border-border bg-surface-muted p-2">
      <img ref={image} alt={title} className="max-h-[70vh] max-w-full object-contain" />
    </div>
  )
}

/** Opens the file in a new tab (handy on phones, where inline PDF viewing is limited). */
function openInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener,noreferrer')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Download button: fetches the file with the session and saves it under the server's name. */
export function DownloadButton({
  path,
  fallbackName,
  label,
  variant = 'secondary',
  size,
}: {
  path: string
  fallbackName: string
  label?: string
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md'
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        variant={variant}
        size={size}
        icon={Download}
        loading={pending}
        onClick={async () => {
          setPending(true)
          setError(null)
          try {
            saveBlob(await apiBlob(path), fallbackName)
          } catch (cause) {
            setError(cause instanceof ApiError && cause.message ? cause.message : t('documents.downloadFailed'))
          } finally {
            setPending(false)
          }
        }}
      >
        {label ?? t('documents.download')}
      </Button>
      {error ? (
        <span role="alert" className="text-xs font-medium text-danger-strong">
          {error}
        </span>
      ) : null}
    </span>
  )
}

/**
 * Inline preview of a PDF or image. The file is fetched through the API with
 * the session (never a public link) and shown from a temporary object URL.
 * Other types show a notice with a download button.
 */
export function DocumentPreview({
  previewPath,
  downloadPath,
  previewable,
  mimeType,
  title,
  fallbackName,
}: {
  previewPath: string
  downloadPath: string
  previewable: boolean
  mimeType: string
  title: string
  fallbackName: string
}) {
  const { t } = useTranslation()
  const file = useDocumentFile(previewable ? previewPath : null)
  const blob = file.data?.blob

  if (!previewable) {
    return (
      <EmptyState
        icon={FileWarning}
        tone="neutral"
        title={t('documents.preview.notAvailableTitle')}
        description={t('documents.preview.notAvailable')}
        action={<DownloadButton path={downloadPath} fallbackName={fallbackName} variant="primary" />}
      />
    )
  }
  if (file.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-label={t('documents.preview.loading')}>
        <Skeleton className="h-72 w-full rounded-control sm:h-96" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    )
  }
  if (file.isError || !blob) {
    return (
      <Alert tone="danger" role="alert" title={t('documents.preview.failed')}>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => void file.refetch()}>
          {t('dashboard.retry')}
        </Button>
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-3" data-testid="document-preview">
      <BlobView blob={blob} kind={mimeType === 'application/pdf' ? 'pdf' : 'image'} title={title} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" icon={ExternalLink} onClick={() => openInNewTab(blob)}>
          {t('documents.preview.openTab')}
        </Button>
        <DownloadButton path={downloadPath} fallbackName={fallbackName} size="sm" />
      </div>
    </div>
  )
}
