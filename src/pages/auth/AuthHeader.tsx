import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconTile } from '@/components/ui'

/**
 * Title block at the top of every sign-in / registration card (Phase 15: sits in the form column of the
 * split AuthLayout; the brand panel carries the product name, so the card starts with the task).
 */
export function AuthHeader({ title, subtitle, icon }: { title: ReactNode; subtitle?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col gap-4">
      {icon ? <IconTile icon={icon} tone="primary" /> : null}
      <div className="min-w-0">
        <h1 className="text-[28px] leading-9 font-bold tracking-tight break-words text-foreground sm:text-[32px] sm:leading-10">{title}</h1>
        {subtitle ? <p className="mt-2 text-[15px] leading-6 text-muted">{subtitle}</p> : null}
      </div>
    </div>
  )
}
