import { UserRound } from 'lucide-react'
import { cn } from '@/lib/cn'
import { initialsOf } from '@/lib/initials'

interface AvatarProps {
  name?: string | null
  src?: string | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-12 text-base' }

export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const initials = name ? initialsOf(name) : ''
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill bg-primary-soft font-semibold text-primary',
        sizes[size],
        className,
      )}
      aria-hidden
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials || <UserRound size={18} />}
    </span>
  )
}
