import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { adjustCrop, FULL_PAGE, type Crop, type CropHandle } from './forms'

/**
 * Crop box over a page preview: drag the corners or the box, or focus a
 * handle and use the arrow keys (Shift = larger steps). Coordinates are
 * fractions of the (rotated) page, as the API expects.
 */
export function CropEditor({ src, crop, onChange, label }: { src: string; crop: Crop | null; onChange: (crop: Crop | null) => void; label: string }) {
  const { t } = useTranslation()
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ handle: CropHandle; x: number; y: number; start: Crop } | null>(null)
  const box = crop ?? FULL_PAGE

  const begin = (handle: CropHandle, event: PointerEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { handle, x: event.clientX, y: event.clientY, start: box }
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const state = drag.current
    const rect = frame.current?.getBoundingClientRect()
    if (!state || !rect || rect.width === 0 || rect.height === 0) return
    onChange(adjustCrop(state.start, state.handle, (event.clientX - state.x) / rect.width, (event.clientY - state.y) / rect.height))
  }

  const end = () => {
    drag.current = null
  }

  const nudge = (handle: CropHandle, event: KeyboardEvent<HTMLElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const d = delta[event.key]
    if (!d) return
    event.preventDefault()
    onChange(adjustCrop(box, handle, d[0], d[1]))
  }

  const handles: { key: Exclude<CropHandle, 'move'>; className: string }[] = [
    { key: 'nw', className: '-top-2.5 -left-2.5 cursor-nwse-resize' },
    { key: 'ne', className: '-top-2.5 -right-2.5 cursor-nesw-resize' },
    { key: 'sw', className: '-bottom-2.5 -left-2.5 cursor-nesw-resize' },
    { key: 'se', className: '-right-2.5 -bottom-2.5 cursor-nwse-resize' },
  ]

  return (
    <div className="flex flex-col items-center gap-3" data-testid="crop-editor">
      <div
        ref={frame}
        className="relative inline-block max-w-full touch-none overflow-hidden rounded-control border border-border bg-surface-muted select-none"
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <img src={src} alt={label} className="block max-h-[60vh] max-w-full" draggable={false} />
        <div
          role="group"
          aria-label={t('documents.scan.cropArea')}
          tabIndex={0}
          onPointerDown={(event) => begin('move', event)}
          onKeyDown={(event) => nudge('move', event)}
          className="absolute cursor-move border-2 border-primary shadow-[0_0_0_9999px_var(--color-overlay)] focus-visible:outline-2 focus-visible:outline-primary-foreground"
          style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
        >
          {handles.map((h) => (
            <button
              key={h.key}
              type="button"
              aria-label={t(`documents.scan.handle_${h.key}`)}
              onPointerDown={(event) => begin(h.key, event)}
              onKeyDown={(event) => nudge(h.key, event)}
              className={cn(
                'absolute size-5 rounded-pill border-2 border-primary-foreground bg-primary shadow-raised focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
                h.className,
              )}
            />
          ))}
        </div>
      </div>
      <p className="text-center text-xs text-muted">{t('documents.scan.cropHint')}</p>
      <button type="button" className={cn('text-sm font-medium text-primary hover:underline', !crop && 'invisible')} onClick={() => onChange(null)}>
        {t('documents.scan.cropReset')}
      </button>
    </div>
  )
}
