import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { softTone, type Tone } from './tones'

interface IconTileProps {
  icon: LucideIcon
  tone?: Tone
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizes = { sm: 'size-8 [&>svg]:size-4', md: 'size-10 [&>svg]:size-5', lg: 'size-12 [&>svg]:size-6' }

/** Tinted rounded square holding an icon, as used on cards and empty states. */
export function IconTile({ icon: Icon, tone = 'primary', size = 'md', className }: IconTileProps) {
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-control', softTone[tone], sizes[size], className)}>
      <Icon aria-hidden />
    </span>
  )
}
