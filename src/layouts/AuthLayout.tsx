import { BellRing, FolderLock, UsersRound, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { Card } from '@/components/ui'
import { useBranding } from '@/features/branding/context'

const POINTS: { icon: LucideIcon; key: 'point1' | 'point2' | 'point3' }[] = [
  { icon: BellRing, key: 'point1' },
  { icon: FolderLock, key: 'point2' },
  { icon: UsersRound, key: 'point3' },
]

/**
 * Layout for sign-in, registration, OTP and password-reset screens (Phase 15). Desktop: a brand panel
 * (the letter mark and app name from configuration, short value points from translations — no invented
 * logo or images) beside the form. Phones and tablets: one column with the brand above the form.
 */
export function AuthLayout() {
  const { t } = useTranslation()
  const { appName, companyName } = useBranding()
  const year = new Date().getFullYear()

  return (
    <div className="flex min-h-dvh bg-background" data-layout="auth">
      <aside className="relative hidden w-[44%] max-w-2xl shrink-0 flex-col justify-between gap-10 overflow-hidden bg-sidebar px-12 py-10 lg:flex xl:px-16" aria-label={appName}>
        <BrandMark tone="sidebar" />
        <div className="flex max-w-md flex-col gap-8">
          <div>
            <p className="text-sm font-semibold text-sidebar-muted">{t('app.tagline')}</p>
            <h2 className="mt-3 text-3xl leading-tight font-bold tracking-tight text-sidebar-foreground xl:text-4xl">{t('auth.brand.headline')}</h2>
            <p className="mt-4 text-base leading-7 text-sidebar-foreground">{t('auth.brand.intro')}</p>
          </div>
          <ul className="flex flex-col gap-5" aria-label={t('auth.brand.pointsLabel')}>
            {POINTS.map(({ icon: Icon, key }) => (
              <li key={key} className="flex gap-4">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control border border-sidebar-border bg-sidebar-hover text-sidebar-foreground">
                  <Icon size={20} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-sidebar-foreground">{t(`auth.brand.${key}Title`)}</span>
                  <span className="mt-0.5 block text-sm leading-6 text-sidebar-muted">{t(`auth.brand.${key}`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-sidebar-muted">
          © {year} {companyName} · {t('auth.brand.footer')}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 px-4 pt-5 sm:px-8 lg:justify-end lg:pt-8">
          <BrandMark className="lg:hidden" />
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8 lg:py-12">
          <Card className="w-full max-w-md p-6 shadow-raised sm:p-8">
            <main>
              <Outlet />
            </main>
          </Card>
          <p className="mt-6 max-w-md text-center text-sm text-muted-strong lg:hidden">{t('auth.brand.intro')}</p>
        </div>
      </div>
    </div>
  )
}
