import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authKeys } from '@/features/auth/context'
import { useAuth } from '@/features/auth/context'
import { queryString } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiRequest, saveBlob } from '@/lib/api/client'
import type {
  BillingInvoice,
  BillingPayment,
  BillingRefund,
  CheckoutInput,
  CheckoutResponse,
  PaymentResponse,
  PlanChangePreview,
  PlanInvitation,
  PlansResponse,
  QuoteResponse,
  SimulateResponse,
  SubscriptionAccess,
  SubscriptionResponse,
  SubscriptionStateResponse,
  UsageResponse,
} from './types'

export const billingKeys = {
  all: ['billing'] as const,
  plans: ['billing', 'plans'] as const,
  subscription: ['billing', 'subscription'] as const,
  payments: (page: number) => ['billing', 'payments', page] as const,
  payment: (uuid: string) => ['billing', 'payment', uuid] as const,
  invoices: (page: number) => ['billing', 'invoices', page] as const,
  invoice: (uuid: string) => ['billing', 'invoice', uuid] as const,
  // Phase 17.
  usage: ['billing', 'usage'] as const,
  invitations: ['billing', 'plan-invitations'] as const,
  refunds: (page: number) => ['billing', 'refunds', page] as const,
}

export function usePlans() {
  return useQuery({ queryKey: billingKeys.plans, queryFn: () => apiRequest<PlansResponse>('/billing/plans') })
}

/**
 * The advocate's access right now. The server computes it on every request,
 * so it is refreshed when the window gets focus again and every few minutes
 * (a subscription can run out while the page is open).
 */
export function useSubscription(enabled = true) {
  return useQuery({
    queryKey: billingKeys.subscription,
    queryFn: () => apiRequest<SubscriptionResponse>('/billing/subscription'),
    enabled,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
  })
}

/**
 * Access of the signed-in advocate: the live query, or the copy that came
 * with the session while it loads. null for clients and the Super Admin.
 */
export function useSubscriptionAccess(): { access: SubscriptionAccess | null; readOnly: boolean; can: (feature: string) => boolean } {
  const { user, hasRole } = useAuth()
  const advocate = hasRole('advocate')
  const query = useSubscription(advocate)
  const access = advocate ? (query.data?.access ?? user?.subscription ?? null) : null
  return {
    access,
    readOnly: access?.mode === 'read_only',
    can: (feature) => !access || (access.mode === 'full' && (access.features as string[]).includes(feature)),
  }
}

/** After anything that can change access: reload it everywhere it is shown or enforced. */
export function useRefreshAccess() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: billingKeys.all }),
      queryClient.invalidateQueries({ queryKey: authKeys.me }),
      queryClient.invalidateQueries({ queryKey: ['ai'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ])
}

/**
 * Starts a payment. `request_id` is the attempt's idempotency key: the caller makes one per attempt and sends the
 * same one again when it retries that attempt (the server then returns the payment already started, `reused`).
 */
export function useCheckout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CheckoutInput) =>
      apiRequest<CheckoutResponse>('/billing/checkout', {
        method: 'POST',
        body: { plan: input.plan, request_id: input.request_id, ...(input.coupon ? { coupon: input.coupon } : {}) },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<PaymentResponse>(billingKeys.payment(data.payment.uuid), (old) => ({ payment: data.payment, access: old?.access ?? null }))
      void queryClient.invalidateQueries({ queryKey: ['billing', 'payments'] })
    },
  })
}

/** What choosing a plan would do now: new / renewal / upgrade (paid now) or downgrade (at the period end). */
export function usePlanChangePreview() {
  return useMutation({
    mutationFn: (plan: string) => apiRequest<PlanChangePreview>('/billing/plan-change/preview', { method: 'POST', body: { plan } }),
  })
}

/** The server's price for a plan with an optional coupon (the same calculation the checkout makes; nothing is reserved). */
export function useQuote() {
  return useMutation({
    mutationFn: (input: { plan: string; coupon?: string | null }) =>
      apiRequest<QuoteResponse>('/billing/quote', { method: 'POST', body: { plan: input.plan, ...(input.coupon ? { coupon: input.coupon } : {}) } }),
  })
}

/** Writes that change the subscription answer with the new access: store it and reload everything that shows it. */
function useSubscriptionWrite<TInput>(request: (input: TInput) => Promise<SubscriptionStateResponse>) {
  const queryClient = useQueryClient()
  const refresh = useRefreshAccess()
  return useMutation({
    mutationFn: request,
    onSuccess: async (data) => {
      queryClient.setQueryData<SubscriptionResponse>(billingKeys.subscription, (old) => (old ? { ...old, access: data.access, subscription: data.subscription } : old))
      await refresh()
    },
  })
}

/** A downgrade / plan change at the period end. */
export const useSchedulePlanChange = () =>
  useSubscriptionWrite((plan: string) => apiRequest<SubscriptionStateResponse>('/billing/plan-change', { method: 'POST', body: { plan } }))

export const useCancelScheduledChange = () => useSubscriptionWrite(() => apiRequest<SubscriptionStateResponse>('/billing/plan-change', { method: 'DELETE' }))

