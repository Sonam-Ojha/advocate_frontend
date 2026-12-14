import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-colors ' +
  'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground shadow-card hover:bg-primary-hover active:bg-primary-hover',
  secondary: 'border border-border bg-surface text-foreground shadow-card hover:bg-surface-muted',
  ghost: 'text-foreground hover:bg-primary-soft hover:text-primary',
  danger: 'bg-danger text-primary-foreground shadow-card hover:bg-danger-strong',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
}

/** Class list for anything that should look like a button (e.g. a router link). */
export function buttonClasses({
  variant = 'primary',
  size = 'md',
  block = false,
}: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean } = {}): string {
  return cn(base, variants[variant], sizes[size], block && 'w-full')
}
