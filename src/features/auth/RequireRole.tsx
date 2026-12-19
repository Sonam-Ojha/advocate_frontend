import type { ReactNode } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { Spinner } from '@/components/ui'
import { paths } from '@/routes/paths'
import { useAuth } from './context'
import { safeRedirect } from './formErrors'
import { homeFor, type Role } from './types'

interface RequireRoleProps {
  roles: Role[]
  children: ReactNode
}

/** Shown while the session check (`GET /auth/me`) is running. */
function Loading({ fullScreen = true }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={fullScreen ? 'flex min-h-dvh items-center justify-center bg-background text-primary' : 'flex justify-center py-10 text-primary'}
    >
      <Spinner size={20} />
    </div>
  )
}

/**
 * Route guard used by every portal layout.
 * - Unauthenticated → sign-in (Super Admin area → admin sign-in), remembering the URL.
 * - Authenticated without a matching role → 403 page.
 */
export function RequireRole({ roles, children }: RequireRoleProps) {
  const { status, hasRole } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Loading />

  if (status !== 'authenticated') {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`${paths.login}?redirect=${redirect}`} replace />
  }

  if (!hasRole(roles)) {
    return <Navigate to={paths.forbidden} replace />
  }

  return <>{children}</>
}

/**
 * Sign-in and registration pages. Once a user is signed in (already, or by
 * the form on this page) they continue to the page they originally asked for
 * — only if it belongs to their own portal — or to their portal home. An account with no portal on the website
 * (home `/`, which opens sign-in) stays here, so `/` and sign-in never send each other round in a loop.
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const [params] = useSearchParams()
  if (status === 'loading') return <Loading fullScreen={false} />
  const home = user ? homeFor(user) : paths.home
  if (user && home !== paths.home) {
    return <Navigate to={safeRedirect(params.get('redirect'), home) ?? home} replace />
  }
  return <>{children}</>
}
