import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminConsoleKeys, queryString } from '@/features/admin/queries'
import { useAdminAccess } from '@/features/admin/access'
import { authKeys } from '@/features/auth/context'
import { adminBillingKeys } from '@/features/billing/adminQueries'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type {
  AdminSubscriptionDetail,
  AdminSubscriptionRow,
  PlanDetail,
  PlanInvitation,
  PlanList,
  PlanPayload,
  SubscriptionFilters,
  SubscriptionSettings,
  SubscriptionSettingsInput,
} from './types'

/**
 * Query keys of the Phase 17 subscription pages (`['admin-console', 'subscriptions', …]`): console writes through
 * `useAdminWrite` invalidate `['admin-console']`, so these refresh with them.
 */
export const subscriptionKeys = {
  all: ['admin-console', 'subscriptions'] as const,
  plans: (filters: object) => ['admin-console', 'subscriptions', 'plans', filters] as const,
  plan: (uuid: string) => ['admin-console', 'subscriptions', 'plan', uuid] as const,
  invitations: (uuid: string, page: number) => ['admin-console', 'subscriptions', 'plan', uuid, 'invitations', page] as const,
  list: (kind: SubscriptionListKind, filters: object) => ['admin-console', 'subscriptions', 'list', kind, filters] as const,
  subscription: (uuid: string) => ['admin-console', 'subscriptions', 'subscription', uuid] as const,
  settings: ['admin-console', 'subscriptions', 'settings'] as const,
}

export type SubscriptionListKind = 'all' | 'trials' | 'expiring'

const LIST_PATH: Record<SubscriptionListKind, string> = { all: '/admin/subscriptions', trials: '/admin/subscriptions/trials', expiring: '/admin/subscriptions/expiring' }

export function useSubscriptionPlans(filters: { status?: string; visibility?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: subscriptionKeys.plans(filters),
    queryFn: () => apiRequest<PlanList>(`/admin/plans${queryString(filters)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function usePlanDetail(uuid: string) {
  return useQuery({ queryKey: subscriptionKeys.plan(uuid), queryFn: () => apiRequest<PlanDetail>(`/admin/plans/${uuid}`), enabled: uuid !== '' })
}

export function usePlanInvitations(uuid: string, page: number, enabled: boolean) {
  return useQuery({
    queryKey: subscriptionKeys.invitations(uuid, page),
    queryFn: () => apiRequest<Paginated<PlanInvitation>>(`/admin/plans/${uuid}/invitations${queryString({ page })}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** After a plan or settings change: the console lists, the Phase 11 billing pages (same plans) and `auth/me`. */
function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
    void queryClient.invalidateQueries({ queryKey: adminBillingKeys.all })
    void queryClient.invalidateQueries({ queryKey: authKeys.me })
  }
}

/** Create (no uuid) or edit a plan; the answer is the plan detail and the server's message (a new version or not). */
export function useSavePlan(uuid?: string) {
  const refresh = useRefresh()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: PlanPayload) => apiEnvelope<PlanDetail>(uuid ? `/admin/plans/${uuid}` : '/admin/plans', { method: uuid ? 'PATCH' : 'POST', body: payload }),
    onSuccess: (result) => {
      queryClient.setQueryData(subscriptionKeys.plan(result.data.plan.uuid), result.data)
      refresh()
    },
  })
}

/** A plan, invitation or free launch write that answers with the server message (plan status, duplicate, invitations, paid mode). */
export function useSubscriptionAction<V>(request: (vars: V) => { path: string; method: string; body?: unknown }) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (vars: V) => {
      const { path, method, body } = request(vars)
      return apiEnvelope<unknown>(path, { method, body })
    },
    onSuccess: refresh,
  })
}

export function useSubscriptionList(kind: SubscriptionListKind, filters: SubscriptionFilters, enabled = true) {
  return useQuery({
    queryKey: subscriptionKeys.list(kind, filters),
    queryFn: () => apiRequest<Paginated<AdminSubscriptionRow>>(`${LIST_PATH[kind]}${queryString(filters)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useSubscriptionDetail(uuid: string) {
  return useQuery({
    queryKey: subscriptionKeys.subscription(uuid),
    queryFn: () => apiRequest<AdminSubscriptionDetail>(`/admin/subscriptions/${uuid}`),
    enabled: uuid !== '',
  })
}

export function useSubscriptionSettings(enabled = true) {
  return useQuery({ queryKey: subscriptionKeys.settings, queryFn: () => apiRequest<SubscriptionSettings>('/admin/subscription-settings'), enabled })
}

export function useSaveSubscriptionSettings() {
  const refresh = useRefresh()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SubscriptionSettingsInput) => apiEnvelope<SubscriptionSettings>('/admin/subscription-settings', { method: 'PUT', body: input }),
    onSuccess: (result) => {
      queryClient.setQueryData(subscriptionKeys.settings, result.data)
      refresh()
    },
  })
}

/**
 * Plans an admin may offer as complimentary entitlements: the plan builder list (`plans.view`) or the Phase 11 list
 * (`billing.view`); archived plans cannot be chosen. Nothing is fetched without either permission.
 */
export function useEntitlementPlans(enabled: boolean) {
  const { can } = useAdminAccess()
  const source = can('billing.view') ? 'billing' : can('plans.view') ? 'plans' : null
  const query = useQuery({
    queryKey: source === 'billing' ? adminBillingKeys.plans : subscriptionKeys.plans({}),
    queryFn: () => apiRequest<PlanList>(source === 'billing' ? '/admin/billing/plans' : '/admin/plans'),
    enabled: enabled && source !== null,
    select: (data) => data.plans.filter((plan) => plan.status !== 'archived'),
  })
  return { plans: query.data ?? [], available: source !== null }
}
