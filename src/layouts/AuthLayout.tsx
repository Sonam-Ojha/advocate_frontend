import { BellRing, FolderLock, ShieldCheck, Sparkles, UsersRound, type LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { useBranding } from '@/features/branding/context'
import { cn } from '@/lib/cn'

const POINTS: { icon: LucideIcon; key: 'point1' | 'point2' | 'point3'; tile: string }[] = [
  { icon: BellRing, key: 'point1', tile: 'bg-warning text-primary-foreground' },
  { icon: FolderLock, key: 'point2', tile: 'bg-primary text-primary-foreground' },
  { icon: UsersRound, key: 'point3', tile: 'bg-success text-primary-foreground' },
]

/** Glow and dot grid behind the brand panel, built from theme variables only (no raw colours). */
const PANEL_BACKDROP: CSSProperties = {
  backgroundImage: [
    'radial-gradient(36rem 28rem at 0% 0%, color-mix(in srgb, var(--color-primary) 55%, transparent), transparent 70%)',
    'radial-gradient(30rem 26rem at 100% 100%, color-mix(in srgb, var(--color-secondary) 45%, transparent), transparent 70%)',
    'radial-gradient(22rem 18rem at 85% 15%, color-mix(in srgb, var(--color-accent-strong) 40%, transparent), transparent 70%)',
  ].join(', '),
}
const DOT_GRID: CSSProperties = {
  backgroundImage: 'radial-gradient(color-mix(in srgb, var(--color-sidebar-foreground) 18%, transparent) 1px, transparent 1px)',
  backgroundSize: '22px 22px',
  maskImage: 'linear-gradient(to bottom, black, transparent 85%)',
}

/**
 * Layout for sign-in, registration, OTP and password-reset screens. Desktop: a deep brand panel with a soft glow, the
 * product name from configuration and three value points (no invented logo, figures or images) beside a clean form
 * column. Phones and tablets: one column with the brand above the form.
 */
export function AuthLayout() {
  const { t } = useTranslation()
  const { appName, companyName } = useBranding()
  const year = new Date().getFullYear()

  return (
    <div className="flex min-h-dvh bg-surface" data-layout="auth">
      <aside
        className="relative hidden w-[46%] max-w-[44rem] shrink-0 flex-col justify-between gap-10 overflow-hidden bg-sidebar px-12 py-10 lg:flex xl:px-16"
        aria-label={appName}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0" style={PANEL_BACKDROP} />
        <div aria-hidden className="pointer-events-none absolute inset-0" style={DOT_GRID} />
        <div aria-hidden className="pointer-events-none absolute -right-24 -bottom-24 size-80 rounded-full border border-sidebar-border/60" />
        <div aria-hidden className="pointer-events-none absolute -right-8 -bottom-8 size-48 rounded-full border border-sidebar-border/60" />

        <BrandMark tone="sidebar" className="relative" />

        <div className="relative flex max-w-lg flex-col gap-9">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-sidebar-border bg-sidebar-hover/70 px-3 py-1 text-xs font-semibold text-sidebar-foreground backdrop-blur">
              <Sparkles size={14} aria-hidden className="text-secondary" />
              {t('app.tagline')}
            </span>
            <h2 className="mt-5 text-4xl leading-[1.1] font-bold tracking-tight text-sidebar-active-foreground xl:text-5xl">{t('auth.brand.headline')}</h2>
            <p className="mt-4 text-base leading-7 text-sidebar-foreground">{t('auth.brand.intro')}</p>
          </div>

          <ul className="flex flex-col gap-3" aria-label={t('auth.brand.pointsLabel')}>
            {POINTS.map(({ icon: Icon, key, tile }) => (
              <li
                key={key}
                className="flex items-center gap-4 rounded-2xl border border-sidebar-border/80 bg-sidebar-hover/50 p-4 backdrop-blur-sm transition-colors hover:bg-sidebar-hover/80"
              >
                <span className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-xl shadow-card', tile)}>
                  <Icon size={20} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-sidebar-active-foreground">{t(`auth.brand.${key}Title`)}</span>
                  <span className="mt-0.5 block text-sm leading-6 text-sidebar-muted">{t(`auth.brand.${key}`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-sidebar-muted">
          © {year} {companyName} · {t('auth.brand.footer')}
        </p>
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col bg-background lg:bg-surface">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-10 lg:justify-end lg:pt-8">
          <BrandMark className="lg:hidden" />
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8 lg:py-12">
          <div className="w-full max-w-[26rem] rounded-3xl bg-surface p-6 shadow-raised sm:p-8 lg:rounded-none lg:p-0 lg:shadow-none">
            <main>
              <Outlet />
            </main>
          </div>
          <p className="mt-8 inline-flex items-center gap-2 text-xs text-muted" data-testid="auth-secure-note">
            <ShieldCheck size={14} aria-hidden className="text-success" />
            {t('auth.brand.secure')}
          </p>
        </div>
      </div>
    </div>
  )
}
