import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import type {
  CaseHearings,
  Hearing,
  HearingInput,
  HearingRange,
  OutcomeInput,
  Reminder,
  ReminderSettingsData,
  ReminderSettingsValues,
} from './types'

/** Hearing queries live under ['practice', …] so every practice write refreshes them too. */
export const hearingKeys = {
  all: ['practice', 'hearings'] as const,
  range: (from: string, to: string) => ['practice', 'hearings', 'range', from, to] as const,
  list: (params: ListParams) => ['practice', 'hearings', 'list', params] as const,
  forCase: (caseUuid: string) => ['practice', 'hearings', 'case', caseUuid] as const,
  detail: (uuid: string) => ['practice', 'hearings', 'detail', uuid] as const,
  reminders: (uuid: string) => ['practice', 'hearings', 'reminders', uuid] as const,
  settings: ['practice', 'hearings', 'reminder-settings'] as const,
}

/** After any write: refresh practice data (cases, hearings, timelines) and the dashboards. */
function useInvalidateHearings() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ])
}

// ── Advocate ──────────────────────────────────────────────────────────────

/** Calendar: every hearing (any status) between two dates (at most 62 days). */
export function useHearingRange(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: hearingKeys.range(from, to),
    queryFn: () => apiRequest<HearingRange>(`/hearings${queryString({ from, to })}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** List: scope=upcoming|overdue|past|all, q, case, status, page. */
export function useHearingList(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: hearingKeys.list(params),
    queryFn: () => apiRequest<Paginated<Hearing>>(`/hearings${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useCaseHearings(caseUuid: string) {
  return useQuery({
    queryKey: hearingKeys.forCase(caseUuid),
    queryFn: () => apiRequest<CaseHearings>(`/cases/${caseUuid}/hearings`),
    enabled: caseUuid !== '',
  })
}

export function useHearing(uuid: string) {
  return useQuery({
    queryKey: hearingKeys.detail(uuid),
    queryFn: () => apiRequest<{ hearing: Hearing }>(`/hearings/${uuid}`),
    enabled: uuid !== '',
  })
}

/** Schedule (POST /cases/{case}/hearings) or edit (PATCH /hearings/{uuid}). */
export function useSaveHearing(target: { caseUuid: string } | { uuid: string }) {
  const invalidate = useInvalidateHearings()
  return useMutation({
    mutationFn: (input: Partial<HearingInput>) =>
      'uuid' in target
        ? apiRequest<{ hearing: Hearing }>(`/hearings/${target.uuid}`, { method: 'PATCH', body: input })
        : apiRequest<{ hearing: Hearing }>(`/cases/${target.caseUuid}/hearings`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  })
}

export function useRecordOutcome(uuid: string) {
  const invalidate = useInvalidateHearings()
  return useMutation({
    mutationFn: (input: OutcomeInput) => apiRequest<{ hearing: Hearing }>(`/hearings/${uuid}/outcome`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  })
}

export function useHearingReminders(uuid: string) {
  return useQuery({
    queryKey: hearingKeys.reminders(uuid),
    queryFn: () => apiRequest<{ items: Reminder[] }>(`/hearings/${uuid}/reminders`),
    enabled: uuid !== '',
  })
}

// ── Reminder settings (practice) ──────────────────────────────────────────

export function useReminderSettings() {
  return useQuery({
    queryKey: hearingKeys.settings,
    queryFn: () => apiRequest<ReminderSettingsData>('/reminder-settings'),
  })
}

export function useReminderSettingsMutations() {
  const queryClient = useQueryClient()
  const onSuccess = (data: ReminderSettingsData) => {
    queryClient.setQueryData(hearingKeys.settings, data)
    // Upcoming reminders are re-planned on the server.
    void queryClient.invalidateQueries({ queryKey: ['practice', 'hearings', 'reminders'] })
  }
  const save = useMutation({
    mutationFn: (input: ReminderSettingsValues) => apiRequest<ReminderSettingsData>('/reminder-settings', { method: 'PUT', body: input }),
    onSuccess,
  })
  const reset = useMutation({
    mutationFn: () => apiRequest<ReminderSettingsData>('/reminder-settings', { method: 'DELETE' }),
    onSuccess,
  })
  return { save, reset }
}

// ── Client portal ─────────────────────────────────────────────────────────
