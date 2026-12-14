/**
 * Tasks API contract (Phase 07). Keep in sync with backend
 * App\Http\Resources\Tasks\TaskResource and docs/HEARINGS_AND_REMINDERS.md.
 */
import type { CasePriority } from '@/features/practice/types'

export const TASK_STATUSES = ['open', 'in_progress', 'completed'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

/** Same values (and badge tones) as case priorities. */
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const
export type TaskPriority = CasePriority

/** `status` filter of GET /tasks (default `active` = not completed). */
export const TASK_STATUS_FILTERS = ['active', 'open', 'in_progress', 'completed', 'all'] as const
export const TASK_DUE_FILTERS = ['today', 'week', 'overdue', 'upcoming', 'none'] as const
export const TASK_SORTS = ['due', 'priority', 'recent'] as const

export interface Task {
  uuid: string
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  due_date: string | null
  due_time: string | null
  /** Not completed and due before today (practice timezone). */
  overdue: boolean
  case: { uuid: string; title: string; case_number: string | null } | null
  assignee: { uuid: string; name: string } | null
  created_by: { uuid: string; name: string } | null
  completed_at: string | null
  created_at: string | null
  updated_at: string | null
}

/** GET /tasks?from&to: tasks due in the range. */
export interface TaskRange {
  from: string
  to: string
  items: Task[]
}

export interface TaskInput {
  title: string
  description: string | null
  priority: TaskPriority
  status?: TaskStatus
  due_date: string | null
  due_time: string | null
  case_id: string | null
  assigned_to: string | null
}

/**
 * GET /practice/members: people work can be assigned to (everyone for callers
 * with work.assign, otherwise only yourself). `role` since Phase 08.
 */
export interface Member {
  uuid: string
  name: string
  role?: string
  me: boolean
}
