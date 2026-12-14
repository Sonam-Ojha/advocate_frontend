import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '@/features/auth/context'
import { dashboardKeys } from '@/features/dashboard/queries'
import { getSelectedPractice, setSelectedPractice, subscribeSelectedPractice } from '@/lib/api/practice'
import { paths } from '@/routes/paths'
import { chamberKeys, usePracticeMembers, usePractices } from './queries'
import type { ChamberPermission, Practice, PracticeMember } from './types'

/** The stored practice uuid (null = the server's default). */
export function useSelectedPracticeUuid(): string | null {
  return useSyncExternalStore(subscribeSelectedPractice, getSelectedPractice, () => null)
}

export interface CurrentPractice {
  /** The practice the advocate works in; null while loading (or when the list failed). */
  practice: Practice | null
  practices: Practice[]
  isPending: boolean
  /**
   * Whether the user has a permission in the selected practice. While the
   * list loads this is false (no flash of actions); if it cannot be loaded it
   * is true and the backend decides (it checks every request anyway).
   */
  can: (permission: ChamberPermission) => boolean
}

export function useCurrentPractice(): CurrentPractice {
  const { user } = useAuth()
  const advocate = Boolean(user?.roles.includes('advocate'))
  const selected = useSelectedPracticeUuid()
  const query = usePractices(advocate)
  const practices = query.data?.items ?? []
  const practice =
    practices.find((p) => p.uuid === selected) ?? practices.find((p) => p.uuid === query.data?.default) ?? practices[0] ?? null
  const pending = advocate && query.isPending

  const can = (permission: ChamberPermission) => {
    if (practice) return practice.role === 'owner' || practice.role === 'admin' || practice.permissions.includes(permission)
    return !pending
  }

  return { practice, practices, isPending: pending, can }
}

/** Query keys that belong to the selected practice (cleared when it changes). */
export const PRACTICE_SCOPED_KEYS = [['practice'], dashboardKeys.all, chamberKeys.all] as const

/** Clears every query that belongs to the selected practice; mounted ones load again. */
export function useResetPracticeData() {
  const queryClient = useQueryClient()
  return useCallback(() => {
    for (const queryKey of PRACTICE_SCOPED_KEYS) {
      queryClient.removeQueries({ queryKey, type: 'inactive' })
      void queryClient.resetQueries({ queryKey, type: 'active' })
    }
  }, [queryClient])
}

/** Switches the practice: remembers it, drops the old practice's data and opens the dashboard. */
export function useSwitchPractice() {
  const reset = useResetPracticeData()
  const navigate = useNavigate()
  return useCallback(
    (uuid: string) => {
      setSelectedPractice(uuid)
      reset()
      void navigate(paths.advocate.root)
    },
    [reset, navigate],
  )
}

/**
 * Members the current user may assign work to. `/practice/members` lists
 * everyone for callers with work.assign and only themselves otherwise, so the
 * pickers appear only when there is a real choice (more than one member).
 */
export function useAssignableMembers(): { members: PracticeMember[]; canAssign: boolean; isPending: boolean } {
  const { can } = useCurrentPractice()
  const allowed = can('work.assign')
  const query = usePracticeMembers(allowed)
  const members = query.data?.items ?? []
  return { members, canAssign: allowed && members.length > 1, isPending: allowed && query.isPending }
}
