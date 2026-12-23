import { ListPlus, ListTodo, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Pagination, Select, SearchField, useFilterPanel } from '@/components/ui'
import { ListToolbar, QueryState } from '@/features/practice/components'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { useCase } from '@/features/practice/queries'
import { TaskList } from '@/features/tasks/components'
import { useTasks } from '@/features/tasks/queries'
import { TASK_DUE_FILTERS, TASK_PRIORITIES, TASK_SORTS, TASK_STATUS_FILTERS } from '@/features/tasks/types'
import { paths } from '@/routes/paths'

const KEYS = ['q', 'status', 'priority', 'due', 'assigned', 'case', 'sort'] as const

/** Advocate: tasks with search, filters, sorting, completion and pagination. */
export function TasksPage() {
  const { t } = useTranslation()
  const filterPanel = useFilterPanel('tasks-filters')
  const { values, page, set, setPage } = useListParams(KEYS, { status: 'active', sort: 'due' })
  const [search, setSearch] = useState(values.q)
  const q = useDebouncedValue(search)
  useEffect(() => {
    if (q !== values.q) set('q', q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [q])

  const query = useTasks({ ...values, page })
  const linkedCase = useCase(values.case)
  const data = query.data
  const filtered = Boolean(values.q || values.priority || values.due || values.assigned || values.case || values.status !== 'active')

  return (
    <div className="flex flex-col gap-6" data-testid="tasks-page">
      <PageHeader
        title={t('tasks.title')}
        actions={
          <>
            {filterPanel.button}
            <ButtonLink to={paths.advocate.newTask(values.case || undefined)} icon={ListPlus}>
              {t('tasks.add')}
            </ButtonLink>
          </>
        }
      />

      {filterPanel.wrap(
        <ListToolbar>
          <SearchField
            showLabel
            label={t('tasks.search')}
            placeholder={t('tasks.searchPlaceholder')}
            value={search}
            onChange={setSearch}
            className="sm:col-span-2 lg:min-w-72 lg:flex-1"
          />
          <Select label={t('tasks.statusLabel')} value={values.status} onChange={(e) => set('status', e.target.value)}>
            {TASK_STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {t(`tasks.filters.status_${s}`)}
              </option>
            ))}
          </Select>
          <Select label={t('tasks.priority')} value={values.priority} onChange={(e) => set('priority', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`practice.priority.${p}`)}
              </option>
            ))}
          </Select>
          <Select label={t('tasks.filters.due')} value={values.due} onChange={(e) => set('due', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {TASK_DUE_FILTERS.map((d) => (
              <option key={d} value={d}>
                {t(`tasks.filters.due_${d}`)}
              </option>
            ))}
          </Select>
          <Select label={t('tasks.filters.assigned')} value={values.assigned} onChange={(e) => set('assigned', e.target.value)}>
            <option value="">{t('tasks.filters.assignedAnyone')}</option>
            <option value="me">{t('tasks.filters.assignedMe')}</option>
          </Select>
          <Select label={t('practice.filters.sort')} value={values.sort} onChange={(e) => set('sort', e.target.value)}>
            {TASK_SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`tasks.filters.sort_${s}`)}
              </option>
            ))}
          </Select>
        </ListToolbar>
      )}

      {values.case ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-strong">
          {t('tasks.filters.caseFilter')}
          <Badge tone="primary" className="gap-1.5 py-1 pr-1 text-sm">
            {linkedCase.data?.case.title ?? t('practice.loading')}
            <button
              type="button"
              aria-label={t('tasks.filters.clearCase')}
              className="inline-flex size-6 items-center justify-center rounded-sm hover:bg-primary/10"
              onClick={() => set('case', '')}
            >
              <X size={14} aria-hidden />
            </button>
          </Badge>
        </div>
      ) : null}

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('tasks.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState
                icon={ListTodo}
                title={t('tasks.emptyTitle')}
                description={t('tasks.emptyDescription')}
                action={
                  <ButtonLink to={paths.advocate.newTask()} icon={ListPlus}>
                    {t('tasks.add')}
                  </ButtonLink>
                }
              />
            )
          ) : (
            <TaskList items={data.items} label={t('tasks.title')} />
          )}
        </Card>
      ) : null}

      {data ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}
