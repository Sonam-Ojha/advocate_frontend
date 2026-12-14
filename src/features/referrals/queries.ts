import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import type { MyReferral, MyReferralSummary, ReferralPortal, ReferralRewardItem } from './types'

/** Query keys of the person's own platform referral data (`['platform-referrals', portal, …]`). */
export const myReferralKeys = {
  all: ['platform-referrals'] as const,
  summary: (portal: ReferralPortal) => ['platform-referrals', portal, 'summary'] as const,
  referrals: (portal: ReferralPortal, filters: object) => ['platform-referrals', portal, 'referrals', filters] as const,
  rewards: (portal: ReferralPortal, filters: object) => ['platform-referrals', portal, 'rewards', filters] as const,
}

/** Advocates read the program inside the billing area, clients inside their portal. */
export const referralBase = (portal: ReferralPortal) => (portal === 'advocate' ? '/billing/referral' : '/my/referral')

export function useMyReferral(portal: ReferralPortal) {
  return useQuery({ queryKey: myReferralKeys.summary(portal), queryFn: () => apiRequest<MyReferralSummary>(referralBase(portal)) })
}

export function useMyReferrals(portal: ReferralPortal, filters: { status?: string; page?: number }) {
  return useQuery({
    queryKey: myReferralKeys.referrals(portal, filters),
    queryFn: () => apiRequest<Paginated<MyReferral>>(`${referralBase(portal)}/referrals${queryString({ ...filters, per_page: 10 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useMyRewards(portal: ReferralPortal, filters: { status?: string; page?: number }) {
  return useQuery({
    queryKey: myReferralKeys.rewards(portal, filters),
    queryFn: () => apiRequest<Paginated<ReferralRewardItem>>(`${referralBase(portal)}/rewards${queryString({ ...filters, per_page: 10 })}`),
    placeholderData: keepPreviousData,
  })
}
