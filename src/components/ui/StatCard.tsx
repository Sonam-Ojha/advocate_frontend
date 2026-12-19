import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Card } from './Card'
import { IconTile } from './IconTile'
import type { Tone } from './tones'

interface StatCardProps {
  label: ReactNode
  value: ReactNode
  icon: LucideIcon
  tone?: Tone
  /** Optional footer, e.g. a trend <Badge> and a caption. */
  footer?: ReactNode
  className?: string
}

/** Key-figure card (icon tile, label, large value). Only render with real data. */
export function StatCard({ label, value, icon, tone = 'primary', footer, className }: StatCardProps) {
  return (
    <Card className={cn('flex flex-col gap-3 p-5', className)}>
      <div className="flex items-center gap-3">
        <IconTile icon={icon} tone={tone} />
        <p className="text-sm font-medium text-muted">{label}</p>
      </div>
      <p className="text-[28px] leading-9 font-bold tracking-tight text-foreground">{value}</p>
      {footer ? <div className="flex flex-wrap items-center gap-2 text-xs text-muted">{footer}</div> : null}
    </Card>
  )
}
