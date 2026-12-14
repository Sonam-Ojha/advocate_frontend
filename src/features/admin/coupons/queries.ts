import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAdminAccess } from '@/features/admin/access'
import { adminConsoleKeys, queryString } from '@/features/admin/queries'
import { subscriptionKeys } from '@/features/admin/subscriptions/queries'
import type { PlanList } from '@/features/admin/subscriptions/types'
import { adminBillingKeys } from '@/features/billing/adminQueries'
import type { Paginated } from '@/features/practice/types'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { AdminCoupon, CouponPayload, CouponRedemption, CouponTotals } from './types'

/** Query keys of the coupon pages (`['admin-console', 'coupons', …]`; console writes refresh them). */
export const couponKeys = {
  all: ['admin-console', 'coupons'] as const,
  list: (filters: object) => ['admin-console', 'coupons', 'list', filters] as const,
  totals: ['admin-console', 'coupons', 'totals'] as const,
  detail: (uuid: string) => ['admin-console', 'coupons', 'detail', uuid] as const,
  redemptions: (uuid: string, filters: object) => ['admin-console', 'coupons', 'detail', uuid, 'redemptions', filters] as const,
}

export function useCoupons(filters: { status?: string; search?: string; page?: number }) {
  return useQuery({
    queryKey: couponKeys.list(filters),
    queryFn: () => apiRequest<Paginated<AdminCoupon>>(`/admin/coupons${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useCouponTotals() {
  return useQuery({ queryKey: couponKeys.totals, queryFn: () => apiRequest<CouponTotals>('/admin/coupons/usage') })
}

export function useCoupon(uuid: string) {
  return useQuery({ queryKey: couponKeys.detail(uuid), queryFn: () => apiRequest<AdminCoupon>(`/admin/coupons/${uuid}`), enabled: uuid !== '' })
}

export function useCouponRedemptions(uuid: string, filters: { status?: string; page?: number }) {
  return useQuery({
    queryKey: couponKeys.redemptions(uuid, filters),
    queryFn: () => apiRequest<Paginated<CouponRedemption>>(`/admin/coupons/${uuid}/redemptions${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
    enabled: uuid !== '',
  })
}

/** Create (no uuid) or edit a coupon; the answer is the coupon. */
export function useSaveCoupon(uuid?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CouponPayload) => apiEnvelope<AdminCoupon>(uuid ? `/admin/coupons/${uuid}` : '/admin/coupons', { method: uuid ? 'PATCH' : 'POST', body: payload }),
    onSuccess: (result) => {
      queryClient.setQueryData(couponKeys.detail(result.data.uuid), result.data)
      void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
    },
  })
}

/** Activate or deactivate (`POST /admin/coupons/{uuid}/status {active}`). */
export function useCouponStatus(uuid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (active: boolean) => apiEnvelope<AdminCoupon>(`/admin/coupons/${uuid}/status`, { method: 'POST', body: { active } }),
    onSuccess: (result) => {
      queryClient.setQueryData(couponKeys.detail(uuid), result.data)
      void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
    },
  })
}

/**
 * Plans a coupon can be limited to: the plan builder list (`plans.view`) or the Phase 11 list (`billing.view`), archived
 * ones included so a coupon's existing plans are never dropped on save. Nothing is fetched without either permission.
 */
export function useCouponPlans() {
  const { can } = useAdminAccess()
  const source = can('plans.view') ? 'plans' : can('billing.view') ? 'billing' : null
  const query = useQuery({
    queryKey: source === 'billing' ? adminBillingKeys.plans : subscriptionKeys.plans({}),
    queryFn: () => apiRequest<PlanList>(source === 'billing' ? '/admin/billing/plans' : '/admin/plans'),
    enabled: source !== null,
  })
  return { plans: query.data?.plans ?? [], available: source !== null, ready: source === null || query.data !== undefined }
}
