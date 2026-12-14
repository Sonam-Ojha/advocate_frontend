import { Search, X } from 'lucide-react'
import { useId, type InputHTMLAttributes, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'className' | 'size'> {
  /** Accessible name (shown visually only when `showLabel`). */
  label: string
  value: string
  onChange: (value: string) => void
  showLabel?: boolean
  size?: 'md' | 'lg'
  className?: string
  inputRef?: Ref<HTMLInputElement>
}

/**
 * Search box with a magnifier and a clear button (Phase 15). The clear button returns focus to the
 * field. Debounce in the caller (`useDebouncedValue`, 300 ms).
 */
export function SearchField({ label, value, onChange, showLabel = false, size = 'md', className, inputRef, id: idProp, ...props }: SearchFieldProps) {
  const { t } = useTranslation()
  const generated = useId()
  const id = idProp ?? generated
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn('text-sm font-medium text-foreground', !showLabel && 'sr-only')}>
        {label}
      </label>
      <div className="relative flex items-center">
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3 text-muted" />
        <input
          ref={inputRef}
          id={id}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'block w-full rounded-control border border-border bg-surface pr-10 pl-10 text-sm text-foreground placeholder:text-muted',
            'transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none',
            '[&::-webkit-search-cancel-button]:appearance-none',
            size === 'lg' ? 'h-12 text-base' : 'h-11',
          )}
          {...props}
        />
        {value ? (
          <button
            type="button"
            aria-label={t('ui.search.clear')}
            title={t('ui.search.clear')}
            onClick={(event) => {
              onChange('')
              event.currentTarget.parentElement?.querySelector('input')?.focus()
            }}
            className="absolute right-1.5 inline-flex size-8 items-center justify-center rounded-control text-muted hover:bg-surface-muted hover:text-foreground"
          >
            <X size={16} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  )
}
