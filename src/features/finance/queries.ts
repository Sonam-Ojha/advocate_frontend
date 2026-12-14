import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiEnvelope, apiRequest, saveBlob } from '@/lib/api/client'
import type {
  ClientPayment,
  CustomCategory,
  EntryFile,
  EntryInput,
  EntryListParams,
  Fee,
  FeeDetail,
  FeeInput,
  FeeListParams,
  FinanceAuditEntry,
  FinanceCategories,
  FinanceDashboard,
  FinanceDirection,
  FinanceEntry,
  FinanceReport,
  FinanceSettings,
  FinanceSettingsInput,
  OutstandingReport,
  PaymentInput,
  PaymentListParams,
  PeriodParams,
} from './types'

/**
 * Finance is practice data: every key starts with ['practice', 'finance'] so a write anywhere in the
 * practice and a practice switch refresh it. The client's own invoices live under ['my-fees'].
 */
export const financeKeys = {
  all: ['practice', 'finance'] as const,
  dashboard: (period: PeriodParams) => ['practice', 'finance', 'dashboard', period] as const,
  report: (period: PeriodParams) => ['practice', 'finance', 'report', period] as const,
  outstanding: (owing: boolean) => ['practice', 'finance', 'outstanding', owing] as const,
  audit: (page: number) => ['practice', 'finance', 'audit', page] as const,
  settings: ['practice', 'finance', 'settings'] as const,
  categories: ['practice', 'finance', 'categories'] as const,
  fees: (params: FeeListParams) => ['practice', 'finance', 'fees', params] as const,
  fee: (uuid: string) => ['practice', 'finance', 'fee', uuid] as const,
  payments: (params: PaymentListParams) => ['practice', 'finance', 'payments', params] as const,
  payment: (uuid: string) => ['practice', 'finance', 'payment', uuid] as const,
  entries: (params: EntryListParams) => ['practice', 'finance', 'entries', params] as const,
  entry: (uuid: string) => ['practice', 'finance', 'entry', uuid] as const,
}

/** After a write: the practice (case timeline, client pages), every finance figure and the dashboards. */
function useInvalidateFinance() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ])
}

const periodQuery = (period: PeriodParams): string =>
  queryString(period.period === 'custom' ? { period: 'custom', from: period.from, to: period.to } : { period: period.period })

// ── Dashboard, reports, settings ──────────────────────────────────────────

