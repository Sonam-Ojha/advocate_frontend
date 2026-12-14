import type { LucideIcon } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group. */
  label: string
  value: T
  options: SegmentedOption<T>[]
  onChange: (value: T) => void
  className?: string
}

/**
 * Single-choice switch (e.g. "Email" / "Mobile OTP"). A radio group: arrow
 * keys move the selection, only the selected option is in the tab order.
 */
export function SegmentedControl<T extends string>({ label, value, options, onChange, className }: SegmentedControlProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn('flex gap-1 rounded-control bg-surface-muted p-1', className)}>
      {options.map((option, index) => {
        const selected = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              // Labels wrap (never cut with an ellipsis): equal shares are narrow on phones, in Hindi and at large text sizes.
              'flex min-h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-sm px-2 py-1.5 text-center text-sm leading-tight font-medium transition-colors sm:px-3',
              'focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
              selected ? 'bg-surface text-foreground shadow-card' : 'text-muted hover:text-foreground',
            )}
          >
            {Icon ? <Icon size={16} aria-hidden className="shrink-0" /> : null}
            <span className="min-w-0 break-words">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
