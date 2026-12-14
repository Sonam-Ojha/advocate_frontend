import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon
  /** Required: icon-only controls need an accessible name. */
  label: string
  variant?: 'ghost' | 'secondary' | 'sidebar'
}

const variants = {
  ghost: 'text-muted hover:bg-primary-soft hover:text-primary',
  secondary: 'border border-border bg-surface text-foreground shadow-card hover:bg-surface-muted',
  sidebar: 'text-sidebar-foreground hover:bg-sidebar-hover',
}

export function IconButton({ icon: Icon, label, variant = 'ghost', className, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn('inline-flex size-11 items-center justify-center rounded-control transition-colors', variants[variant], className)}
      {...props}
    >
      <Icon size={20} aria-hidden />
    </button>
  )
}
