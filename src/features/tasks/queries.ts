import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dashboardKeys } from '@/features/dashboard/queries'
import { queryString, type ListParams } from '@/features/practice/queries'
import type { Paginated } from '@/features/practice/types'
import { apiRequest } from '@/lib/api/client'
import type { Member, Task, TaskInput, TaskRange } from './types'

/** Task queries live under ['practice', …] so every practice write refreshes them too. */
export const taskKeys = {
  all: ['practice', 'tasks'] as const,
  list: (params: ListParams) => ['practice', 'tasks', 'list', params] as const,
  range: (from: string, to: string) => ['practice', 'tasks', 'range', from, to] as const,
  detail: (uuid: string) => ['practice', 'tasks', 'detail', uuid] as const,
  members: ['practice', 'tasks', 'members'] as const,
}

function useInvalidateTasks() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ])
}

/** q, status, priority, case, assigned, due, sort, page → paginated list. */
export function useTasks(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: taskKeys.list(params),
    queryFn: () => apiRequest<Paginated<Task>>(`/tasks${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** Calendar: tasks (any status) due between two dates. */
export function useTaskRange(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: taskKeys.range(from, to),
    queryFn: () => apiRequest<TaskRange>(`/tasks${queryString({ status: 'all', from, to })}`),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useTask(uuid: string) {
  return useQuery({
    queryKey: taskKeys.detail(uuid),
    queryFn: () => apiRequest<{ task: Task }>(`/tasks/${uuid}`),
    enabled: uuid !== '',
  })
}

export function useMembers() {
  return useQuery({
    queryKey: taskKeys.members,
    queryFn: () => apiRequest<{ items: Member[] }>('/practice/members'),
    staleTime: 5 * 60_000,
  })
}

export function useSaveTask(uuid?: string) {
  const invalidate = useInvalidateTasks()
  return useMutation({
    mutationFn: (input: Partial<TaskInput>) =>
      apiRequest<{ task: Task }>(uuid ? `/tasks/${uuid}` : '/tasks', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => invalidate(),
  })
}

/** Complete or reopen a task. */
export function useToggleTask() {
  const invalidate = useInvalidateTasks()
  return useMutation({
    mutationFn: ({ uuid, complete }: { uuid: string; complete: boolean }) =>
      apiRequest<{ task: Task }>(`/tasks/${uuid}/${complete ? 'complete' : 'reopen'}`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  })
}

export function useDeleteTask() {
  const invalidate = useInvalidateTasks()
  return useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/tasks/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  })
}
