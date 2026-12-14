import { ArrowDown, ArrowUp, Camera, Crop as CropIcon, ImagePlus, RotateCcw, RotateCw, ScanLine, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, IconButton, Input, SegmentedControl } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { cn } from '@/lib/cn'
import { CropEditor } from './CropEditor'
import { fileProblem } from './format'
import { emptyMeta, rotateCropClockwise, type MetaValues } from './forms'
import { MetaFields } from './MetaFields'
import { useDocumentsConfig, useScanDocument } from './queries'
import type { DocumentDetail, DocumentFolder, ScanPage } from './types'

const IMAGE_TYPES = ['jpg', 'jpeg', 'png', 'webp']
const PREVIEW_EDGE = 1400

/**
 * The page as the server will see it after rotation, scaled down for the
 * screen. Uses canvas when available; otherwise (old browsers, tests) the
 * original image.
 */
async function rotatedPreview(file: File, rotation: number): Promise<string> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return URL.createObjectURL(file)
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, PREVIEW_EDGE / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const turned = rotation === 90 || rotation === 270
    const canvas = document.createElement('canvas')
    canvas.width = turned ? h : w
    canvas.height = turned ? w : h
    const context = canvas.getContext('2d')
    if (!context) return URL.createObjectURL(file)
    context.translate(canvas.width / 2, canvas.height / 2)
    context.rotate((rotation * Math.PI) / 180)
    context.drawImage(bitmap, -w / 2, -h / 2, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob ? URL.createObjectURL(blob) : URL.createObjectURL(file)
  } catch {
    return URL.createObjectURL(file)
  }
}

/** Object URL of a page's rotated preview, revoked when it changes. */
function usePreview(page: ScanPage): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    let created: string | null = null
    void rotatedPreview(page.file, page.rotation).then((value) => {
      created = value
      if (active) setUrl(value)
      else URL.revokeObjectURL(value)
    })
    return () => {
      active = false
      if (created) URL.revokeObjectURL(created)
    }
  }, [page.file, page.rotation])
  return url
}

function PageCard({
  page,
  index,
  count,
  editing,
  problem,
  onUpdate,
  onMove,
  onRemove,
  onEdit,
}: {
  page: ScanPage
  index: number
  count: number
  editing: boolean
  problem: string | null
  onUpdate: (page: ScanPage) => void
  onMove: (to: number) => void
  onRemove: () => void
  onEdit: () => void
}) {
  const { t } = useTranslation()
  const preview = usePreview(page)
  const label = t('documents.scan.page', { number: index + 1 })

  const rotate = (clockwise: boolean) => {
    const rotation = ((page.rotation + (clockwise ? 90 : 270)) % 360) as ScanPage['rotation']
    let crop = rotateCropClockwise(page.crop)
    if (!clockwise) crop = rotateCropClockwise(rotateCropClockwise(crop))
    onUpdate({ ...page, rotation, crop })
  }

  return (
    <li className={cn('flex flex-col gap-3 rounded-card border bg-surface p-3', editing ? 'border-primary sm:col-span-2 lg:col-span-3' : 'border-border')}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="flex flex-wrap justify-end gap-0.5">
          <IconButton icon={RotateCcw} label={t('documents.scan.rotateLeft', { page: label })} onClick={() => rotate(false)} />
          <IconButton icon={RotateCw} label={t('documents.scan.rotateRight', { page: label })} onClick={() => rotate(true)} />
          <IconButton icon={ArrowUp} label={t('documents.scan.moveUp', { page: label })} onClick={() => onMove(index - 1)} disabled={index === 0} />
          <IconButton icon={ArrowDown} label={t('documents.scan.moveDown', { page: label })} onClick={() => onMove(index + 1)} disabled={index === count - 1} />
          <IconButton icon={Trash2} label={t('documents.scan.remove', { page: label })} onClick={onRemove} />
        </span>
      </div>
      {editing && preview ? (
        <CropEditor src={preview} crop={page.crop} label={label} onChange={(crop) => onUpdate({ ...page, crop })} />
      ) : (
        <button
          type="button"
          onClick={onEdit}
          aria-label={t('documents.scan.cropPage', { page: label })}
          className="relative flex h-44 items-center justify-center overflow-hidden rounded-control bg-surface-muted focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
        >
          {preview ? <img src={preview} alt="" className="max-h-full max-w-full object-contain" /> : null}
          {page.crop ? (
            <span
              aria-hidden
              className="absolute border-2 border-primary"
              style={{
                left: `${page.crop.x * 100}%`,
                top: `${page.crop.y * 100}%`,
                width: `${page.crop.width * 100}%`,
                height: `${page.crop.height * 100}%`,
              }}
            />
          ) : null}
        </button>
      )}
      {problem ? <p className="text-xs font-medium text-danger-strong">{problem}</p> : null}
      <Button variant={editing ? 'primary' : 'secondary'} size="sm" icon={CropIcon} onClick={onEdit}>
        {editing ? t('documents.scan.cropDone') : page.crop ? t('documents.scan.cropEdit') : t('documents.scan.crop')}
      </Button>
    </li>
  )
}

/**
 * Scan or convert: photos from the camera (phones and tablets) or image files,
 * turned upright, cropped and put in order, then saved as one PDF or (for a
 * single page) one image. The server does the image work and reads the text.
 */
