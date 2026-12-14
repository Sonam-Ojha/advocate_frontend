import { ListPlus, ListTodo } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, EmptyState, Input, Select } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { QueryState } from '@/features/practice/components'
import { paths } from '@/routes/paths'
import { TaskList } from './components'
import { requestError } from './errors'
import { useSaveTask, useTasks } from './queries'
import { TASK_PRIORITIES, type TaskPriority } from './types'

/** Case page "Tasks" tab: quick add (title, priority, due date) and the case's tasks. */
export function CaseTasksPanel({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t } = useTranslation()
  const [showDone, setShowDone] = useState(false)
  const tasks = useTasks({ case: caseUuid, status: showDone ? 'all' : 'active', sort: 'due', per_page: 50 })
  const create = useSaveTask()
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('normal')
  const [dueDate, setDueDate] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const errors = fieldErrors(create.error)
  const message = requestError(create.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (title.trim().length < 3) {
      setTooShort(true)
      return
    }
    setTooShort(false)
    create.mutate(
      { title: title.trim(), priority, due_date: dueDate || null, case_id: caseUuid },
      {
        onSuccess: () => {
          setTitle('')
          setDueDate('')
          setPriority('normal')
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {!readOnly ? (
        <Card>
          <CardHeader
            title={t('tasks.quickAdd.title')}
            description={t('tasks.quickAdd.description')}
            action={
              <ButtonLink to={paths.advocate.newTask(caseUuid)} variant="ghost" size="sm">
                {t('tasks.quickAdd.fullForm')}
              </ButtonLink>
            }
          />
          <CardBody>
            <form
              onSubmit={submit}
              noValidate
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-start"
              aria-label={t('tasks.quickAdd.title')}
            >
              {message ? (
                <Alert tone="danger" role="alert" className="sm:col-span-2 lg:col-span-4">
                  {message}
                </Alert>
              ) : null}
              <Input
                label={t('tasks.form.title')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={tooShort ? t('tasks.form.titleRequired') : errors.title}
                maxLength={200}
                className="sm:col-span-2 lg:col-span-1"
              />
              <Select label={t('tasks.priority')} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {t(`practice.priority.${p}`)}
                  </option>
                ))}
              </Select>
              <Input label={t('tasks.form.dueDate')} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} error={errors.due_date} />
              <Button type="submit" icon={ListPlus} loading={create.isPending} className="sm:col-span-2 lg:col-span-1 lg:mt-[26px]">
                {t('tasks.quickAdd.submit')}
              </Button>
            </form>
          </CardBody>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox label={t('tasks.showCompleted')} checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
        <ButtonLink to={`${paths.advocate.tasks}?case=${caseUuid}`} variant="ghost" size="sm">
          {t('tasks.openList')}
        </ButtonLink>
      </div>

      <QueryState isPending={tasks.isPending} isError={tasks.isError} error={tasks.error} onRetry={() => void tasks.refetch()} />
      {tasks.data ? (
        <Card className="overflow-hidden">
          {tasks.data.items.length === 0 ? (
            <EmptyState icon={ListTodo} title={t('tasks.caseEmpty')} as="h3" className="py-8" />
          ) : (
            <TaskList items={tasks.data.items} showCase={false} label={t('tasks.caseListLabel')} />
          )}
        </Card>
      ) : null}
    </div>
  )
}
