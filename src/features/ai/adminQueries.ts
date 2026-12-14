import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import type {
  AdminLibraryCategories,
  AdminLibraryCommitResult,
  AdminLibraryPreview,
  AdminLibraryWorkflowFields,
  AdminAiLimits,
  AdminAiProvider,
  AdminAiProviderInput,
  AdminAiSettings,
  AdminAiSettingsInput,
  AdminAiTestResult,
  AdminAiUsage,
  AdminAiUserUsage,
  AdminLibraryImportOptions,
  AdminLibraryImportResult,
  AdminLibraryJudgmentImport,
  AdminLibraryOverview,
  AdminLibraryRun,
} from './adminTypes'
import type { AiLibraryEntry, AiLibrarySummary } from './types'

export const adminAiKeys = {
  all: ['ai', 'admin'] as const,
  providers: ['ai', 'admin', 'providers'] as const,
  settings: ['ai', 'admin', 'settings'] as const,
  usage: (range: ListParams) => ['ai', 'admin', 'usage', range] as const,
  users: ['ai', 'admin', 'users'] as const,
  userList: (params: ListParams) => ['ai', 'admin', 'users', params] as const,
  library: ['ai', 'admin', 'library'] as const,
  libraryList: (params: ListParams) => ['ai', 'admin', 'library', 'list', params] as const,
  libraryEntry: (uuid: string) => ['ai', 'admin', 'library', 'entry', uuid] as const,
  libraryOverview: ['ai', 'admin', 'library', 'overview'] as const,
  libraryRuns: (page: number) => ['ai', 'admin', 'library', 'runs', page] as const,
  libraryOptions: ['ai', 'admin', 'library', 'options'] as const,
  libraryBenches: (year: number, court: string) => ['ai', 'admin', 'library', 'benches', year, court] as const,
}

export function useAdminAiProviders() {
  return useQuery({
    queryKey: adminAiKeys.providers,
    queryFn: () => apiRequest<{ providers: AdminAiProvider[] }>('/admin/ai/providers'),
  })
}

/** Replaces one provider in the cached list (after a save or a connection test). */
function useStoreProvider() {
  const queryClient = useQueryClient()
  return (provider: AdminAiProvider) => {
    queryClient.setQueryData<{ providers: AdminAiProvider[] }>(adminAiKeys.providers, (old) =>
      old ? { providers: old.providers.map((item) => (item.key === provider.key ? provider : item)) } : old,
    )
    // Usability changes the chain shown on the settings page.
    void queryClient.invalidateQueries({ queryKey: adminAiKeys.settings })
  }
}

export function useSaveAdminAiProvider(key: string) {
  const store = useStoreProvider()
  return useMutation({
    mutationFn: (input: AdminAiProviderInput) => apiRequest<AdminAiProvider>(`/admin/ai/providers/${key}`, { method: 'PATCH', body: input }),
    onSuccess: (provider) => store(provider),
  })
}

/** Uses free endpoints only (no tokens are spent). */
export function useTestAdminAiProvider(key: string) {
  const store = useStoreProvider()
  return useMutation({
    mutationFn: () => apiRequest<AdminAiTestResult>(`/admin/ai/providers/${key}/test`, { method: 'POST' }),
    onSuccess: (result) => store(result.provider),
  })
}

export function useAdminAiSettings() {
  return useQuery({ queryKey: adminAiKeys.settings, queryFn: () => apiRequest<AdminAiSettings>('/admin/ai/settings') })
}

export function useSaveAdminAiSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AdminAiSettingsInput) => apiRequest<AdminAiSettings>('/admin/ai/settings', { method: 'PUT', body: input }),
    onSuccess: (settings) => {
      queryClient.setQueryData(adminAiKeys.settings, settings)
      // Effective user limits follow the platform defaults.
      void queryClient.invalidateQueries({ queryKey: adminAiKeys.users })
    },
  })
}

