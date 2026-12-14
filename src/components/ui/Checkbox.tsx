import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & {
  label: ReactNode
  className?: string
}

export function Checkbox({ label, className, id: idProp, ...props }: CheckboxProps) {
  const generated = useId()
  const id = idProp ?? generated
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <input
        id={id}
        type="checkbox"
        className="size-4 rounded-sm border-border accent-primary focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
        {...props}
      />
      <label htmlFor={id} className="text-sm text-foreground">
        {label}
      </label>
    </div>
  )
}
