import { CheckCircle2, FileUp, Trash2, Upload } from 'lucide-react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, IconButton, Input } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { cn } from '@/lib/cn'
import { extensionOf, fileProblem, formatBytes } from './format'
import { emptyMeta, type MetaValues } from './forms'
import { MetaFields } from './MetaFields'
import { useDocumentsConfig, useUploadDocuments } from './queries'
import type { DocumentFolder, DocumentItem } from './types'
import { FileTile } from './components'

/**
 * Upload one or more files to a case: each file becomes its own document with
 * the same category, folder, visibility and tags. Files are checked against the
 * server's limits first; the server checks type, size and content again.
 */
export function UploadPanel({
  caseUuid,
  folders,
  initialFolder = '',
  onDone,
}: {
  caseUuid: string
  folders: DocumentFolder[]
  initialFolder?: string
  onDone?: (items: DocumentItem[]) => void
}) {
  const { t, i18n } = useTranslation()
  const config = useDocumentsConfig()
  const upload = useUploadDocuments(caseUuid)
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [title, setTitle] = useState('')
  const [meta, setMeta] = useState<MetaValues>({ ...emptyMeta, folder: initialFolder })
  const [dragging, setDragging] = useState(false)
  const [done, setDone] = useState<number | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const limits = { allowed: config.allowed_extensions, maxMb: config.max_upload_mb }
  const problems = files.map((file) => fileProblem(file, limits, t))
  const tooMany = files.length > config.max_files_per_upload
  const serverErrors = fieldErrors(upload.error)
  const message = formError(upload.error, t('documents.upload.failed'), t('auth.networkError'))

  const addFiles = (list: FileList | null) => {
    if (!list) return
    setDone(null)
    setFiles((current) => {
      const names = new Set(current.map((f) => `${f.name}:${f.size}`))
      return [...current, ...Array.from(list).filter((f) => !names.has(`${f.name}:${f.size}`))]
    })
  }

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  const submit = () => {
    setLocalError(null)
    if (files.length === 0) return setLocalError(t('documents.upload.chooseFiles'))
    if (!meta.category) return setLocalError(t('documents.upload.chooseCategory'))
    if (tooMany || problems.some(Boolean)) return setLocalError(t('documents.upload.fixFiles'))
    upload.mutate(
      {
        files,
        title: files.length === 1 ? title.trim() || undefined : undefined,
        category: meta.category,
        folder: meta.folder || null,
        access_level: meta.access_level,
        tags: meta.tags,
        description: meta.description.trim() || null,
      },
      {
        onSuccess: (data) => {
          setDone(data.items.length)
          setFiles([])
          setTitle('')
          if (inputRef.current) inputRef.current.value = ''
          onDone?.(data.items)
        },
      },
    )
  }

  // Server messages for files[n] belong to the n-th file in the list.
  const fileError = (index: number) => problems[index] ?? serverErrors[`files.${index}`] ?? null

  return (
    <div className="flex flex-col gap-5" data-testid="upload-panel">
      {done !== null ? (
        <Alert tone="success" title={t('documents.upload.done', { count: done })}>
          {t('documents.upload.doneHint')}
        </Alert>
      ) : null}

      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed px-4 py-8 text-center transition-colors',
          dragging ? 'border-primary bg-primary-soft' : 'border-border bg-background hover:border-primary',
        )}
      >
        <FileUp size={28} className="text-primary" aria-hidden />
        <span className="text-sm font-medium text-foreground">{t('documents.upload.dropzone')}</span>
        <span className="text-xs text-muted">
          {t('documents.upload.limits', {
            count: config.max_files_per_upload,
            mb: config.max_upload_mb,
            types: config.allowed_extensions.map((e) => e.toUpperCase()).join(', '),
          })}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple
          accept={config.allowed_extensions.map((e) => `.${e}`).join(',')}
          className="sr-only"
          onChange={(event) => addFiles(event.target.files)}
          data-testid="upload-input"
        />
      </label>

      {files.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded-card border border-border" aria-label={t('documents.upload.selected')}>
          {files.map((file, index) => {
            const problem = fileError(index)
            return (
              <li key={`${file.name}:${file.size}`} className="flex items-center gap-3 px-3 py-2.5">
                <FileTile extension={extensionOf(file.name)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{file.name}</span>
                  <span className={cn('block text-xs', problem ? 'font-medium text-danger-strong' : 'text-muted')}>
                    {problem ?? formatBytes(file.size, i18n.resolvedLanguage)}
                  </span>
                </span>
                {upload.isSuccess ? <CheckCircle2 size={18} className="text-success-strong" aria-hidden /> : null}
                <IconButton
                  icon={Trash2}
                  label={t('documents.upload.remove', { name: file.name })}
                  onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                />
              </li>
            )
          })}
        </ul>
      ) : null}
      {tooMany ? <Alert tone="warning">{t('documents.upload.tooMany', { count: config.max_files_per_upload })}</Alert> : null}

      {files.length === 1 ? (
        <Input
          label={t('documents.fields.title')}
          hint={t('documents.upload.titleHint')}
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          error={serverErrors.title}
        />
      ) : files.length > 1 ? (
        <p className="text-sm text-muted">{t('documents.upload.titlesFromNames')}</p>
      ) : null}

      <MetaFields values={meta} onChange={setMeta} folders={folders} errors={serverErrors} />

      {localError ? <Alert tone="warning">{localError}</Alert> : null}
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button icon={Upload} onClick={submit} loading={upload.isPending} disabled={files.length === 0}>
          {t('documents.upload.submit', { count: files.length })}
        </Button>
      </div>
    </div>
  )
}