/** from / to (YYYY-MM-DD); the server defaults to the last 30 days. */
export function useAdminAiUsage(range: { from: string; to: string }) {
  return useQuery({
    queryKey: adminAiKeys.usage(range),
    queryFn: () => apiRequest<AdminAiUsage>(`/admin/ai/usage${queryString(range)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminAiUsers(params: ListParams) {
  return useQuery({
    queryKey: adminAiKeys.userList(params),
    queryFn: () => apiRequest<Paginated<AdminAiUserUsage>>(`/admin/ai/usage/users${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

/** Per-user overrides; null = platform default. */
export function useSaveAdminAiUserLimits(uuid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AdminAiLimits) => apiRequest<AdminAiUserUsage>(`/admin/ai/users/${uuid}/limits`, { method: 'PUT', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminAiKeys.users }),
  })
}

// ── Legal reference library (Phase 10) ───────────────────────────────────

/** search, kind (act | judgment), text_status, status, origin, publication, category (or `none`), page. */
export function useAdminLibrary(params: ListParams) {
  return useQuery({
    queryKey: adminAiKeys.libraryList(params),
    queryFn: () => apiRequest<Paginated<AiLibrarySummary & AdminLibraryWorkflowFields>>(`/admin/ai/library${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminLibraryEntry(uuid: string) {
  return useQuery({
    queryKey: adminAiKeys.libraryEntry(uuid),
    queryFn: () => apiRequest<AiLibraryEntry & AdminLibraryWorkflowFields>(`/admin/ai/library/${uuid}`),
    enabled: uuid !== '',
  })
}

/** After an import or a delete: admin lists, and the counts and entries advocates see. */
function useInvalidateLibrary() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: adminAiKeys.library }),
      queryClient.invalidateQueries({ queryKey: ['ai', 'library'] }),
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] }),
    ])
}

/** A `.json` file (multipart) or the parsed JSON (one source or `{sources: [...]}`). */
export function useImportLibrary() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: (input: File | object) => {
      if (input instanceof File) {
        const form = new FormData()
        form.append('file', input)
        return apiRequest<AdminLibraryImportResult>('/admin/ai/library', { method: 'POST', body: form })
      }
      return apiRequest<AdminLibraryImportResult>('/admin/ai/library', { method: 'POST', body: input })
    },
    onSuccess: () => invalidate(),
  })
}

/** How often the page looks again while an import is running. */
const RUN_POLL_MS = 3000

/** Counts of what is really in the library, the search index and the run in progress (if any). */
export function useAdminLibraryOverview() {
  return useQuery({
    queryKey: adminAiKeys.libraryOverview,
    queryFn: () => apiRequest<AdminLibraryOverview>('/admin/ai/library/overview'),
    refetchInterval: (query) => (query.state.data?.active_run ? RUN_POLL_MS : false),
    // A long import is usually left running in another tab: keep the progress current there too.
    refetchIntervalInBackground: true,
  })
}

/** Import history, newest first; `live` keeps it fresh while a run is in progress. */
export function useAdminLibraryRuns(page: number, live: boolean) {
  return useQuery({
    queryKey: adminAiKeys.libraryRuns(page),
    queryFn: () => apiRequest<Paginated<AdminLibraryRun>>(`/admin/ai/library/imports${queryString({ page, per_page: 8 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: live ? RUN_POLL_MS : false,
    refetchIntervalInBackground: true,
  })
}

export function useAdminLibraryImportOptions(enabled: boolean) {
  return useQuery({
    queryKey: adminAiKeys.libraryOptions,
    queryFn: () => apiRequest<AdminLibraryImportOptions>('/admin/ai/library/import-options'),
    staleTime: Infinity,
    enabled,
  })
}

/** Benches of a High Court that have files for a year (read from the open dataset). */
export function useAdminLibraryBenches(year: number, court: string, enabled: boolean) {
  return useQuery({
    queryKey: adminAiKeys.libraryBenches(year, court),
    queryFn: () => apiRequest<{ benches: string[] }>(`/admin/ai/library/import-options/benches${queryString({ year, court })}`),
    staleTime: 5 * 60 * 1000,
    retry: false,
    enabled: enabled && court !== '' && Number.isInteger(year),
  })
}

/** Adds the official act links (facts and links only, never text). */
export function useAddActCatalogue() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: () => apiRequest<AdminLibraryImportResult>('/admin/ai/library/catalogue', { method: 'POST' }),
    onSuccess: () => invalidate(),
  })
}

/** Queues a judgment import, an update check or a rebuild of the search index. */
export function useStartLibraryRun() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: (input: AdminLibraryJudgmentImport | 'check-updates' | 'reindex') =>
      typeof input === 'string'
        ? apiRequest<AdminLibraryRun>(`/admin/ai/library/${input}`, { method: 'POST' })
        : apiRequest<AdminLibraryRun>('/admin/ai/library/imports', { method: 'POST', body: input }),
    onSettled: () => invalidate(),
  })
}

export function useDeleteLibraryEntry() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/admin/ai/library/${uuid}`, { method: 'DELETE' }),
    onSuccess: (_data, uuid) => {
      queryClient.removeQueries({ queryKey: adminAiKeys.libraryEntry(uuid) })
      void invalidate()
    },
  })
}

// ── Phase 16: publication workflow, details, categories and the import preview ──

export function useAdminLibraryCategories() {
  return useQuery({
    queryKey: [...adminAiKeys.library, 'categories'],
    queryFn: () => apiRequest<AdminLibraryCategories>('/admin/ai/library/categories'),
    retry: false,
    staleTime: 60_000,
  })
}

/** Publish / archive (`legal.approve`) and Hindi title, summary and category (`legal.edit`). */
export function useLibraryWorkflow(uuid: string) {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateLibrary()
  const done = () => void invalidate()
  return {
    publish: useMutation({ mutationFn: () => apiRequest<unknown>(`/admin/ai/library/${uuid}/publish`, { method: 'POST' }), onSuccess: done }),
    archive: useMutation({ mutationFn: (reason: string) => apiRequest<unknown>(`/admin/ai/library/${uuid}/archive`, { method: 'POST', body: { reason } }), onSuccess: done }),
    details: useMutation({
      mutationFn: (input: { title_hi?: string | null; summary_hi?: string | null; category?: string | null }) =>
        apiRequest<AiLibraryEntry & AdminLibraryWorkflowFields>(`/admin/ai/library/${uuid}/details`, { method: 'PATCH', body: input }),
      onSuccess: (entry) => {
        queryClient.setQueryData(adminAiKeys.libraryEntry(uuid), entry)
        done()
      },
    }),
  }
}

/** Checks an import file row by row without writing anything (a `.json` file, multipart). */
export function usePreviewLibraryImport() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return apiRequest<AdminLibraryPreview>('/admin/ai/library/import-previews', { method: 'POST', body: form })
    },
  })
}

/** Writes the previewed new and changed rows (asks for the password again when the admin session needs it). */
export function useCommitLibraryImport() {
  const invalidate = useInvalidateLibrary()
  return useMutation({
    mutationFn: ({ preview, publish }: { preview: string; publish?: boolean }) =>
      apiRequest<AdminLibraryCommitResult>(`/admin/ai/library/import-previews/${preview}/commit`, { method: 'POST', body: publish === undefined ? {} : { publish } }),
    onSuccess: () => void invalidate(),
  })
}