export function ScanPanel({
  caseUuid,
  folders,
  initialFolder = '',
  onDone,
}: {
  caseUuid: string
  folders: DocumentFolder[]
  initialFolder?: string
  onDone?: (detail: DocumentDetail) => void
}) {
  const { t } = useTranslation()
  const config = useDocumentsConfig()
  const scan = useScanDocument(caseUuid)
  const cameraId = useId()
  const filesId = useId()
  const [pages, setPages] = useState<ScanPage[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [format, setFormat] = useState<'pdf' | 'image'>('pdf')
  const [title, setTitle] = useState('')
  const [meta, setMeta] = useState<MetaValues>({ ...emptyMeta, folder: initialFolder })
  const [localError, setLocalError] = useState<string | null>(null)

  const limits = { allowed: IMAGE_TYPES, maxMb: config.scan_max_page_mb }
  const problems = pages.map((page) => fileProblem(page.file, limits, t))
  const serverErrors = fieldErrors(scan.error)
  const message = formError(scan.error, t('documents.scan.failed'), t('auth.networkError'))
  const effectiveFormat = pages.length > 1 ? 'pdf' : format

  const add = (list: FileList | null) => {
    if (!list) return
    const added = Array.from(list).map<ScanPage>((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, rotation: 0, crop: null }))
    setPages((current) => [...current, ...added])
  }

  const update = (id: string, page: ScanPage) => setPages((current) => current.map((p) => (p.id === id ? page : p)))
  const moveTo = (from: number, to: number) =>
    setPages((current) => {
      if (to < 0 || to >= current.length) return current
      const next = [...current]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      return next
    })

  const submit = () => {
    setLocalError(null)
    if (pages.length === 0) return setLocalError(t('documents.scan.addPages'))
    if (pages.length > config.scan_max_pages) return setLocalError(t('documents.scan.tooMany', { count: config.scan_max_pages }))
    if (problems.some(Boolean)) return setLocalError(t('documents.upload.fixFiles'))
    if (!title.trim()) return setLocalError(t('documents.scan.titleRequired'))
    if (!meta.category) return setLocalError(t('documents.upload.chooseCategory'))
    scan.mutate(
      {
        pages,
        format: effectiveFormat,
        title: title.trim(),
        category: meta.category,
        folder: meta.folder || null,
        access_level: meta.access_level,
        tags: meta.tags,
        description: meta.description.trim() || null,
      },
      {
        onSuccess: (detail) => {
          setPages([])
          setTitle('')
          setEditing(null)
          onDone?.(detail)
        },
      },
    )
  }

  // Server messages for pages[n] belong to the n-th page.
  const pageProblem = (index: number) => problems[index] ?? serverErrors[`pages.${index}`] ?? null

  return (
    <div className="flex flex-col gap-5" data-testid="scan-panel">
      <div className="flex flex-col gap-3 rounded-card border-2 border-dashed border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">{t('documents.scan.intro', { count: config.scan_max_pages })}</p>
        <div className="flex flex-wrap gap-2">
          {/* On phones and tablets this opens the camera; on desktops it picks an image file. */}
          <label htmlFor={cameraId} className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover focus-within:ring-2 focus-within:ring-primary/30">
            <Camera size={18} aria-hidden />
            {t('documents.scan.takePhoto')}
            <input
              id={cameraId}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(event) => {
                add(event.target.files)
                event.target.value = ''
              }}
              data-testid="scan-camera"
            />
          </label>
          <label htmlFor={filesId} className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-surface-muted focus-within:ring-2 focus-within:ring-primary/30">
            <ImagePlus size={18} aria-hidden />
            {t('documents.scan.addImages')}
            <input
              id={filesId}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp"
              className="sr-only"
              onChange={(event) => {
                add(event.target.files)
                event.target.value = ''
              }}
              data-testid="scan-files"
            />
          </label>
        </div>
      </div>

      {pages.length > 0 ? (
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={t('documents.scan.pages')}>
          {pages.map((page, index) => (
            <PageCard
              key={page.id}
              page={page}
              index={index}
              count={pages.length}
              editing={editing === page.id}
              problem={pageProblem(index)}
              onUpdate={(next) => update(page.id, next)}
              onMove={(to) => moveTo(index, to)}
              onRemove={() => setPages((current) => current.filter((p) => p.id !== page.id))}
              onEdit={() => setEditing((current) => (current === page.id ? null : page.id))}
            />
          ))}
        </ol>
      ) : null}

      <SegmentedControl
        label={t('documents.scan.saveAs')}
        value={effectiveFormat}
        onChange={setFormat}
        options={[
          { value: 'pdf', label: t('documents.scan.formatPdf') },
          { value: 'image', label: t('documents.scan.formatImage') },
        ]}
      />
      {pages.length > 1 ? <p className="-mt-3 text-xs text-muted">{t('documents.scan.multiPagePdf')}</p> : null}

      <Input label={t('documents.fields.title')} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} error={serverErrors.title} required />
      <MetaFields values={meta} onChange={setMeta} folders={folders} errors={serverErrors} />

      {localError ? <Alert tone="warning">{localError}</Alert> : null}
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button icon={ScanLine} onClick={submit} loading={scan.isPending} disabled={pages.length === 0}>
          {t('documents.scan.submit', { count: pages.length })}
        </Button>
      </div>
    </div>
  )
}
