import { Check, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { IconTile } from './IconTile'
import type { Tone } from './tones'

export interface CardChoice<T extends string> {
  value: T
  label: string
  icon: LucideIcon
  tone?: Tone
  /** Optional figure shown large under the label. */
  count?: number
}

/**
 * A row of cards that work as one choice (a filter or a section switch): four to a row on large screens, two on
 * phones; the chosen card has a primary border and a tick in its corner (`aria-pressed`).
 */
export function CardChoices<T extends string>({ label, value, items, onChange }: { label: string; value: T; items: CardChoice<T>[]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map((item) => (
        <button
          key={item.value || 'all'}
          type="button"
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
          className={cn(
            'relative flex items-center gap-3 rounded-card border bg-surface p-4 text-left shadow-card transition hover:shadow-raised focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
            value === item.value ? 'border-primary ring-1 ring-primary' : 'border-border',
          )}
        >
          {value === item.value ? (
            <span
              aria-hidden
              data-testid="card-choice-tick"
              className="absolute top-3 right-3 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
            >
              <Check size={13} strokeWidth={3} />
            </span>
          ) : null}
          <IconTile icon={item.icon} tone={item.tone ?? 'primary'} />
          {item.count === undefined ? (
            <span className="min-w-0 text-sm font-semibold text-foreground">{item.label}</span>
          ) : (
            <span className="min-w-0">
              <span className="block text-sm text-muted-strong">{item.label}</span>{' '}
              <span className="block text-2xl font-bold text-foreground tabular-nums">{item.count ?? '—'}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
