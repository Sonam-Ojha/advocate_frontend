import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiEnvelope, apiRequest, saveBlob } from '@/lib/api/client'
import type {
  AdvocateCard,
  AdvocateDetail,
  AdvocateSearchParams,
  Connection,
  ConnectionBox,
  ConnectionCounts,
  NetworkOverview,
  NetworkProfileInput,
  OwnNetworkProfile,
  Referral,
  ReferralBox,
  ReferralDashboard,
  ReferralDetail,
  ReferralFile,
  ReferralInput,
  ReferralStatus,
} from './types'

/**
 * The network is account-level (not practice data): everything lives under ['network', …].
 * A referral can be linked to a case, so its writes also refresh ['practice'] (the case timeline).
 */
export const networkKeys = {
  all: ['network'] as const,
  overview: ['network', 'overview'] as const,
  profile: ['network', 'profile'] as const,
  search: (params: AdvocateSearchParams) => ['network', 'advocates', params] as const,
  advocate: (uuid: string) => ['network', 'advocate', uuid] as const,
  photo: (uuid: string, version: string | null) => ['network', 'photo', uuid, version] as const,
  connections: (box: ConnectionBox, page: number) => ['network', 'connections', box, page] as const,
  referrals: (params: ListParams) => ['network', 'referrals', params] as const,
  referral: (uuid: string) => ['network', 'referral', uuid] as const,
}

function useInvalidateNetwork(withPractice = false) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: networkKeys.all }),
      ...(withPractice
        ? [queryClient.invalidateQueries({ queryKey: ['practice'] }), queryClient.invalidateQueries({ queryKey: dashboardKeys.all })]
        : []),
    ])
}

export function useNetworkOverview(enabled = true) {
  return useQuery({ queryKey: networkKeys.overview, queryFn: () => apiRequest<NetworkOverview>('/network'), enabled })
}

// ── Own profile ───────────────────────────────────────────────────────────

export function useOwnNetworkProfile() {
  return useQuery({ queryKey: networkKeys.profile, queryFn: () => apiRequest<OwnNetworkProfile>('/network/profile') })
}

export function useSaveNetworkProfile() {
  const invalidate = useInvalidateNetwork()
  return useMutation({
    mutationFn: (input: NetworkProfileInput) => apiEnvelope<OwnNetworkProfile>('/network/profile', { method: 'PATCH', body: input }),
    onSuccess: invalidate,
  })
}

