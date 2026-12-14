import { useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { Spinner } from '@/components/ui'
import { authKeys, useAuth } from '@/features/auth/context'
import { safeRedirect } from '@/features/auth/formErrors'
import { homeFor } from '@/features/auth/types'
import { onSessionRefusal } from '@/lib/api/sessionEvents'
import { paths } from '@/routes/paths'
import { AdminEnglishOnly } from './EnglishOnly'
import { useRecoveryHold } from './security/recoveryHold'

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
  const queryClient = useQueryClient()
  // Phase 19 (D2): a console request refused with 403 two_factor_required / two_factor_setup_required (the code step is
  // open, e.g. after the admin session ended elsewhere) reloads the session; the guard below then shows the code step.
  useEffect(
    () =>
      onSessionRefusal((refusal) => {
        if (refusal === 'two_factor') void queryClient.invalidateQueries({ queryKey: authKeys.me })
      }),
    [queryClient],
  )
  if (status === 'loading') return <Loading />
  const redirect = encodeURIComponent(location.pathname + location.search)
  if (status !== 'authenticated' || !user) return <Navigate to={`${paths.adminLogin}?redirect=${redirect}`} replace />
  if (!user.admin) return <Navigate to={paths.forbidden} replace />
  // Phase 19: while the two-factor step is open the sign-in page shows the code (or the setup), not the password.
  if (!user.admin.session_active) {
    const reason = user.admin.two_factor?.pending ? 'two_factor' : 'session'
    return <Navigate to={`${paths.adminLogin}?redirect=${redirect}&reason=${reason}`} replace />
  }
  // Phase 18 (D1): English-only console.
  return <AdminEnglishOnly>{children}</AdminEnglishOnly>
}

/**
 * The admin sign-in page: open to visitors and to signed-in people who have admin access but no open admin session.
 * Anyone with an open admin session continues to the console; other signed-in people go to their own portal.
 */
export function AdminGuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const [params] = useSearchParams()
  // Phase 19 (D1): after the first setup the recovery codes are shown here before the console opens.
  const holding = useRecoveryHold()
  if (status === 'loading') return <Loading fullScreen={false} />
  if (user?.admin?.session_active && !holding) {
    return <Navigate to={safeRedirect(params.get('redirect'), paths.admin.root) ?? paths.admin.root} replace />
  }
  if (user && !user.admin) return <Navigate to={homeFor(user)} replace />
  return <AdminEnglishOnly>{children}</AdminEnglishOnly>
}
