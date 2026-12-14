import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { usePublicConfig } from '@/features/system/queries'
import { apiBlob, apiRequest } from '@/lib/api/client'
import type {
  DocumentActivity,
  DocumentDetail,
  DocumentFolder,
  DocumentInput,
  DocumentItem,
  DocumentPage,
  DocumentsConfig,
  DocumentTextResult,
  DocumentVersion,
  ScanPage,
} from './types'

/** Document queries live under ['practice', …] so every practice write refreshes them too. */
export const documentKeys = {
  all: ['practice', 'documents'] as const,
  list: (params: ListParams) => ['practice', 'documents', 'list', params] as const,
  detail: (uuid: string) => ['practice', 'documents', 'detail', uuid] as const,
  activity: (uuid: string, page: number) => ['practice', 'documents', 'activity', uuid, page] as const,
  text: (uuid: string, version: string) => ['practice', 'documents', 'text', uuid, version] as const,
  folders: (caseUuid: string) => ['practice', 'documents', 'folders', caseUuid] as const,
  tags: ['practice', 'documents', 'tags'] as const,
  file: (path: string) => ['practice', 'documents', 'file', path] as const,
}

/** Limits from GET /config, with the server defaults while it loads. */
export const DEFAULT_DOCUMENTS_CONFIG: DocumentsConfig = {
  max_upload_mb: 25,
  max_files_per_upload: 10,
  scan_max_pages: 30,
  scan_max_page_mb: 15,
  allowed_extensions: ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'txt'],
  ocr_enabled: true,
  ocr_languages: ['eng', 'hin'],
}

export function useDocumentsConfig(): DocumentsConfig {
  const config = usePublicConfig().data
  const documents = config?.documents ?? DEFAULT_DOCUMENTS_CONFIG
  // Phase 19 (D6): the documents upload limit set in the console (`app.uploads.documents`) wins when the server sends it.
  const mb = config?.app?.uploads?.documents
  return typeof mb === 'number' && mb > 0 && mb !== documents.max_upload_mb ? { ...documents, max_upload_mb: mb } : documents
}

function useInvalidateDocuments() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ])
}

// ── Advocate ──────────────────────────────────────────────────────────────

