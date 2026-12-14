import { useInfiniteQuery, useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import type {
  AuditEntry,
  Chamber,
  ChamberDashboard,
  ChamberInput,
  ChamberInvitation,
  ChamberMember,
  ChamberRoles,
  InvitationInput,
  MemberActivityPage,
  MyChamberInvitations,
  Practice,
  PracticeList,
  PracticeMember,
} from './types'

/** The user's practices (not tied to the selected practice, so kept apart from ['practice']). */
export const practiceListKey = ['practices'] as const

/** Chamber queries take the chamber from the URL (the X-Practice header is ignored there). */
export const chamberKeys = {
  all: ['chambers'] as const,
  inbox: ['chambers', 'inbox'] as const,
  detail: (uuid: string) => ['chambers', uuid] as const,
  members: (uuid: string) => ['chambers', uuid, 'members'] as const,
  roles: (uuid: string) => ['chambers', uuid, 'roles'] as const,
  invitations: (uuid: string, status: string) => ['chambers', uuid, 'invitations', status] as const,
  dashboard: (uuid: string) => ['chambers', uuid, 'dashboard'] as const,
  audit: (uuid: string, params: ListParams) => ['chambers', uuid, 'audit', params] as const,
  activity: (uuid: string, user: string) => ['chambers', uuid, 'activity', user] as const,
}

export function usePractices(enabled = true) {
  return useQuery({
    queryKey: practiceListKey,
    queryFn: () => apiRequest<PracticeList>('/practices'),
    staleTime: 5 * 60_000,
    enabled,
  })
}

/** After a chamber write: the chamber, its lists, my practices and the dashboards. */
function useInvalidateChambers() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chamberKeys.all }),
      queryClient.invalidateQueries({ queryKey: practiceListKey }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ])
}

// ── Chamber ───────────────────────────────────────────────────────────────

export function useChamber(uuid: string) {
  return useQuery({
    queryKey: chamberKeys.detail(uuid),
    queryFn: () => apiRequest<{ chamber: Chamber }>(`/chambers/${uuid}`),
    enabled: uuid !== '',
  })
}