export function useProfilePhoto() {
  const invalidate = useInvalidateNetwork()
  const upload = useMutation({
    mutationFn: (photo: File) => {
      const form = new FormData()
      form.append('photo', photo)
      return apiRequest<OwnNetworkProfile>('/network/profile/photo', { method: 'POST', body: form })
    },
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: () => apiRequest<OwnNetworkProfile>('/network/profile/photo', { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { upload, remove }
}

// ── Directory ─────────────────────────────────────────────────────────────

export function useAdvocateSearch(params: AdvocateSearchParams, enabled = true) {
  const { verified, connected, ...rest } = params
  const list: ListParams = { ...rest, verified: verified ? 1 : undefined, connected: connected ? 1 : undefined }
  return useQuery({
    queryKey: networkKeys.search(params),
    queryFn: () => apiRequest<Paginated<AdvocateCard>>(`/network/advocates${queryString(list)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useAdvocate(uuid: string) {
  return useQuery({
    queryKey: networkKeys.advocate(uuid),
    queryFn: () => apiRequest<AdvocateDetail>(`/network/advocates/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  })
}

/** The protected profile photo as a blob (shown through an object URL); only asked for when the advocate has one. */
export function useAdvocatePhoto(advocate: Pick<AdvocateCard, 'uuid' | 'has_photo' | 'photo_version'> | null | undefined) {
  return useQuery({
    queryKey: networkKeys.photo(advocate?.uuid ?? '', advocate?.photo_version ?? null),
    queryFn: () => apiBlob(`/network/advocates/${advocate?.uuid}/photo`),
    enabled: Boolean(advocate?.has_photo),
    staleTime: 5 * 60_000,
    gcTime: 5 * 60_000,
    retry: false,
  })
}

// ── Connections ───────────────────────────────────────────────────────────

export function useConnections(box: ConnectionBox, page: number) {
  return useQuery({
    queryKey: networkKeys.connections(box, page),
    queryFn: () => apiRequest<Paginated<Connection> & { counts: ConnectionCounts }>(`/network/connections${queryString({ box, page })}`),
    placeholderData: keepPreviousData,
  })
}

export function useConnectionActions() {
  const invalidate = useInvalidateNetwork()
  const request = useMutation({
    mutationFn: (input: { advocate: string; message?: string | null }) =>
      apiEnvelope<Connection>('/network/connections', { method: 'POST', body: input }),
    onSuccess: invalidate,
  })
  const accept = useMutation({
    mutationFn: (uuid: string) => apiEnvelope<Connection>(`/network/connections/${uuid}/accept`, { method: 'POST' }),
    onSuccess: invalidate,
  })
  const reject = useMutation({
    mutationFn: (uuid: string) => apiEnvelope<Connection>(`/network/connections/${uuid}/reject`, { method: 'POST' }),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: (uuid: string) => apiEnvelope<null>(`/network/connections/${uuid}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  return { request, accept, reject, remove }
}

// ── Referrals ─────────────────────────────────────────────────────────────

export function useReferrals(params: { box: ReferralBox; status?: ReferralStatus | ''; page?: number }) {
  return useQuery({
    queryKey: networkKeys.referrals(params),
    queryFn: () => apiRequest<Paginated<Referral> & { dashboard: ReferralDashboard }>(`/referrals${queryString(params)}`),
    placeholderData: keepPreviousData,
  })
}

export function useReferral(uuid: string) {
  return useQuery({
    queryKey: networkKeys.referral(uuid),
    queryFn: () => apiRequest<ReferralDetail>(`/referrals/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  })
}

/** The referral as multipart data: uploads go with it, so nothing is shared before consent is recorded. */
export function referralForm(input: ReferralInput, files: File[]): FormData {
  const form = new FormData()
  form.append('advocate', input.advocate)
  form.append('title', input.title)
  form.append('case_type', input.case_type)
  form.append('description', input.description)
  form.append('consent_confirmed', input.consent_confirmed ? '1' : '0')
  if (input.case_reference) form.append('case_reference', input.case_reference)
  if (input.court) form.append('court', input.court)
  if (input.consent_note) form.append('consent_note', input.consent_note)
  if (input.case) form.append('case', input.case)
  for (const document of input.documents ?? []) form.append('documents[]', document)
  for (const file of files) form.append('files[]', file)
  return form
}

export function useSendReferral() {
  const invalidate = useInvalidateNetwork(true)
  return useMutation({
    mutationFn: ({ input, files }: { input: ReferralInput; files: File[] }) =>
      apiRequest<ReferralDetail>('/referrals', { method: 'POST', body: referralForm(input, files) }),
    onSuccess: invalidate,
  })
}

export function useReferralActions(uuid: string) {
  const invalidate = useInvalidateNetwork(true)
  const post = (action: string) => (note?: string | null) =>
    apiEnvelope<ReferralDetail>(`/referrals/${uuid}/${action}`, { method: 'POST', body: note ? { note } : {} })
  const accept = useMutation({ mutationFn: post('accept'), onSuccess: invalidate })
  const reject = useMutation({ mutationFn: post('reject'), onSuccess: invalidate })
  const withdraw = useMutation({ mutationFn: () => post('withdraw')(), onSuccess: invalidate })
  const complete = useMutation({ mutationFn: () => post('complete')(), onSuccess: invalidate })
  const addFile = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return apiRequest<ReferralFile>(`/referrals/${uuid}/files`, { method: 'POST', body: form })
    },
    onSuccess: invalidate,
  })
  const removeFile = useMutation({
    mutationFn: (file: string) => apiRequest<null>(`/referrals/${uuid}/files/${file}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
  /** Downloads through the API (authorised and audited there); never a direct link. */
  const download = useMutation({
    mutationFn: async (file: ReferralFile) => saveBlob(await apiBlob(`/referrals/${uuid}/files/${file.uuid}`), `${file.title}.${file.extension}`),
    onSuccess: () => invalidate(),
  })
  return { accept, reject, withdraw, complete, addFile, removeFile, download }
}
