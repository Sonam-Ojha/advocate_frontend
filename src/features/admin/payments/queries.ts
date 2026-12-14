import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminConsoleKeys, queryString } from '@/features/admin/queries'
import { authKeys } from '@/features/auth/context'
import { adminBillingKeys } from '@/features/billing/adminQueries'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiEnvelope, apiRequest, saveBlob } from '@/lib/api/client'
import type {
  AdminInvoiceDetail,
  AdminInvoiceRow,
  InvoiceFilters,
  InvoiceSettings,
  InvoiceSettingsInput,
  PaymentDetail,
  PaymentDispute,
  PaymentFilters,
  PaymentList,
  PaymentRefund,
  ProvidersPayload,
  ReconciliationPayload,
  ReminderSettings,
  ReminderSettingsInput,
} from './types'

/**
 * Query keys of the Phase 17 payments pages (`['admin-console', 'payments' | 'invoices' | 'billing-settings', …]`):
 * console writes through `useAdminWrite` invalidate `['admin-console']`, so these refresh with them.
 */
export const paymentKeys = {
  all: ['admin-console', 'payments'] as const,
  list: (kind: PaymentListKind, filters: object) => ['admin-console', 'payments', 'list', kind, filters] as const,
  detail: (uuid: string) => ['admin-console', 'payments', 'detail', uuid] as const,
  refunds: (filters: object) => ['admin-console', 'payments', 'refunds', filters] as const,
  disputes: (filters: object) => ['admin-console', 'payments', 'disputes', filters] as const,
  providers: ['admin-console', 'payments', 'providers'] as const,
  reconciliation: ['admin-console', 'payments', 'reconciliation'] as const,
  invoices: (filters: object) => ['admin-console', 'invoices', 'list', filters] as const,
  invoice: (uuid: string) => ['admin-console', 'invoices', 'detail', uuid] as const,
  invoiceSettings: ['admin-console', 'billing-settings', 'invoices'] as const,
  reminderSettings: ['admin-console', 'billing-settings', 'reminders'] as const,
}

export type PaymentListKind = 'all' | 'failed'

export function usePayments(kind: PaymentListKind, filters: PaymentFilters) {
  return useQuery({
    queryKey: paymentKeys.list(kind, filters),
    queryFn: () => apiRequest<PaymentList>(`${kind === 'failed' ? '/admin/payments/failed' : '/admin/payments'}${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function usePaymentDetail(uuid: string) {
  return useQuery({ queryKey: paymentKeys.detail(uuid), queryFn: () => apiRequest<PaymentDetail>(`/admin/payments/${uuid}`), enabled: uuid !== '' })
}

export function useRefunds(filters: { status?: string; page?: number }) {
  return useQuery({
    queryKey: paymentKeys.refunds(filters),
    queryFn: () => apiRequest<Paginated<PaymentRefund>>(`/admin/payments/refunds${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useDisputes(filters: { status?: string; page?: number }, enabled = true) {
  return useQuery({
    queryKey: paymentKeys.disputes(filters),
    queryFn: () => apiRequest<Paginated<PaymentDispute>>(`/admin/payments/disputes${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function usePaymentProviders() {
  return useQuery({ queryKey: paymentKeys.providers, queryFn: () => apiRequest<ProvidersPayload>('/admin/payments/providers') })
}

export function useReconciliation(enabled = true) {
  return useQuery({ queryKey: paymentKeys.reconciliation, queryFn: () => apiRequest<ReconciliationPayload>('/admin/payments/reconciliation'), enabled })
}

export function useAdminInvoices(filters: InvoiceFilters) {
  return useQuery({
    queryKey: paymentKeys.invoices(filters),
    queryFn: () => apiRequest<Paginated<AdminInvoiceRow>>(`/admin/invoices${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminInvoice(uuid: string) {
  return useQuery({ queryKey: paymentKeys.invoice(uuid), queryFn: () => apiRequest<AdminInvoiceDetail>(`/admin/invoices/${uuid}`), enabled: uuid !== '' })
}

export function useInvoiceSettings() {
  return useQuery({ queryKey: paymentKeys.invoiceSettings, queryFn: () => apiRequest<InvoiceSettings>('/admin/billing-settings/invoices') })
}

export function useReminderSettings() {
  return useQuery({ queryKey: paymentKeys.reminderSettings, queryFn: () => apiRequest<ReminderSettings>('/admin/billing-settings/reminders') })
}

/** After a payments write: the console lists, the Phase 11 billing pages (same payments) and `auth/me`. */
function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: adminConsoleKeys.all })
    void queryClient.invalidateQueries({ queryKey: adminBillingKeys.all })
    void queryClient.invalidateQueries({ queryKey: authKeys.me })
  }
}

/**
 * A payments write (refund, refund status check, reconcile, dispute): answers with the server's message. Refunds ask for
 * the password again through the API client when the server wants it.
 */
export function usePaymentWrite<V>(request: (vars: V) => { path: string; method: string; body?: unknown }) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (vars: V) => {
      const { path, method, body } = request(vars)
      return apiEnvelope<unknown>(path, { method, body })
    },
    onSuccess: refresh,
  })
}

export function useSaveInvoiceSettings() {
  const refresh = useRefresh()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: InvoiceSettingsInput) => apiEnvelope<InvoiceSettings>('/admin/billing-settings/invoices', { method: 'PUT', body: input }),
    onSuccess: (result) => {
      queryClient.setQueryData(paymentKeys.invoiceSettings, result.data)
      refresh()
    },
  })
}

export function useSaveReminderSettings() {
  const refresh = useRefresh()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReminderSettingsInput) => apiEnvelope<ReminderSettings>('/admin/billing-settings/reminders', { method: 'PUT', body: input }),
    onSuccess: (result) => {
      queryClient.setQueryData(paymentKeys.reminderSettings, result.data)
      refresh()
    },
  })
}

/** CSV of the transactions with the list filters (`payments.export` and a fresh password confirmation). */
export async function downloadPaymentsCsv(filters: PaymentFilters): Promise<void> {
  saveBlob(await apiBlob(`/admin/payments/export${queryString({ ...filters, page: undefined })}`), 'payments.csv')
}

/** CSV of the invoices with the list filters (`invoices.export` and a fresh password confirmation). */
export async function downloadInvoicesCsv(filters: InvoiceFilters): Promise<void> {
  saveBlob(await apiBlob(`/admin/invoices/export${queryString({ ...filters, page: undefined })}`), 'invoices.csv')
}

/** The invoice PDF (protected; fetched with the session and saved through an object URL). */
export async function downloadInvoicePdf(invoice: { uuid: string; number: string }): Promise<void> {
  saveBlob(await apiBlob(`/admin/invoices/${invoice.uuid}/download`), `${invoice.number}.pdf`)
}

/** The credit note PDF of a succeeded refund. */
export async function downloadCreditNote(refund: { uuid: string; number: string | null }): Promise<void> {
  saveBlob(await apiBlob(`/admin/payments/refunds/${refund.uuid}/credit-note`), `${refund.number ?? 'credit-note'}.pdf`)
}
