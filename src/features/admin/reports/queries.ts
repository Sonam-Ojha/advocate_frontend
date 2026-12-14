import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryString } from '@/features/admin/queries'
import type { AdminAccount } from '@/features/admin/types'
import type { Paginated } from '@/features/practice/types'
import { apiBlob, apiRequest, saveBlob } from '@/lib/api/client'
import type { ReportRun, ReportSchedule, ReportTypesPayload } from './types'

/**
 * Query keys of the scheduled reports page (`['admin-console', 'reports', …]`): writes go through `useAdminWrite`, which
 * invalidates `['admin-console']`.
 */
export const reportKeys = {
  all: ['admin-console', 'reports'] as const,
  types: ['admin-console', 'reports', 'types'] as const,
  schedules: (filters: object) => ['admin-console', 'reports', 'schedules', filters] as const,
  schedule: (uuid: string) => ['admin-console', 'reports', 'schedule', uuid] as const,
  runs: (filters: object) => ['admin-console', 'reports', 'runs', filters] as const,
  recipients: ['admin-console', 'reports', 'recipients'] as const,
}

export function useReportTypes() {
  return useQuery({ queryKey: reportKeys.types, queryFn: () => apiRequest<ReportTypesPayload>('/admin/reports/types') })
}

export function useReportSchedules(filters: { status?: string; type?: string; page?: number }) {
  const status = filters.status === 'current' ? undefined : filters.status
  return useQuery({
    queryKey: reportKeys.schedules(filters),
    queryFn: () => apiRequest<Paginated<ReportSchedule>>(`/admin/reports/schedules${queryString({ ...filters, status, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  })
}

/** One schedule with its recipients (uuid, name, `allowed` now). */
export function useReportSchedule(uuid: string | null) {
  return useQuery({
    queryKey: reportKeys.schedule(uuid ?? ''),
    queryFn: () => apiRequest<ReportSchedule>(`/admin/reports/schedules/${uuid}`),
    enabled: Boolean(uuid),
  })
}

/** Run history (`GET /admin/reports/runs?schedule=&status=`). Queued and running reports are polled through the query. */
export function useReportRuns(filters: { schedule?: string; status?: string; page?: number }) {
  return useQuery({
    queryKey: reportKeys.runs(filters),
    queryFn: () => apiRequest<Paginated<ReportRun>>(`/admin/reports/runs${queryString({ ...filters, per_page: 20 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.items.some((run) => run.status === 'queued' || run.status === 'running') ? 10_000 : false),
  })
}

/**
 * Admins who may be chosen as recipients: the console's admins list (`admins.view`), active accounts only. Recipients are user
 * uuids; the server checks each one again at delivery and skips anyone without the permissions.
 */
export function useRecipientCandidates(enabled: boolean) {
  return useQuery({
    queryKey: reportKeys.recipients,
    queryFn: () => apiRequest<Paginated<AdminAccount>>(`/admin/admins${queryString({ status: 'active', per_page: 50 })}`),
    enabled,
  })
}

/** Downloads a generated report (`reports.view` + the type's permission + re-auth: `apiBlob` asks for the password again). */
export async function downloadReportRun(run: ReportRun): Promise<void> {
  const name = `${run.schedule?.type ?? 'report'}-${run.period_start}-${run.period_end}.${run.format}`
  saveBlob(await apiBlob(`/admin/reports/runs/${run.uuid}/download`), name)
}
