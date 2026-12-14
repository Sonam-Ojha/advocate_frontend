import { Briefcase, CalendarClock, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, type Tone } from '@/components/ui'
import { PriorityBadge } from '@/features/practice/components'
import { formatDate, formatTime, relativeDay } from '@/features/practice/format'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { requestError } from './errors'
import { useToggleTask } from './queries'
import type { Task, TaskStatus } from './types'

const statusTone: Record<TaskStatus, Tone> = { open: 'neutral', in_progress: 'primary', completed: 'success' }

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useTranslation()
  return <Badge tone={statusTone[status]}>{t(`tasks.status.${status}`)}</Badge>
}

/** "Due 15 Dec 2026 · 10:30 am · In 7 days" (danger when overdue). */
export function TaskDue({ task, className }: { task: Pick<Task, 'due_date' | 'due_time' | 'overdue' | 'status'>; className?: string }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  if (!task.due_date) return <span className={cn('text-muted', className)}>{t('tasks.noDueDate')}</span>
  const parts = [formatDate(task.due_date, lang), formatTime(task.due_time, lang), task.status !== 'completed' ? relativeDay(task.due_date, t) : null]
  return (
    <span className={cn('inline-flex items-center gap-1', task.overdue ? 'font-medium text-danger-strong' : 'text-muted', className)}>
      <CalendarClock size={14} aria-hidden className="shrink-0" />
      {t('tasks.dueOn', { date: parts.filter(Boolean).join(' · ') })}
    </span>
  )
}

/** Task rows with a checkbox to complete / reopen; the title opens the edit form. */
export function TaskList({ items, showCase = true, label }: { items: Task[]; showCase?: boolean; label: string }) {
  const { t } = useTranslation()
  const toggle = useToggleTask()
  const message = requestError(toggle.error, t)
  return (
    <>
      {message ? (
        <Alert tone="danger" role="alert" className="m-4">
          {message}
        </Alert>
      ) : null}
      <ul className="divide-y divide-border" aria-label={label}>
        {items.map((task) => {
          const done = task.status === 'completed'
          const busy = toggle.isPending && toggle.variables?.uuid === task.uuid
          return (
            <li key={task.uuid} className="flex items-start gap-2 px-3 py-3 sm:px-4" data-testid="task-row">
              <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  checked={done}
                  disabled={busy}
                  aria-label={done ? t('tasks.reopenLabel', { title: task.title }) : t('tasks.completeLabel', { title: task.title })}
                  onChange={() => toggle.mutate({ uuid: task.uuid, complete: !done })}
                  className="size-5 rounded-sm border-border accent-primary focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
                />
              </label>
              <div className="min-w-0 flex-1 py-2">
                <Link
                  to={paths.advocate.editTask(task.uuid)}
                  className={cn('line-clamp-2 block text-sm font-medium break-words hover:text-primary hover:underline', done ? 'text-muted line-through' : 'text-foreground')}
                >
                  {task.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <TaskDue task={task} />
                  {showCase && task.case ? (
                    <Link to={paths.advocate.case(task.case.uuid)} className="inline-flex min-w-0 items-center gap-1 text-muted hover:text-primary">
                      <Briefcase size={14} aria-hidden className="shrink-0" />
                      <span className="truncate">{task.case.title}</span>
                    </Link>
                  ) : null}
                  {task.assignee ? (
                    <span className="inline-flex items-center gap-1 text-muted">
                      <UserRound size={14} aria-hidden className="shrink-0" />
                      {task.assignee.name}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <PriorityBadge priority={task.priority} />
                  {task.status !== 'open' ? <TaskStatusBadge status={task.status} /> : null}
                  {task.overdue ? <Badge tone="danger">{t('tasks.overdue')}</Badge> : null}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