export function useDocuments(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: documentKeys.list(params),
    queryFn: () => apiRequest<DocumentPage>(`/documents${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useDocument(uuid: string) {
  return useQuery({
    queryKey: documentKeys.detail(uuid),
    queryFn: () => apiRequest<DocumentDetail>(`/documents/${uuid}`),
    enabled: uuid !== '',
    // While text is being read, check again every few seconds.
    refetchInterval: (query) => {
      const status = query.state.data?.document.text?.status
      return status === 'pending' || status === 'processing' ? 4000 : false
    },
  })
}

export function useDocumentActivity(uuid: string, page: number) {
  return useQuery({
    queryKey: documentKeys.activity(uuid, page),
    queryFn: () => apiRequest<Paginated<DocumentActivity>>(`/documents/${uuid}/activity${queryString({ page, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

export function useDocumentText(uuid: string, version: string, enabled: boolean) {
  return useQuery({
    queryKey: documentKeys.text(uuid, version),
    queryFn: () => apiRequest<DocumentTextResult>(`/documents/${uuid}/text${queryString({ version })}`),
    enabled,
  })
}

export function useFolders(caseUuid: string) {
  return useQuery({
    queryKey: documentKeys.folders(caseUuid),
    queryFn: () => apiRequest<DocumentFolder[]>(`/cases/${caseUuid}/document-folders`),
    enabled: caseUuid !== '',
  })
}

export function useDocumentTags() {
  return useQuery({ queryKey: documentKeys.tags, queryFn: () => apiRequest<string[]>('/document-tags'), staleTime: 60_000 })
}

export interface UploadInput extends DocumentInput {
  files: File[]
}

function appendCommon(form: FormData, input: DocumentInput) {
  if (input.title) form.append('title', input.title)
  if (input.description) form.append('description', input.description)
  if (input.category) form.append('category', input.category)
  if (input.folder) form.append('folder', input.folder)
  if (input.access_level) form.append('access_level', input.access_level)
  for (const tag of input.tags ?? []) form.append('tags[]', tag)
}

/** Multipart form for POST /cases/{case}/documents (one document per file). */
export function uploadForm(input: UploadInput): FormData {
  const form = new FormData()
  for (const file of input.files) form.append('files[]', file)
  appendCommon(form, input)
  return form
}

export interface ScanInput extends DocumentInput {
  pages: ScanPage[]
  format: 'pdf' | 'image'
}

/** Multipart form for POST /cases/{case}/documents/scan (pages in order, with rotation and crop). */
export function scanForm(input: ScanInput): FormData {
  const form = new FormData()
  input.pages.forEach((page, index) => {
    form.append('pages[]', page.file)
    form.append(`rotations[${index}]`, String(page.rotation))
    if (page.crop) {
      for (const key of ['x', 'y', 'width', 'height'] as const) form.append(`crops[${index}][${key}]`, page.crop[key].toFixed(4))
    }
  })
  form.append('format', input.format)
  appendCommon(form, input)
  return form
}

export function useUploadDocuments(caseUuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (input: UploadInput) =>
      apiRequest<{ items: DocumentItem[] }>(`/cases/${caseUuid}/documents`, { method: 'POST', body: uploadForm(input) }),
    onSuccess: () => invalidate(),
  })
}

export function useScanDocument(caseUuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (input: ScanInput) => apiRequest<DocumentDetail>(`/cases/${caseUuid}/documents/scan`, { method: 'POST', body: scanForm(input) }),
    onSuccess: () => invalidate(),
  })
}

export function useUpdateDocument(uuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (input: DocumentInput) => apiRequest<DocumentDetail>(`/documents/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidate(),
  })
}

export function useDocumentArchive(uuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (archive: boolean) => apiRequest<DocumentDetail>(`/documents/${uuid}/${archive ? 'archive' : 'restore'}`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  })
}

export function useShareDocument(uuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (clients: string[]) => apiRequest<DocumentDetail>(`/documents/${uuid}/shares`, { method: 'PUT', body: { clients } }),
    onSuccess: () => invalidate(),
  })
}

export function useRetryText(uuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: () => apiRequest<DocumentDetail>(`/documents/${uuid}/text/retry`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  })
}

export function useAddVersion(uuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return apiRequest<DocumentVersion>(`/documents/${uuid}/versions`, { method: 'POST', body: form })
    },
    onSuccess: () => invalidate(),
  })
}

export function useRestoreVersion(uuid: string) {
  const invalidate = useInvalidateDocuments()
  return useMutation({
    mutationFn: (version: string) => apiRequest<DocumentVersion>(`/documents/${uuid}/versions/${version}/restore`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  })
}

export function useFolderMutations(caseUuid: string) {
  const invalidate = useInvalidateDocuments()
  const base = `/cases/${caseUuid}/document-folders`
  const create = useMutation({
    mutationFn: (name: string) => apiRequest<DocumentFolder>(base, { method: 'POST', body: { name } }),
    onSuccess: () => invalidate(),
  })
  const rename = useMutation({
    mutationFn: ({ uuid, name }: { uuid: string; name: string }) => apiRequest<DocumentFolder>(`${base}/${uuid}`, { method: 'PATCH', body: { name } }),
    onSuccess: () => invalidate(),
  })
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`${base}/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  })
  return { create, rename, remove }
}

/**
 * A protected file (preview) as a blob. Cached briefly per path so switching
 * tabs does not download it again; never stored outside memory.
 */
export function useDocumentFile(path: string | null) {
  return useQuery({
    queryKey: documentKeys.file(path ?? ''),
    queryFn: () => apiBlob(path ?? ''),
    enabled: path !== null,
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
  })
}
