import { Link } from 'react-router'
import { useBranding } from '@/features/branding/context'
import { cn } from '@/lib/cn'

interface BrandMarkProps {
  to?: string
  subtitle?: string
  /** `light` on white surfaces, `sidebar` on the dark sidebar. */
  tone?: 'light' | 'sidebar'
  /** Show only the logo tile (collapsed sidebar). */
  compact?: boolean
  className?: string
}

/**
 * Product logo + name. Both come from runtime branding (API config / env),
 * never hardcoded. Without a configured logo, a tile with the first letter
 * of the app name is shown.
 */
export function BrandMark({ to = '/', subtitle, tone = 'light', compact = false, className }: BrandMarkProps) {
  const { appName, logoUrl } = useBranding()
  const initial = Array.from(appName.trim())[0]?.toUpperCase() ?? ''

  return (
    <Link
      to={to}
      aria-label={compact ? appName : undefined}
      className={cn('flex min-w-0 items-center gap-3 rounded-control', className)}
    >
      {logoUrl ? (
        <img src={logoUrl} alt="" className="size-9 shrink-0 rounded-control object-contain" />
      ) : (
        <span
          aria-hidden
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-base font-bold text-primary-foreground shadow-card"
        >
          {initial}
        </span>
      )}
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className={cn('truncate text-base font-semibold', tone === 'sidebar' ? 'text-sidebar-foreground' : 'text-foreground')}>
            {appName}
          </span>
          {subtitle ? (
            <span className={cn('truncate text-xs', tone === 'sidebar' ? 'text-sidebar-muted' : 'text-muted')}>{subtitle}</span>
          ) : null}
        </span>
      )}
    </Link>
  )
}