/** No renewal: access continues until the period end. */
export const useCancelSubscription = () => useSubscriptionWrite(() => apiRequest<SubscriptionStateResponse>('/billing/cancel', { method: 'POST' }))

export const useUndoCancel = () => useSubscriptionWrite(() => apiRequest<SubscriptionStateResponse>('/billing/cancel', { method: 'DELETE' }))

/** A plan's free trial (or the platform trial without a plan); once per account. */
export const useStartTrial = () =>
  useSubscriptionWrite((plan: string | null) => apiRequest<SubscriptionStateResponse>('/billing/trial', { method: 'POST', body: plan ? { plan } : {} }))

/** A price-0 plan, without a payment. */
export const useFreePlan = () =>
  useSubscriptionWrite((plan: string) => apiRequest<SubscriptionStateResponse>('/billing/free-plan', { method: 'POST', body: { plan } }))

/** Usage against the limits (counts only). */
export function useUsage() {
  return useQuery({ queryKey: billingKeys.usage, queryFn: () => apiRequest<UsageResponse>('/billing/usage'), staleTime: 60_000 })
}

/** Invitation-only plans offered to this advocate. */
export function usePlanInvitations() {
  return useQuery({ queryKey: billingKeys.invitations, queryFn: () => apiRequest<{ items: PlanInvitation[] }>('/billing/plan-invitations') })
}

export function usePayments(page: number) {
  return useQuery({
    queryKey: billingKeys.payments(page),
    queryFn: () => apiRequest<Paginated<BillingPayment>>(`/billing/payments${queryString({ page })}`),
    placeholderData: keepPreviousData,
  })
}

export function usePayment(uuid: string) {
  return useQuery({
    queryKey: billingKeys.payment(uuid),
    queryFn: () => apiRequest<PaymentResponse>(`/billing/payments/${uuid}`),
    enabled: uuid !== '',
  })
}

/** Development sandbox only: the server runs a signed sandbox event through the real webhook path. */
export function useSimulatePayment(uuid: string) {
  const queryClient = useQueryClient()
  const refresh = useRefreshAccess()
  return useMutation({
    mutationFn: (outcome: 'success' | 'failure') =>
      apiRequest<SimulateResponse>(`/billing/payments/${uuid}/simulate`, { method: 'POST', body: { outcome } }),
    onSuccess: async (data) => {
      await refresh()
      queryClient.setQueryData<PaymentResponse>(billingKeys.payment(uuid), { payment: data.payment, access: data.access })
    },
  })
}

/** Writes on one payment (cancel, status check) answer with the payment: store it and reload access and lists. */
function usePaymentWrite(uuid: string, action: 'cancel' | 'verify') {
  const queryClient = useQueryClient()
  const refresh = useRefreshAccess()
  return useMutation({
    mutationFn: () => apiRequest<{ payment: BillingPayment; access?: SubscriptionAccess | null }>(`/billing/payments/${uuid}/${action}`, { method: 'POST' }),
    onSuccess: async (data) => {
      await refresh()
      queryClient.setQueryData<PaymentResponse>(billingKeys.payment(uuid), (old) => ({ payment: data.payment, access: data.access ?? old?.access ?? null }))
    },
  })
}

/** Cancels a payment that is not finished (a retry later is a new checkout with a new request_id). */
export const useCancelPayment = (uuid: string) => usePaymentWrite(uuid, 'cancel')

/** Asks the server to check the payment with the gateway; only the server can mark it paid. */
export const useVerifyPayment = (uuid: string) => usePaymentWrite(uuid, 'verify')

export function useRefunds(page: number) {
  return useQuery({
    queryKey: billingKeys.refunds(page),
    queryFn: () => apiRequest<Paginated<BillingRefund>>(`/billing/refunds${queryString({ page })}`),
    placeholderData: keepPreviousData,
  })
}

/** Downloads a credit note PDF (a succeeded refund) through the protected endpoint. */
export function useDownloadCreditNote() {
  return useMutation({
    mutationFn: async (refund: { uuid: string; number: string | null }) =>
      saveBlob(await apiBlob(`/billing/refunds/${refund.uuid}/credit-note`), `${refund.number ?? 'credit-note'}.pdf`),
  })
}

export function useInvoices(page: number) {
  return useQuery({
    queryKey: billingKeys.invoices(page),
    queryFn: () => apiRequest<Paginated<BillingInvoice>>(`/billing/invoices${queryString({ page })}`),
    placeholderData: keepPreviousData,
  })
}

export function useInvoice(uuid: string) {
  return useQuery({
    queryKey: billingKeys.invoice(uuid),
    queryFn: () => apiRequest<BillingInvoice>(`/billing/invoices/${uuid}`),
    enabled: uuid !== '',
  })
}

/** Downloads the invoice PDF through the protected endpoint (never a direct link). */
export function useDownloadInvoice() {
  return useMutation({
    mutationFn: async (invoice: { uuid: string; number: string }) =>
      saveBlob(await apiBlob(`/billing/invoices/${invoice.uuid}/download`), `${invoice.number}.pdf`),
  })
}

/** Downloads the advocate's own data as a JSON file; works in read-only mode too. */
export function useExportData() {
  return useMutation({
    mutationFn: async () => saveBlob(await apiBlob('/billing/export'), 'practice-export.json'),
  })
}
