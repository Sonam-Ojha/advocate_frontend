import { useTranslation } from 'react-i18next'
import { NavLink, Outlet } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ButtonLink } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { homeFor } from '@/features/auth/types'
import { useBranding } from '@/features/branding/context'
import { PublicPagesLinks } from '@/features/content/PublicPagesLinks'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'rounded-control px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'text-primary' : 'text-muted hover:bg-primary-soft hover:text-primary',
  )

/** Layout for the public website (marketing pages, legal pages, etc.). */
export function PublicLayout() {
  const { t } = useTranslation()
  const { companyName } = useBranding()
  const { user } = useAuth()
  const year = new Date().getFullYear()

  return (
    <div className="flex min-h-dvh flex-col bg-background" data-layout="public">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2"
      >
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <BrandMark />
          <nav aria-label={t('nav.mainNavigation')} className="flex flex-wrap items-center gap-1 sm:gap-2">
            <NavLink to={paths.home} end className={linkClass}>
              {t('nav.home')}
            </NavLink>
            {user ? (
              <ButtonLink to={homeFor(user)} size="sm">
                {t('nav.openPortal')}
              </ButtonLink>
            ) : (
              <>
                <NavLink to={paths.login} className={linkClass}>
                  {t('nav.signIn')}
                </NavLink>
                <ButtonLink to={paths.register} size="sm">
                  {t('nav.register')}
                </ButtonLink>
              </>
            )}
            <LanguageSwitcher className="ml-1" />
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-6 md:py-12">
        <Outlet />
      </main>
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between md:px-6">
          <span>
            © {year} {companyName}
          </span>
          <PublicPagesLinks />
        </div>
      </footer>
    </div>
  )
}