export function useSaveChamber(uuid?: string) {
  const invalidate = useInvalidateChambers()
  return useMutation({
    mutationFn: (input: Partial<ChamberInput>) =>
      apiRequest<{ chamber: Chamber }>(uuid ? `/chambers/${uuid}` : '/chambers', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => invalidate(),
  })
}

export function useLeaveChamber(uuid: string) {
  const invalidate = useInvalidateChambers()
  return useMutation({
    mutationFn: () => apiRequest<unknown>(`/chambers/${uuid}/leave`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  })
}

// ── Members ───────────────────────────────────────────────────────────────

export function useChamberMembers(uuid: string) {
  return useQuery({
    queryKey: chamberKeys.members(uuid),
    queryFn: () => apiRequest<{ items: ChamberMember[] }>(`/chambers/${uuid}/members`),
    enabled: uuid !== '',
  })
}

export function useUpdateMember(chamberUuid: string) {
  const invalidate = useInvalidateChambers()
  return useMutation({
    mutationFn: ({ user, ...input }: { user: string; role?: string; permissions?: string[] | null }) =>
      apiRequest<{ member: ChamberMember }>(`/chambers/${chamberUuid}/members/${user}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidate(),
  })
}

export interface ReassignedCounts {
  cases: number
  clients: number
  hearings: number
  tasks: number
}

export function useRemoveMember(chamberUuid: string) {
  const invalidate = useInvalidateChambers()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ user, reassign_to }: { user: string; reassign_to: string | null }) =>
      apiRequest<{ reassigned: ReassignedCounts }>(`/chambers/${chamberUuid}/members/${user}`, {
        method: 'DELETE',
        body: reassign_to ? { reassign_to } : {},
      }),
    onSuccess: () => Promise.all([invalidate(), queryClient.invalidateQueries({ queryKey: ['practice'] })]),
  })
}

export function useMemberActivity(chamberUuid: string, user: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: chamberKeys.activity(chamberUuid, user),
    queryFn: ({ pageParam }) =>
      apiRequest<MemberActivityPage>(`/chambers/${chamberUuid}/members/${user}/activity${queryString({ before: pageParam ?? undefined })}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_before,
    enabled: enabled && chamberUuid !== '' && user !== '',
  })
}

// ── Roles ─────────────────────────────────────────────────────────────────

export function useChamberRoles(uuid: string, enabled = true) {
  return useQuery({
    queryKey: chamberKeys.roles(uuid),
    queryFn: () => apiRequest<ChamberRoles>(`/chambers/${uuid}/roles`),
    enabled: enabled && uuid !== '',
  })
}

export function useRoleMutations(chamberUuid: string) {
  const invalidate = useInvalidateChambers()
  const save = useMutation({
    mutationFn: ({ role, permissions }: { role: string; permissions: string[] }) =>
      apiRequest<unknown>(`/chambers/${chamberUuid}/roles/${role}`, { method: 'PUT', body: { permissions } }),
    onSuccess: () => invalidate(),
  })
  const reset = useMutation({
    mutationFn: (role: string) => apiRequest<unknown>(`/chambers/${chamberUuid}/roles/${role}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  })
  return { save, reset }
}

// ── Invitations (chamber side) ────────────────────────────────────────────

export function useChamberInvitations(uuid: string, status: 'pending' | 'all', enabled = true) {
  return useQuery({
    queryKey: chamberKeys.invitations(uuid, status),
    queryFn: () => apiRequest<{ items: ChamberInvitation[] }>(`/chambers/${uuid}/invitations${queryString({ status })}`),
    enabled: enabled && uuid !== '',
  })
}

export function useInviteMember(chamberUuid: string) {
  const invalidate = useInvalidateChambers()
  return useMutation({
    mutationFn: (input: InvitationInput) =>
      apiRequest<{ invitation: ChamberInvitation }>(`/chambers/${chamberUuid}/invitations`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  })
}

export function useCancelInvitation(chamberUuid: string) {
  const invalidate = useInvalidateChambers()
  return useMutation({
    mutationFn: (invitation: string) => apiRequest<unknown>(`/chambers/${chamberUuid}/invitations/${invitation}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  })
}

// ── Invitations (invitee side) ────────────────────────────────────────────

export function useMyChamberInvitations(enabled = true) {
  return useQuery({
    queryKey: chamberKeys.inbox,
    queryFn: () => apiRequest<MyChamberInvitations>('/chamber-invitations'),
    enabled,
  })
}

/** Accept or reject an invitation addressed to me. */
export function useRespondToInvitation() {
  const invalidate = useInvalidateChambers()
  return useMutation({
    mutationFn: ({ uuid, accept }: { uuid: string; accept: boolean }) =>
      apiRequest<{ practice?: Practice; invitation?: ChamberInvitation }>(`/chamber-invitations/${uuid}/${accept ? 'accept' : 'reject'}`, {
        method: 'POST',
      }),
    onSuccess: () => invalidate(),
  })
}

// ── Statistics and audit ──────────────────────────────────────────────────

export function useChamberDashboard(uuid: string, enabled = true) {
  return useQuery({
    queryKey: chamberKeys.dashboard(uuid),
    queryFn: () => apiRequest<ChamberDashboard>(`/chambers/${uuid}/dashboard`),
    enabled: enabled && uuid !== '',
  })
}

/** type, member, page → 25 per page, newest first. */
export function useChamberAudit(uuid: string, params: ListParams, enabled = true) {
  return useQuery({
    queryKey: chamberKeys.audit(uuid, params),
    queryFn: () => apiRequest<Paginated<AuditEntry>>(`/chambers/${uuid}/audit${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled: enabled && uuid !== '',
  })
}

// ── Assignment (selected practice) ────────────────────────────────────────

/** GET /practice/members: everyone for callers with work.assign, otherwise only me. */
export const practiceMembersKey = ['practice', 'tasks', 'members'] as const

export function usePracticeMembers(enabled = true) {
  return useQuery({
    queryKey: practiceMembersKey,
    queryFn: () => apiRequest<{ items: PracticeMember[] }>('/practice/members'),
    staleTime: 5 * 60_000,
    enabled,
  })
}

function useInvalidateAssignment() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      queryClient.invalidateQueries({ queryKey: chamberKeys.all }),
    ])
}

export function useAssignCase(caseUuid: string) {
  const invalidate = useInvalidateAssignment()
  return useMutation({
    mutationFn: (input: { advocate_id: string; team: string[] }) =>
      apiRequest<unknown>(`/cases/${caseUuid}/assignment`, { method: 'PUT', body: input }),
    onSuccess: () => invalidate(),
  })
}

export function useAssignClient(clientUuid: string) {
  const invalidate = useInvalidateAssignment()
  return useMutation({
    mutationFn: (input: { advocate_id: string }) => apiRequest<unknown>(`/clients/${clientUuid}/assignment`, { method: 'PUT', body: input }),
    onSuccess: () => invalidate(),
  })
}
