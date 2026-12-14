import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { IconTile } from './IconTile'
import type { Tone } from './tones'

interface EmptyStateProps {
  icon: LucideIcon
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  tone?: Tone
  /** Heading level for the title; use 'h1' when the empty state is the whole page. */
  as?: 'h1' | 'h2' | 'h3'
  className?: string
  descriptionRole?: 'note'
}

/** Honest "nothing here (yet)" message with an icon and optional action. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = 'primary',
  as: Heading = 'h2',
  className,
  descriptionRole,
}: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-6 py-12 text-center', className)}>
      <IconTile icon={icon} tone={tone} size="lg" />
      <Heading className={cn('font-semibold text-foreground', Heading === 'h1' ? 'text-2xl' : 'text-lg')}>{title}</Heading>
      {description ? (
        <p role={descriptionRole} className="max-w-md text-sm text-muted">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
