import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { softTone, type Tone } from './tones'

interface BadgeProps {
  tone?: Tone
  icon?: LucideIcon
  children: ReactNode
  className?: string
  'data-testid'?: string
}

/** Small status pill (e.g. "Paid", "+12%", "Not configured"). */
export function Badge({ tone = 'neutral', icon: Icon, children, className, ...props }: BadgeProps) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium', softTone[tone], className)}
      {...props}
    >
      {Icon ? <Icon size={14} aria-hidden /> : null}
      {children}
    </span>
  )
}
