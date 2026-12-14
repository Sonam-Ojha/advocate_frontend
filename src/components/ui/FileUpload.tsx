import { FileUp, Trash2 } from 'lucide-react'
import { useId, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { fileProblem, formatBytes } from '@/features/documents/format'
import { cn } from '@/lib/cn'
import { IconButton } from './IconButton'

interface FileUploadProps {
  /** Accessible name of the file input (e.g. "Attach files"). */
  label: string
  files: File[]
  onChange: (files: File[]) => void
  /** Allowed extensions without the dot (`['pdf', 'jpg']`) and the size limit, from the server config. */
  allowed: string[]
  maxMb: number
  multiple?: boolean
  /** Extra line under the drop zone (limits, what happens next). */
  hint?: string
  disabled?: boolean
  className?: string
}

/**
 * Drop zone plus a "choose files" control (Phase 15). Every file is checked against the server's
 * limits with the same messages as document upload (`documents.upload.*`) before anything is sent; the
 * server checks type, size and content again. The zone is a label, so keyboard users reach the file
 * input with Tab and open it with Enter / Space.
 */
export function FileUpload({ label, files, onChange, allowed, maxMb, multiple = true, hint, disabled = false, className }: FileUploadProps) {
  const { t, i18n } = useTranslation()
  const inputId = useId()
  const [dragging, setDragging] = useState(false)
  const limits = { allowed, maxMb }

  const add = (list: FileList | null) => {
    if (!list || disabled) return
    const picked = Array.from(list)
    if (!multiple) return onChange(picked.slice(0, 1))
    const seen = new Set(files.map((file) => `${file.name}:${file.size}`))
    onChange([...files, ...picked.filter((file) => !seen.has(`${file.name}:${file.size}`))])
  }

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setDragging(false)
    add(event.dataTransfer.files)
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-2 rounded-card border-2 border-dashed px-4 py-8 text-center transition-colors',
          'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30',
          disabled ? 'cursor-not-allowed border-border bg-surface-muted opacity-60' : 'cursor-pointer',
          !disabled && (dragging ? 'border-primary bg-primary-soft' : 'border-border bg-background hover:border-primary'),
        )}
        data-testid="file-upload-zone"
      >
        <FileUp size={28} className="text-primary" aria-hidden />
        <span className="text-sm font-medium text-foreground">{t('documents.upload.dropzone')}</span>
        <span className="text-xs text-muted-strong">{hint ?? t('ui.fileUpload.limits', { mb: maxMb, types: allowed.map((e) => e.toUpperCase()).join(', ') })}</span>
        <span className="sr-only">{label}</span>
        <input
          id={inputId}
          type="file"
          multiple={multiple}
          disabled={disabled}
          aria-label={label}
          accept={allowed.map((e) => `.${e}`).join(',')}
          className="sr-only"
          onChange={(event) => {
            add(event.target.files)
            event.target.value = ''
          }}
          data-testid="file-upload-input"
        />
      </label>
      {files.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface" aria-label={t('documents.upload.selected')}>
          {files.map((file, index) => {
            const problem = fileProblem(file, limits, t)
            return (
              <li key={`${file.name}:${file.size}:${index}`} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                  <p className={cn('text-xs', problem ? 'font-medium text-danger-strong' : 'text-muted')}>{problem ?? formatBytes(file.size, i18n.resolvedLanguage)}</p>
                </div>
                <IconButton icon={Trash2} label={t('documents.upload.remove', { name: file.name })} onClick={() => onChange(files.filter((_, i) => i !== index))} />
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
