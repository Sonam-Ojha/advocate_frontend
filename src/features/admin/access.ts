import { useCallback } from 'react'
import { useAuth } from '@/features/auth/context'
import type { AdminSummary } from '@/features/auth/types'
import { apiRequest } from '@/lib/api/client'

/**
 * Phase 16: the signed-in person's Super Admin console access, from `auth/me` (`user.admin`). The server decides every
 * request; `can()` only hides controls the admin may not use.
 */
export function useAdminAccess(): { admin: AdminSummary | null; can: (permission: string) => boolean; isOwner: boolean } {
  const { user } = useAuth()
  const admin = user?.admin ?? null
  const can = useCallback((permission: string) => Boolean(admin?.permissions.includes(permission)), [admin])
  return { admin, can, isOwner: admin?.level === 'owner' }
}

export interface AdminSessionInfo extends AdminSummary {
  reauth_minutes: number
  idle_minutes: number
}

export const adminSessionApi = {
  show: () => apiRequest<AdminSessionInfo>('/admin/session'),
  reauth: (password: string) => apiRequest<{ reauth_fresh: boolean }>('/admin/session/reauth', { method: 'POST', body: { password } }),
  end: () => apiRequest<null>('/admin/session/end', { method: 'POST' }),
}
