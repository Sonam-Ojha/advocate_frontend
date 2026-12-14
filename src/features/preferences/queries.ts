import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys, useAuth } from '@/features/auth/context'
import type { AuthUser } from '@/features/auth/types'
import { dashboardKeys } from '@/features/dashboard/queries'
import { apiRequest } from '@/lib/api/client'
import type { OnboardingAction, Preferences, PreferencesInput } from './types'

export const preferenceKeys = {
  all: ['account', 'preferences'] as const,
}

/**
 * `GET /account/preferences` (advocates and clients). Not retried: when it fails (or the API is older)
 * the dashboard falls back to its default layout and the onboarding card stays hidden.
 */
export function usePreferences(enabled = true) {
  return useQuery({
    queryKey: preferenceKeys.all,
    queryFn: async () => {
      const data = await apiRequest<Preferences>('/account/preferences')
      if (!isPreferences(data)) throw new Error('Unexpected preferences payload')
      return data
    },
    enabled,
    retry: false,
    staleTime: 60_000,
  })
}

/** Shape check: an older API (or an unexpected answer) is treated like a failed load. */
export function isPreferences(value: unknown): value is Preferences {
  const data = value as Partial<Preferences> | null
  return (
    !!data &&
    Array.isArray(data.dashboard?.widgets) &&
    Array.isArray(data.quick_actions?.selected) &&
    Array.isArray(data.quick_actions?.catalogue) &&
    Array.isArray(data.onboarding?.steps) &&
    Array.isArray(data.onboarding?.seen_tips)
  )
}

/** Keeps `auth/me` in step so the start-up preferences match what was saved. */
function syncMe(queryClient: ReturnType<typeof useQueryClient>, data: Preferences) {
  queryClient.setQueryData<AuthUser | null>(authKeys.me, (user) =>
    user ? { ...user, preferences: { theme: data.theme, font_size: data.font_size } } : user,
  )
}

export function useSavePreferences() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PreferencesInput) => apiRequest<Preferences>('/account/preferences', { method: 'PATCH', body: input }),
    onSuccess: (data, input) => {
      if (isPreferences(data)) {
        queryClient.setQueryData(preferenceKeys.all, data)
        syncMe(queryClient, data)
      }
      // The dashboard's quick actions follow the saved selection (server side).
      if (input.quick_actions || input.dashboard) void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}

export function useResetPreferences() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (section: 'dashboard' | 'quick_actions' | 'all') =>
      apiRequest<Preferences>('/account/preferences/reset', { method: 'POST', body: { section } }),
    onSuccess: (data) => {
      if (isPreferences(data)) {
        queryClient.setQueryData(preferenceKeys.all, data)
        syncMe(queryClient, data)
      }
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
    },
  })
}

/** `PATCH /account/onboarding` — dismiss, resume, replay, complete, or mark a tip / intro step as seen. */
export function useOnboardingAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { action: OnboardingAction; tip?: string }) =>
      apiRequest<Preferences | Preferences['onboarding']>('/account/onboarding', { method: 'PATCH', body: input }),
    onSuccess: (data) => {
      // The contract returns the preferences payload; accept the onboarding object alone as well.
      if (isPreferences(data)) {
        queryClient.setQueryData(preferenceKeys.all, data)
      } else if (data && typeof data === 'object' && 'steps' in data && Array.isArray(data.steps)) {
        queryClient.setQueryData<Preferences>(preferenceKeys.all, (current) => (current ? { ...current, onboarding: data as Preferences['onboarding'] } : current))
      } else {
        void queryClient.invalidateQueries({ queryKey: preferenceKeys.all })
      }
    },
  })
}

/** Whether this account has a preferences payload at all (advocates and clients, not Super Admin). */
export function usePreferencesEnabled(): boolean {
  const { user } = useAuth()
  return Boolean(user && (user.roles.includes('advocate') || user.roles.includes('client')))
}
