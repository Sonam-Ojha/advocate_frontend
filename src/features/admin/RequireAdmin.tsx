import type { ReactNode } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { Spinner } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { safeRedirect } from '@/features/auth/formErrors'
import { homeFor } from '@/features/auth/types'
import { paths } from '@/routes/paths'
import { AdminEnglishOnly } from './EnglishOnly'

function Loading({ fullScreen = true }: { fullScreen?: boolean }) {
  return (
    <div role="status" aria-live="polite" className={fullScreen ? 'flex min-h-dvh items-center justify-center bg-background text-primary' : 'flex justify-center py-10 text-primary'}>
      <Spinner size={20} />
    </div>
  )
}

/**
 * Phase 16: guard of the Super Admin console (/admin/*). Access is `user.admin` from the server (a `platform_admins` row),
 * not a role: Super Admin accounts and advocates given admin access alike. An advocate whose admin session is not open
 * (never opened, or idle too long) goes to the admin sign-in; everyone else without access gets the 403 page.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <Loading />
  const redirect = encodeURIComponent(location.pathname + location.search)
  // Signed out: the console has its own email + password sign-in (advocates and clients use the mobile OTP on /login).
  if (status !== 'authenticated' || !user) return <Navigate to={`${paths.adminLogin}?redirect=${redirect}`} replace />
  if (!user.admin) return <Navigate to={paths.forbidden} replace />
  if (!user.admin.session_active) return <Navigate to={`${paths.adminLogin}?redirect=${redirect}&reason=session`} replace />
  // Phase 18 (D1): English-only console.
  return <AdminEnglishOnly>{children}</AdminEnglishOnly>
}

/**
 * The admin sign-in page (email + password). Visitors who are signed out see it directly; signed-in people with admin access but
 * no open admin session confirm their password here. Anyone with an open admin session continues to the console; other
 * signed-in people go to their own portal.
 */
export function AdminGuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const [params] = useSearchParams()
  if (status === 'loading') return <Loading fullScreen={false} />
  if (!user) return <AdminEnglishOnly>{children}</AdminEnglishOnly>
  if (user.admin?.session_active) {
    return <Navigate to={safeRedirect(params.get('redirect'), paths.admin.root) ?? paths.admin.root} replace />
  }
  if (!user.admin) return <Navigate to={homeFor(user)} replace />
  return <AdminEnglishOnly>{children}</AdminEnglishOnly>
}
