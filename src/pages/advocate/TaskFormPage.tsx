import { ArrowLeft, Save, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { roleLabel } from '@/features/chambers/format'
import { CasePicker, type PickedCase } from '@/features/practice/CasePicker'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { useCase } from '@/features/practice/queries'
import { requestError } from '@/features/tasks/errors'
import { useDeleteTask, useMembers, useSaveTask, useTask } from '@/features/tasks/queries'
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskInput, type TaskPriority, type TaskStatus } from '@/features/tasks/types'
import { paths } from '@/routes/paths'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/** Create (/advocate/tasks/new[?case=uuid]) or edit (/advocate/tasks/:uuid/edit) a task. */
export function TaskFormPage() {
  const { uuid } = useParams()
  const [params] = useSearchParams()
  const preselected = params.get('case') ?? ''
  const existing = useTask(uuid ?? '')
  const linked = useCase(uuid ? '' : preselected)

  if (uuid) {
    if (!existing.data) return <QueryState skeleton="form" isPending={existing.isPending} isError={existing.isError} error={existing.error} onRetry={() => void existing.refetch()} />
    return <TaskForm task={existing.data.task} />
  }
  if (preselected && linked.isPending) return <QueryState skeleton="form" isPending isError={false} onRetry={() => undefined} />
  const record = linked.data && !linked.data.case.archived ? linked.data.case : null
  return (
    <TaskForm
      initialCase={record ? { uuid: record.uuid, title: record.title, case_number: record.case_number, court_name: record.court_name } : null}
      reminder={params.get('reminder') === '1'}
    />
  )
}

/** `reminder` (Phase 15 quick action "Create reminder", `?reminder=1`): a task whose due date sends the reminder. */
function TaskForm({ task, initialCase = null, reminder = false }: { task?: Task; initialCase?: PickedCase | null; reminder?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const members = useMembers()
  const save = useSaveTask(task?.uuid)
  const remove = useDeleteTask()
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'normal')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'open')
  const [dueDate, setDueDate] = useState(task?.due_date ?? '')
  const [dueTime, setDueTime] = useState(task?.due_time ?? '')
  const [linkedCase, setLinkedCase] = useState<PickedCase | null>(task?.case ?? initialCase)
  const [assignee, setAssignee] = useState(task?.assignee?.uuid ?? '')
  const [local, setLocal] = useState<Record<string, string>>({})
  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error ?? remove.error, t)
  const memberList = members.data?.items ?? []
  const me = memberList.find((m) => m.me)
  const assigneeValue = assignee || me?.uuid || ''

  const back = task?.case ? `${paths.advocate.case(task.case.uuid)}?tab=tasks` : initialCase ? `${paths.advocate.case(initialCase.uuid)}?tab=tasks` : paths.advocate.tasks

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (title.trim().length < 3) problems.title = t('tasks.form.titleRequired')
    if (dueTime && !dueDate) problems.due_time = t('tasks.form.timeNeedsDate')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    const input: Partial<TaskInput> = {
      title: title.trim(),
      description: blank(description),
      priority,
      due_date: blank(dueDate),
      due_time: dueDate ? blank(dueTime) : null,
      case_id: linkedCase?.uuid ?? null,
      ...(assigneeValue ? { assigned_to: assigneeValue } : {}),
      ...(task ? { status } : {}),
    }
    save.mutate(input, {
      onSuccess: () => {
        toast.show({ title: task ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
        void navigate(back)
      },
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="task-form">
      <PageHeader
        title={task ? t('tasks.form.editTitle') : t('tasks.form.newTitle')}
        description={t('tasks.form.description')}
        actions={
          <ButtonLink to={back} variant="ghost" icon={ArrowLeft}>
            {t('practice.back')}
          </ButtonLink>
        }
      />
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      <Card>
        <CardHeader title={t('tasks.form.sectionTask')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('tasks.form.title')} required className="sm:col-span-2" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={200} />
          <Textarea
            label={t('tasks.form.details')}
            rows={3}
            className="sm:col-span-2"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={errors.description}
          />
          <Select label={t('tasks.priority')} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} error={errors.priority}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`practice.priority.${p}`)}
              </option>
            ))}
          </Select>
          {task ? (
            <Select label={t('tasks.statusLabel')} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} error={errors.status}>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`tasks.status.${s}`)}
                </option>
              ))}
            </Select>
          ) : null}
          {reminder ? (
            <Alert tone="info" className="sm:col-span-2">
              {t('tasks.form.reminderHint')}
            </Alert>
          ) : null}
          <Input
            label={t('tasks.form.dueDate')}
            type="date"
            required={reminder}
            value={dueDate}
            onChange={(e) => {
              setDueDate(e.target.value)
              if (!e.target.value) setDueTime('')
            }}
            error={errors.due_date}
          />
          <Input
            label={t('tasks.form.dueTime')}
            type="time"
            value={dueTime}
            disabled={!dueDate}
            hint={dueDate ? t('tasks.form.dueTimeHint') : t('tasks.form.timeNeedsDate')}
            onChange={(e) => setDueTime(e.target.value)}
            error={errors.due_time}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('tasks.form.sectionLinks')} description={t('tasks.form.linksHint')} />
        <CardBody className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CasePicker label={t('tasks.form.case')} value={linkedCase} onChange={setLinkedCase} optional error={errors.case_id} />
          <Select
            label={t('tasks.form.assignee')}
            value={assigneeValue}
            onChange={(e) => setAssignee(e.target.value)}
            error={errors.assigned_to}
            hint={memberList.length <= 1 ? t('tasks.form.assigneeSelfHint') : undefined}
            disabled={memberList.length === 0}
          >
            {memberList.length === 0 ? <option value="">{members.isPending ? t('practice.loading') : t('tasks.form.assigneeMe')}</option> : null}
            {memberList.map((m) => (
              <option key={m.uuid} value={m.uuid}>
                {m.me ? t('tasks.form.memberMe', { name: m.name }) : m.role ? `${m.name} (${roleLabel(m.role, t)})` : m.name}
              </option>
            ))}
          </Select>
        </CardBody>
      </Card>

      {task ? (
        <div className="flex">
          <ConfirmAction
            label={t('practice.delete')}
            question={t('tasks.deleteConfirm')}
            confirmLabel={t('practice.delete')}
            icon={Trash2}
            variant="danger"
            pending={remove.isPending}
            onConfirm={() =>
              remove.mutate(task.uuid, {
                onSuccess: () => {
                  toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                  void navigate(back, { replace: true })
                },
              })
            }
          />
        </div>
      ) : null}
      <FormActions sticky>
        <ButtonLink to={back} variant="secondary">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {task ? t('practice.saveChanges') : t('tasks.form.create')}
        </Button>
      </FormActions>
    </form>
  )
}
