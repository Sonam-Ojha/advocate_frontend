import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type AlertTone = 'info' | 'success' | 'warning' | 'danger'

const tones: Record<AlertTone, { className: string; icon: LucideIcon }> = {
  info: { className: 'border-primary/20 bg-primary-soft text-foreground [&_svg]:text-primary', icon: Info },
  success: { className: 'border-success/25 bg-success-soft text-foreground [&_svg]:text-success-strong', icon: CircleCheck },
  warning: { className: 'border-warning/25 bg-warning-soft text-foreground [&_svg]:text-warning-strong', icon: TriangleAlert },
  danger: { className: 'border-danger/25 bg-danger-soft text-foreground [&_svg]:text-danger-strong', icon: CircleAlert },
}

interface AlertProps {
  tone?: AlertTone
  title?: ReactNode
  children: ReactNode
  /** `alert` for errors that need immediate attention, `status` for live updates, `note` for static notices. */
  role?: 'alert' | 'status' | 'note'
  className?: string
}

export function Alert({ tone = 'info', title, children, role = 'note', className }: AlertProps) {
  const { className: toneClass, icon: Icon } = tones[tone]
  return (
    <div role={role} className={cn('flex gap-3 rounded-control border p-3 text-sm', toneClass, className)}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? 'mt-0.5 text-muted' : undefined}>{children}</div>
      </div>
    </div>
  )
}
