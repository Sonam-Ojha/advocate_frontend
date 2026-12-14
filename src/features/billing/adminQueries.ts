import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type {
  AdminAuditEntry,
  AdminBillingOverview,
  AdminBillingPlan,
  AdminBillingSettings,
  AdminBillingSettingsInput,
  AdminPayment,
  AdminPlanInput,
  AdminPlanOptions,
  AdminSubscriber,
  AdminSubscriberDetail,
  ComplimentaryInput,
} from './adminTypes'

export const adminBillingKeys = {
  all: ['billing-admin'] as const,
  overview: ['billing-admin', 'overview'] as const,
  settings: ['billing-admin', 'settings'] as const,
  plans: ['billing-admin', 'plans'] as const,
  subscribers: (params: ListParams) => ['billing-admin', 'subscribers', params] as const,
  subscriber: (uuid: string) => ['billing-admin', 'subscriber', uuid] as const,
  payments: (params: ListParams) => ['billing-admin', 'payments', params] as const,
  audit: (params: ListParams) => ['billing-admin', 'audit', params] as const,
}

interface PlanList {
  plans: AdminBillingPlan[]
  options: AdminPlanOptions
}

export function useAdminBillingOverview() {
  return useQuery({ queryKey: adminBillingKeys.overview, queryFn: () => apiRequest<AdminBillingOverview>('/admin/billing/overview') })
}

export function useAdminBillingSettings() {
  return useQuery({ queryKey: adminBillingKeys.settings, queryFn: () => apiRequest<AdminBillingSettings>('/admin/billing/settings') })
}

export function useSaveAdminBillingSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AdminBillingSettingsInput) => apiEnvelope<AdminBillingSettings>('/admin/billing/settings', { method: 'PUT', body: input }),
    onSuccess: (result) => {
      queryClient.setQueryData(adminBillingKeys.settings, result.data)
      void queryClient.invalidateQueries({ queryKey: adminBillingKeys.all })
    },
  })
}

/** `enabled` false skips the request (Phase 16: forms that need the plans only for one action). */
export function useAdminPlans(enabled = true) {
  return useQuery({ queryKey: adminBillingKeys.plans, queryFn: () => apiRequest<PlanList>('/admin/billing/plans'), enabled })
}

/** Create (no uuid) or edit a plan; the server's message says what happened. */
export function useSaveAdminPlan(uuid?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AdminPlanInput) =>
      apiEnvelope<AdminBillingPlan>(uuid ? `/admin/billing/plans/${uuid}` : '/admin/billing/plans', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminBillingKeys.all }),
  })
}

export function useSetAdminPlanActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ uuid, active }: { uuid: string; active: boolean }) =>
      apiEnvelope<AdminBillingPlan>(`/admin/billing/plans/${uuid}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminBillingKeys.all }),
  })
}

export function useAdminSubscribers(params: ListParams) {
  return useQuery({
    queryKey: adminBillingKeys.subscribers(params),
    queryFn: () => apiRequest<Paginated<AdminSubscriber>>(`/admin/billing/subscribers${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminSubscriber(uuid: string) {
  return useQuery({
    queryKey: adminBillingKeys.subscriber(uuid),
    queryFn: () => apiRequest<AdminSubscriberDetail>(`/admin/billing/subscribers/${uuid}`),
    enabled: uuid !== '',
  })
}

export type SubscriberAction =
  | { kind: 'activate'; plan: string; ends_at?: string; reason: string }
  | { kind: 'extend'; ends_at: string; reason: string }
  | ({ kind: 'grant' } & ComplimentaryInput)
  | ({ kind: 'changeComplimentary' } & ComplimentaryInput)
  | { kind: 'reactivate'; access: string; type: 'lifetime' | 'temporary'; expires_at?: string; reason: string; plan?: string | null }
  | { kind: 'revoke'; reason: string }

/** Every access change of one advocate; the answer is the refreshed detail. */
export function useSubscriberAction(uuid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (action: SubscriberAction) => {
      const base = `/admin/billing/subscribers/${uuid}`
      if (action.kind === 'reactivate') {
        const { access, type, expires_at, reason, plan } = action
        return apiEnvelope<AdminSubscriberDetail>(`${base}/complimentary/${access}/reactivate`, {
          method: 'POST',
          body: { type, ...(expires_at ? { expires_at } : {}), reason, ...(plan !== undefined ? { plan } : {}) },
        })
      }
      const { kind, ...body } = action
      const [path, method] = (
        {
          activate: [`${base}/subscription`, 'POST'],
          extend: [`${base}/subscription/extend`, 'POST'],
          grant: [`${base}/complimentary`, 'POST'],
          changeComplimentary: [`${base}/complimentary`, 'PATCH'],
          revoke: [`${base}/complimentary`, 'DELETE'],
        } as const
      )[kind]
      return apiEnvelope<AdminSubscriberDetail>(path, { method, body })
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: adminBillingKeys.all })
      queryClient.setQueryData(adminBillingKeys.subscriber(uuid), result.data)
    },
  })
}

export function useAdminPayments(params: ListParams) {
  return useQuery({
    queryKey: adminBillingKeys.payments(params),
    queryFn: () => apiRequest<Paginated<AdminPayment>>(`/admin/billing/payments${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminBillingAudit(params: ListParams) {
  return useQuery({
    queryKey: adminBillingKeys.audit(params),
    queryFn: () => apiRequest<Paginated<AdminAuditEntry>>(`/admin/billing/audit${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}
