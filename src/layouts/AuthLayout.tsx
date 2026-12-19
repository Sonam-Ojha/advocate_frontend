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
const GLOW: CSSProperties = {
  backgroundImage: [
    'radial-gradient(40rem 30rem at 0% 0%, color-mix(in srgb, var(--color-primary) 60%, transparent), transparent 70%)',
    'radial-gradient(34rem 28rem at 100% 100%, color-mix(in srgb, var(--color-secondary) 45%, transparent), transparent 70%)',
    'radial-gradient(24rem 20rem at 85% 10%, color-mix(in srgb, var(--color-accent-strong) 35%, transparent), transparent 70%)',
  ].join(', '),
}
const DOT_GRID: CSSProperties = {
  backgroundImage: 'radial-gradient(color-mix(in srgb, var(--color-sidebar-foreground) 18%, transparent) 1px, transparent 1px)',
  backgroundSize: '22px 22px',
  maskImage: 'linear-gradient(to bottom, black, transparent 85%)',
}

function Backdrop() {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-0" style={GLOW} />
      <div aria-hidden className="pointer-events-none absolute inset-0" style={DOT_GRID} />
      <div aria-hidden className="pointer-events-none absolute -right-28 -bottom-28 size-96 rounded-full border border-sidebar-border/60" />
      <div aria-hidden className="pointer-events-none absolute -right-10 -bottom-10 size-56 rounded-full border border-sidebar-border/60" />
    </>
  )
}

/**
 * Layout for sign-in, registration and password screens; the site opens here. Large screens: a 7/5 split, the brand
 * panel (product name from configuration, three value points; no invented figures or images) beside the form. Phones
 * and tablets: a short brand band on top and the form on a card that rises over it.
 */
export function AuthLayout() {
  const { t } = useTranslation()
  const { appName, companyName } = useBranding()
  const year = new Date().getFullYear()

  return (
    <div className="grid min-h-dvh bg-surface lg:grid-cols-12" data-layout="auth">
      <aside className="relative hidden flex-col justify-between gap-10 overflow-hidden bg-sidebar px-12 py-10 lg:col-span-7 lg:flex xl:px-20 xl:py-14" aria-label={appName}>
        <Backdrop />
        <BrandMark tone="sidebar" className="relative" />

        <div className="relative flex max-w-2xl flex-col gap-10">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-sidebar-border bg-sidebar-hover/70 px-3 py-1 text-xs font-semibold text-sidebar-foreground backdrop-blur">
              <Sparkles size={14} aria-hidden className="text-secondary" />
              {t('app.tagline')}
            </span>
            <h2 className="mt-6 text-5xl leading-[1.05] font-bold tracking-tight text-sidebar-active-foreground xl:text-6xl">{t('auth.brand.headline')}</h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-sidebar-foreground">{t('auth.brand.intro')}</p>
          </div>

          <ul className="grid gap-3 xl:grid-cols-3" aria-label={t('auth.brand.pointsLabel')}>
            {POINTS.map(({ icon: Icon, key, tile }) => (
              <li
                key={key}
                className="flex items-start gap-4 rounded-2xl border border-sidebar-border/80 bg-sidebar-hover/50 p-4 backdrop-blur-sm transition duration-200 hover:-translate-y-0.5 hover:bg-sidebar-hover/80 xl:flex-col xl:gap-3 xl:p-5"
              >
                <span className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-xl shadow-card', tile)}>
                  <Icon size={20} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-sidebar-active-foreground">{t(`auth.brand.${key}Title`)}</span>
                  <span className="mt-1 block text-sm leading-6 text-sidebar-muted">{t(`auth.brand.${key}`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-sidebar-muted">
          © {year} {companyName} · {t('auth.brand.footer')}
        </p>
      </aside>

      <div className="relative flex min-w-0 flex-col bg-background lg:col-span-5 lg:bg-surface">
        {/* Phones and tablets: a short brand band; the form card rises over its lower edge. */}
        <div className="relative overflow-hidden bg-sidebar px-5 pt-5 pb-16 sm:px-8 lg:hidden">
          <Backdrop />
          <BrandMark tone="sidebar" className="relative" />
          <h2 className="relative mt-8 text-3xl leading-tight font-bold tracking-tight text-sidebar-active-foreground sm:text-4xl">{t('auth.brand.headline')}</h2>
        </div>

        <div className="absolute top-5 right-5 z-10 sm:right-8 lg:static lg:flex lg:justify-end lg:px-10 lg:pt-8">
          <LanguageSwitcher />
        </div>

        <div className="relative -mt-10 flex flex-1 flex-col items-center px-4 pb-8 sm:px-8 lg:mt-0 lg:justify-center lg:px-12 lg:py-10 xl:px-16">
          <div className="w-full max-w-md animate-pop-in rounded-3xl border border-border bg-surface p-6 shadow-raised sm:p-8 lg:border-0 lg:p-0 lg:shadow-none">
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
