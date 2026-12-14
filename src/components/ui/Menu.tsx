import type { LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface MenuItem {
  key: string
  label: string
  icon?: LucideIcon
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

interface MenuProps {
  /** Accessible name of the trigger button. */
  label: string
  /** Trigger content (usually an icon). */
  trigger: ReactNode
  items: (MenuItem | null | false)[]
  align?: 'left' | 'right'
  triggerClassName?: string
}

/**
 * Button that opens a list of actions (WAI-ARIA menu button): arrow keys move
 * between items, Escape and a click outside close it.
 */
export function Menu({ label, trigger, items, align = 'right', triggerClassName }: MenuProps) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const root = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const visible = items.filter((item): item is MenuItem => Boolean(item))

  useEffect(() => {
    if (!open) return
    refs.current[0]?.focus()
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      root.current?.querySelector<HTMLButtonElement>('[aria-haspopup]')?.focus()
      return
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    refs.current[(index + step + visible.length) % visible.length]?.focus()
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'inline-flex size-11 items-center justify-center rounded-control text-muted transition-colors hover:bg-primary-soft hover:text-primary',
          triggerClassName,
        )}
      >
        {trigger}
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className={cn(
            'absolute top-full z-40 mt-1 w-60 rounded-card border border-border bg-surface p-1.5 shadow-raised',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {visible.map((item, index) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                ref={(el) => {
                  refs.current[index] = el
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onKeyDown={(event) => onKeyDown(event, index)}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
                className={cn(
                  'flex min-h-10 w-full items-center gap-3 rounded-control px-3 text-left text-sm font-medium disabled:opacity-50',
                  item.danger ? 'text-danger-strong hover:bg-danger-soft' : 'text-foreground hover:bg-surface-muted',
                )}
              >
                {Icon ? <Icon size={16} aria-hidden className="shrink-0" /> : null}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
