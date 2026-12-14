import { LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/cn'

interface SpinnerProps {
  size?: number
  className?: string
  /** Accessible label; omit when a surrounding element already announces loading. */
  label?: string
}

export function Spinner({ size = 16, className, label }: SpinnerProps) {
  return (
    <LoaderCircle
      size={size}
      className={cn('animate-spin', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  )
}
