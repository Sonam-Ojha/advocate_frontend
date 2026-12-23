import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface TabItem<T extends string> {
  value: T
  label: ReactNode
  /** Optional count shown after the label, in a pill. */
  count?: number
  /** Optional icon before the label. */
  icon?: LucideIcon
}

interface TabsProps<T extends string> {
  label: string
  value: T
  items: TabItem<T>[]
  onChange: (value: T) => void
  className?: string
  /** Stretch the bar to its container and share the width equally between the tabs (narrow panels). */
  fill?: boolean
}

/**
 * Pill tab list on a white bar; the selected tab sits on a soft grey pill (WAI-ARIA tabs: arrow keys move between tabs). Render
 * the active panel with `<TabPanel>` using the same id prefix.
 */
export function Tabs<T extends string>({ label, value, items, onChange, className, fill = false }: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const listRef = useRef<HTMLDivElement>(null)
  const prefix = useTabsPrefix(label)
  const selectedIndex = items.findIndex((item) => item.value === value)

  // On narrow screens the list scrolls sideways: keep the selected tab in view (also when a page
  // opens on a later tab from the URL). Only the tab list scrolls, never the page; its scrollbar is
  // hidden (touch, the arrow keys and the wheel still scroll it; a cut-off label shows there is more).
  useEffect(() => {
    const list = listRef.current
    const tab = refs.current[selectedIndex]
    if (!list || !tab) return
    const outer = list.getBoundingClientRect()
    const inner = tab.getBoundingClientRect()
    if (inner.left < outer.left) list.scrollLeft -= outer.left - inner.left
    else if (inner.right > outer.right) list.scrollLeft += inner.right - outer.right
  }, [selectedIndex])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + items.length) % items.length
    onChange(items[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div ref={listRef} role="tablist" aria-label={label} className={cn('flex max-w-full gap-1 overflow-x-auto overflow-y-hidden rounded-card border border-border bg-surface p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', !fill && 'w-fit shadow-card', className)}>
      {items.map((item, index) => {
        const selected = item.value === value
        const Icon = item.icon
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[index] = el
            }}
            id={`${prefix}-tab-${item.value}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${prefix}-panel-${item.value}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'flex h-10 shrink-0 items-center gap-2 rounded-control px-4 text-sm whitespace-nowrap transition-colors sm:px-5',
              fill && 'flex-1 justify-center sm:px-3',
              'focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
              selected ? 'bg-console font-semibold text-foreground' : 'font-medium text-muted hover:text-foreground',
            )}
          >
            {Icon ? <Icon aria-hidden="true" className="size-4.5 shrink-0" /> : null}
            {item.label}
            {/* A space keeps the accessible name readable ("Notes 3", not "Notes3"); flex layout ignores it. */}
            {item.count !== undefined ? ' ' : null}
            {item.count !== undefined ? (
              <span className={cn('min-w-6 rounded-pill px-2 py-0.5 text-center text-xs font-semibold tabular-nums', selected ? 'bg-primary-soft text-primary' : 'bg-surface-muted text-muted-strong')}>
                {item.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

/** Stable id prefix per tab list (derived from its label). */
function useTabsPrefix(label: string): string {
  return `tabs-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'x'}`
}

export function TabPanel({ label, value, children, className }: { label: string; value: string; children: ReactNode; className?: string }) {
  const prefix = useTabsPrefix(label)
  return (
    <div role="tabpanel" id={`${prefix}-panel-${value}`} aria-labelledby={`${prefix}-tab-${value}`} className={className}>
      {children}
    </div>
  )
}
