import { ChevronDown, Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

const control =
  'block w-full rounded-control border bg-surface px-3 text-sm text-foreground placeholder:text-muted ' +
  'transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted'

interface FieldProps {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  /** Hide the label visually but keep it for assistive technology. */
  hideLabel?: boolean
  className?: string
}

/** Renders label, hint and error around a control and wires up the ARIA attributes. */
function FieldFrame({
  id,
  label,
  hint,
  error,
  hideLabel,
  className,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn('text-sm font-medium text-foreground', hideLabel && 'sr-only')}>
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger-strong">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, hint: ReactNode, error: ReactNode): string | undefined {
  if (error) return `${id}-error`
  if (hint) return `${id}-hint`
  return undefined
}

export type InputProps = FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & { inputClassName?: string }

export function Input({ label, hint, error, hideLabel, className, inputClassName, id: idProp, type, ...props }: InputProps) {
  const { t } = useTranslation()
  const generated = useId()
  const id = idProp ?? generated
  // A password field gets an eye button to show what was typed.
  const [revealed, setRevealed] = useState(false)
  const isPassword = type === 'password'
  const input = (
    <input
      id={id}
      type={isPassword && revealed ? 'text' : type}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      className={cn(control, 'h-11', isPassword && 'pr-11', error ? 'border-danger' : 'border-border', inputClassName)}
      {...props}
    />
  )
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} hideLabel={hideLabel} className={className}>
      {isPassword ? (
        <div className="relative">
          {input}
          <button
            type="button"
            onClick={() => setRevealed((value) => !value)}
            aria-label={revealed ? t('ui.hidePassword') : t('ui.showPassword')}
            aria-pressed={revealed}
            disabled={props.disabled}
            className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none disabled:pointer-events-none"
          >
            {revealed ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
      ) : (
        input
      )}
    </FieldFrame>
  )
}

export type SelectProps = FieldProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'> & { selectClassName?: string }

export function Select({ label, hint, error, hideLabel, className, selectClassName, id: idProp, children, ...props }: SelectProps) {
  const generated = useId()
  const id = idProp ?? generated
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} hideLabel={hideLabel} className={className}>
      {/* Phase 15: one chevron in every browser and theme (the native arrow is hidden). */}
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={cn(control, 'h-11 appearance-none pr-9', error ? 'border-danger' : 'border-border', selectClassName)}
          {...props}
        >
          {children}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
      </div>
    </FieldFrame>
  )
}

export type TextareaProps = FieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> & { textareaClassName?: string }

/** Multi-line text field (notes, descriptions). */
export function Textarea({ label, hint, error, hideLabel, className, textareaClassName, id: idProp, rows = 4, ...props }: TextareaProps) {
  const generated = useId()
  const id = idProp ?? generated
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} hideLabel={hideLabel} className={className}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(control, 'min-h-24 py-2.5 leading-6', error ? 'border-danger' : 'border-border', textareaClassName)}
        {...props}
      />
    </FieldFrame>
  )
}