export function useFinanceDashboard(period: PeriodParams, enabled = true) {
  return useQuery({
    queryKey: financeKeys.dashboard(period),
    queryFn: () => apiRequest<FinanceDashboard>(`/finance/dashboard${periodQuery(period)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}

export function useFinanceReport(period: PeriodParams, enabled = true) {
  return useQuery({
    queryKey: financeKeys.report(period),
    queryFn: () => apiRequest<FinanceReport>(`/finance/report${periodQuery(period)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}

export function useOutstanding(owing: boolean, enabled = true) {
  return useQuery({
    queryKey: financeKeys.outstanding(owing),
    queryFn: () => apiRequest<OutstandingReport>(`/finance/outstanding${queryString({ owing: owing ? 1 : undefined })}`),
    enabled,
    retry: false,
  })
}

export function useFinanceAudit(page: number, enabled = true) {
  return useQuery({
    queryKey: financeKeys.audit(page),
    queryFn: () => apiRequest<Paginated<FinanceAuditEntry>>(`/finance/audit${queryString({ page })}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}

/** PDF or Excel of the report for a period; the server audits every export. */
export function useExportReport() {
  return useMutation({
    mutationFn: async ({ period, format }: { period: PeriodParams; format: 'pdf' | 'xlsx' }) => {
      const query = periodQuery(period)
      saveBlob(await apiBlob(`/finance/export${query}${query ? '&' : '?'}format=${format}`), `finance-report.${format}`)
    },
  })
}

export function useFinanceSettings() {
  return useQuery({ queryKey: financeKeys.settings, queryFn: () => apiRequest<FinanceSettings>('/finance/settings'), retry: false })
}

export function useSaveFinanceSettings() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (input: FinanceSettingsInput) => apiEnvelope<FinanceSettings>('/finance/settings', { method: 'PUT', body: input }),
    onSuccess: invalidate,
  })
}

// ── Fees ──────────────────────────────────────────────────────────────────

export function useFees(params: FeeListParams, enabled = true) {
  return useQuery({
    queryKey: financeKeys.fees(params),
    queryFn: () => apiRequest<Paginated<Fee> & { can_manage: boolean }>(`/finance/fees${queryString(params as ListParams)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}

export function useFee(uuid: string) {
  return useQuery({
    queryKey: financeKeys.fee(uuid),
    queryFn: () => apiRequest<FeeDetail>(`/finance/fees/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  })
}

/** Create (no uuid) or update a fee record. */
export function useSaveFee(uuid?: string) {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (input: FeeInput) =>
      apiRequest<FeeDetail>(uuid ? `/finance/fees/${uuid}` : '/finance/fees', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: invalidate,
  })
}

export function useFeeActions(uuid: string) {
  const invalidate = useInvalidateFinance()
  const post = <B extends object>(action: string) => (body?: B) =>
    apiEnvelope<FeeDetail>(`/finance/fees/${uuid}/${action}`, { method: 'POST', body: body ?? {} })
  const issue = useMutation({ mutationFn: post<{ number?: string | null }>('issue'), onSuccess: invalidate })
  const cancel = useMutation({ mutationFn: post<{ reason: string }>('cancel'), onSuccess: invalidate })
  const applyAdvance = useMutation({ mutationFn: () => post('apply-advance')(), onSuccess: invalidate })
  const remind = useMutation({ mutationFn: () => post('remind')(), onSuccess: invalidate })
  const remove = useMutation({
    mutationFn: () => apiRequest<null>(`/finance/fees/${uuid}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { issue, cancel, applyAdvance, remind, remove }
}

/** Invoice and receipt PDFs come through the API and are saved from a short-lived object URL. */
export function useDownloadFinanceFile() {
  return useMutation({
    mutationFn: async ({ path, name }: { path: string; name: string }) => saveBlob(await apiBlob(path), name),
  })
}

// ── Payments ──────────────────────────────────────────────────────────────

export function usePayments(params: PaymentListParams, enabled = true) {
  return useQuery({
    queryKey: financeKeys.payments(params),
    queryFn: () => apiRequest<Paginated<ClientPayment> & { can_manage: boolean }>(`/finance/payments${queryString(params as ListParams)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}

export function usePayment(uuid: string) {
  return useQuery({
    queryKey: financeKeys.payment(uuid),
    queryFn: () => apiRequest<ClientPayment>(`/finance/payments/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  })
}

/**
 * Records a payment. The caller makes one `request_id` per attempt and keeps it for retries: the
 * server answers a repeated id with the first payment instead of recording a second one.
 */
export function useRecordPayment() {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (input: PaymentInput) => apiEnvelope<ClientPayment>('/finance/payments', { method: 'POST', body: input }),
    onSuccess: invalidate,
  })
}

export function useVoidPayment(uuid: string) {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: (reason: string) => apiEnvelope<ClientPayment>(`/finance/payments/${uuid}/void`, { method: 'POST', body: { reason } }),
    onSuccess: invalidate,
  })
}

// ── Income and expenses ───────────────────────────────────────────────────

export function useFinanceCategories(enabled = true) {
  return useQuery({
    queryKey: financeKeys.categories,
    queryFn: () => apiRequest<FinanceCategories>('/finance/categories'),
    enabled,
    retry: false,
  })
}

export function useCategoryActions() {
  const invalidate = useInvalidateFinance()
  const add = useMutation({
    mutationFn: (input: { direction: FinanceDirection; name: string }) =>
      apiRequest<CustomCategory>('/finance/categories', { method: 'POST', body: input }),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/finance/categories/${uuid}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { add, remove }
}

export function useEntries(params: EntryListParams, enabled = true) {
  return useQuery({
    queryKey: financeKeys.entries(params),
    queryFn: () =>
      apiRequest<Paginated<FinanceEntry> & { total_minor: number; can_manage: boolean }>(`/finance/entries${queryString(params as ListParams)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}

export function useEntry(uuid: string) {
  return useQuery({
    queryKey: financeKeys.entry(uuid),
    queryFn: () => apiRequest<FinanceEntry>(`/finance/entries/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  })
}

/** A new entry as multipart data, so its bills are stored with it. */
export function entryForm(input: EntryInput, files: File[]): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(input)) {
    if (value !== null && value !== undefined && value !== '') form.append(key, String(value))
  }
  for (const file of files) form.append('files[]', file)
  return form
}

export function useSaveEntry(uuid?: string) {
  const invalidate = useInvalidateFinance()
  return useMutation({
    mutationFn: ({ input, files = [] }: { input: EntryInput; files?: File[] }) =>
      uuid
        ? apiRequest<FinanceEntry>(`/finance/entries/${uuid}`, { method: 'PATCH', body: input })
        : apiRequest<FinanceEntry>('/finance/entries', { method: 'POST', body: files.length > 0 ? entryForm(input, files) : input }),
    onSuccess: invalidate,
  })
}

export function useEntryActions(uuid: string) {
  const invalidate = useInvalidateFinance()
  const remove = useMutation({
    mutationFn: () => apiRequest<null>(`/finance/entries/${uuid}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  const addFile = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return apiRequest<EntryFile>(`/finance/entries/${uuid}/files`, { method: 'POST', body: form })
    },
    onSuccess: invalidate,
  })
  const removeFile = useMutation({
    mutationFn: (file: string) => apiRequest<null>(`/finance/entries/${uuid}/files/${file}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { remove, addFile, removeFile }
}
