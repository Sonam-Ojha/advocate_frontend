import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { isSupportedLocale } from '@/config/locales'
import { ApiError } from '@/lib/api/client'
import { setSelectedPractice } from '@/lib/api/practice'
import { onSessionRefusal, setSessionEndedNotice } from '@/lib/api/sessionEvents'
import { disconnectRealtime } from '@/lib/realtime'
import { clearOutbox } from '@/features/chat/queries'
import i18n from '@/lib/i18n'
import { authApi } from './api'
import { AuthContext, authKeys } from './context'
import type { AuthContextValue, AuthStatus, AuthUser, Role } from './types'


interface AuthProviderProps {
  children: ReactNode
  /**
   * Tests inject a user (or `null` for a signed-out visitor) to skip the
   * session request. In the running app this is undefined and the session is
   * loaded from `GET /api/v1/auth/me` (Sanctum cookie).
   */
  initialUser?: AuthUser | null
}

/** Loads the current session once; a 401 means "signed out", not an error. */
async function loadSession(): Promise<AuthUser | null> {
  try {
    return await authApi.me()
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null
    throw error
  }
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const injected = initialUser !== undefined

  const query = useQuery({
    queryKey: authKeys.me,
    queryFn: loadSession,
    enabled: !injected,
    initialData: injected ? initialUser : undefined,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  })

  // A failed session check (e.g. API unreachable) is treated as signed out.
  const user = query.data ?? null
  const status: AuthStatus = !injected && query.isPending ? 'loading' : user ? 'authenticated' : 'unauthenticated'

  // The saved language preference follows the user to every device.
  const userLocale = user?.locale
  useEffect(() => {
    if (userLocale && isSupportedLocale(userLocale) && i18n.resolvedLanguage !== userLocale) {
      void i18n.changeLanguage(userLocale)
    }
  }, [userLocale])

  const setUser = useCallback(
    (next: AuthUser | null) => {
      if (next) setSessionEndedNotice(false)
      queryClient.setQueryData(authKeys.me, next)
    },
    [queryClient],
  )

  /** Forgets everything cached for the previous user (public system data stays). */
  const forget = useCallback(() => {
    queryClient.setQueryData(authKeys.me, null)
    setSelectedPractice(null)
    // Phase 14: close the real-time connection and drop unsent chat messages (never stored).
    disconnectRealtime()
    clearOutbox()
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'system' && q.queryKey[0] !== 'auth' })
  }, [queryClient])

  const signOut = useCallback(
    async ({ everywhere = false }: { everywhere?: boolean } = {}) => {
      try {
        await (everywhere ? authApi.logoutAll() : authApi.logout())
      } finally {
        setSessionEndedNotice(false)
        forget()
      }
    },
    [forget],
  )

  // Phase 19 (D3): this website session was ended elsewhere (401 session_ended): sign out here as well; the guards send
  // the person to the sign-in page, which says why.
  const signedIn = Boolean(user)
  useEffect(
    () =>
      onSessionRefusal((refusal) => {
        if (refusal !== 'session_ended' || !signedIn) return
        setSessionEndedNotice(true)
        forget()
      }),
    [forget, signedIn],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      setUser,
      signOut,
      hasRole: (role: Role | Role[]) => {
        if (!user) return false
        const wanted = Array.isArray(role) ? role : [role]
        return wanted.some((r) => user.roles.includes(r))
      },
      hasPermission: (permission: string) =>
        !!user && (user.roles.includes('super_admin') || user.permissions.includes(permission)),
    }),
    [status, user, setUser, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
