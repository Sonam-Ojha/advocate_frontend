import { EyeOff, Flag, Gavel, Newspaper, Plus, ShieldAlert, Undo2, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  EmptyState,
  FilterBar,
  FormActions,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  SearchField,
  Select,
  SkeletonRows,
  StatCard,
  TabPanel,
  Table,
  Tabs,
  Textarea,
  useToast,
  type TableColumn,
} from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { errorText } from '@/features/chat/format'
import { REPORT_REASONS } from '@/features/chat/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useAdminAccess } from '@/features/admin/access'
import { HistoryList } from '@/features/moderation/components'
import { reportStatusTone } from '@/features/moderation/format'
import { useModCategories, useModerators, useModGuidelines, useModHistory, useModOverview, useModPosts, useModReports, useSaveCategory, useSaveGuidelines, useSetPost } from '@/features/moderation/queries'
import { ActivityPanel, AppealsPanel, PriorityBadge } from '@/features/moderation/queue'
import { REPORT_PRIORITIES, type ModCategory, type ModGuidelines, type ModPost, type ModReport } from '@/features/moderation/types'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

const TABS = ['overview', 'reports', 'appeals', 'posts', 'users', 'history', 'activity', 'guidelines', 'categories'] as const
type ModerationTab = (typeof TABS)[number]
const SUBJECTS = ['message', 'post', 'comment', 'user', 'group'] as const

/**
 * Super Admin: community moderation (Phase 14). Reports, posts, people's records, the audit history,
 * guidelines (en + hi) and categories. There is no page for reading private conversations: a report
 * carries only a copy of the reported item. Phase 16 adds the queue's priority and assignment filters,
 * appeals and moderator activity; controls follow `moderation.edit` (the server still decides).
 */
export function ModerationPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab') as ModerationTab | null
  const tab: ModerationTab = wanted && TABS.includes(wanted) ? wanted : 'overview'
  const label = t('moderation.tabs.label')
  return (
    <div className="flex flex-col gap-6" data-testid="admin-moderation">
      <PageHeader title={t('moderation.title')} description={t('moderation.description')} />
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: t(`moderation.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'overview' ? {} : { tab: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'overview' ? (
          <Overview />
        ) : tab === 'reports' ? (
          <Reports />
        ) : tab === 'appeals' ? (
          <AppealsPanel />
        ) : tab === 'posts' ? (
          <Posts />
        ) : tab === 'users' ? (
          <Users />
        ) : tab === 'history' ? (
          <History />
        ) : tab === 'activity' ? (
          <ActivityPanel />
        ) : tab === 'guidelines' ? (
          <Guidelines />
        ) : (
          <Categories />
        )}
      </TabPanel>
    </div>
  )
}

function Overview() {
  const { t } = useTranslation()
  const query = useModOverview()
  if (!query.data) {
    return <QueryStates isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} skeleton="dashboard" loadingLabel={t('chat.loading')} />
  }
  const data = query.data
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('moderation.overview.openReports')} value={data.open_reports} icon={Flag} tone="warning" />
        <StatCard label={t('moderation.overview.actions7')} value={data.actions_last_7_days} icon={Gavel} />
        <StatCard label={t('moderation.overview.restrictions')} value={data.active_restrictions} icon={ShieldAlert} tone="danger" />
        <StatCard label={t('moderation.overview.posts')} value={data.published_posts} icon={Newspaper} tone="success" footer={t('moderation.overview.removedPosts', { count: data.removed_posts })} />
      </div>
      <Card>
        <CardHeader title={t('moderation.overview.byType')} description={t('moderation.overview.closedGroups', { count: data.closed_groups })} />
        <CardBody>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {SUBJECTS.map((subject) => (
              <li key={subject}>
                <Link
                  to={`${paths.admin.moderation('reports')}&type=${subject}`}
                  className="flex items-center justify-between gap-2 rounded-control border border-border px-3 py-2.5 text-sm text-foreground transition-colors hover:border-primary hover:bg-surface-muted"
                >
                  <span className="min-w-0 break-words">{t(`moderation.subjects.${subject}`)}</span>
                  <Badge tone={data.open_by_type[subject] ? 'warning' : 'neutral'}>{data.open_by_type[subject] ?? 0}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  )
}

function Reports() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? 'open'
  const type = params.get('type') ?? ''
  const reason = params.get('reason') ?? ''
  const priority = params.get('priority') ?? ''
  const assignee = params.get('assignee') ?? ''
  const sort = params.get('sort') ?? ''
  const page = Number(params.get('page') ?? 1) || 1
  const query = useModReports({ status, type, reason, page, priority, assignee, sort })
  const moderators = useModerators()
  const counts = query.data?.counts
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  const items = query.data?.items ?? []
  const language = i18n.resolvedLanguage
  const columns: TableColumn<ModReport>[] = [
    {
      key: 'report',
      header: t('moderation.table.report'),
      cell: (report) => (
        <div className="flex min-w-48 flex-wrap items-center gap-2">
          <Badge tone="primary">{t(`moderation.subjects.${report.type}`)}</Badge>
          <PriorityBadge priority={report.priority} />
          <Link to={paths.admin.moderationReport(report.uuid)} className="font-medium text-foreground hover:text-primary hover:underline">
            {t(`chat.report.reasons.${report.reason}`, { defaultValue: report.reason })}
          </Link>
        </div>
      ),
    },
    { key: 'about', header: t('moderation.table.about'), hideBelow: 'md', cell: (report) => report.subject_user?.name ?? '—' },
    {
      key: 'assignee',
      header: t('adminModerationQueue.queue.assignee'),
      hideBelow: 'lg',
      cell: (report) => <span className="text-muted-strong">{report.assigned_to?.name ?? t('adminModerationQueue.queue.nobody')}</span>,
    },
    { key: 'reporter', header: t('moderation.reports.reporter'), hideBelow: 'lg', cell: (report) => <span className="text-muted-strong">{report.reporter?.name ?? '—'}</span> },
    {
      key: 'date',
      header: t('moderation.reports.reportedAt'),
      hideBelow: 'sm',
      className: 'whitespace-nowrap',
      cell: (report) => <span className="text-muted-strong">{report.created_at ? formatDateTime(report.created_at, language) : '—'}</span>,
    },
    { key: 'status', header: t('moderation.filters.status'), align: 'right', cell: (report) => <Badge tone={reportStatusTone(report.status)}>{t(`moderation.statuses.${report.status}`)}</Badge> },
  ]
  return (
    <div className="flex flex-col gap-4">
      <FilterBar>
        <Select label={t('moderation.filters.status')} value={status} onChange={(event) => set('status', event.target.value === 'open' ? '' : event.target.value)}>
          {['open', 'actioned', 'dismissed'].map((value) => (
            <option key={value} value={value}>
              {counts ? t('adminModerationQueue.withCount', { label: t(`moderation.statuses.${value}`), count: counts.status[value] ?? 0 }) : t(`moderation.statuses.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('adminModerationQueue.filters.priority')} value={priority} onChange={(event) => set('priority', event.target.value)}>
          <option value="">{t('moderation.filters.all')}</option>
          {REPORT_PRIORITIES.map((value) => (
            <option key={value} value={value}>
              {counts ? t('adminModerationQueue.withCount', { label: t(`adminModerationQueue.priorities.${value}`), count: counts.priority[value] ?? 0 }) : t(`adminModerationQueue.priorities.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('adminModerationQueue.filters.assignee')} value={assignee} onChange={(event) => set('assignee', event.target.value)}>
          <option value="">{t('moderation.filters.all')}</option>
          <option value="me">{counts ? t('adminModerationQueue.withCount', { label: t('adminModerationQueue.filters.me'), count: counts.assigned_to_me }) : t('adminModerationQueue.filters.me')}</option>
          <option value="unassigned">{counts ? t('adminModerationQueue.withCount', { label: t('adminModerationQueue.filters.unassigned'), count: counts.unassigned }) : t('adminModerationQueue.filters.unassigned')}</option>
          {(moderators.data?.items ?? []).map((person) => (
            <option key={person.uuid} value={person.uuid}>
              {person.name}
            </option>
          ))}
        </Select>
        <Select label={t('adminModerationQueue.filters.sort')} value={sort || 'newest'} onChange={(event) => set('sort', event.target.value === 'newest' ? '' : event.target.value)}>
          <option value="newest">{t('adminModerationQueue.filters.newest')}</option>
          <option value="priority">{t('adminModerationQueue.filters.byPriority')}</option>
        </Select>
        <Select label={t('moderation.filters.type')} value={type} onChange={(event) => set('type', event.target.value)}>
          <option value="">{t('moderation.filters.all')}</option>
          {SUBJECTS.map((value) => (
            <option key={value} value={value}>
              {t(`moderation.subjects.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('moderation.filters.reason')} value={reason} onChange={(event) => set('reason', event.target.value)}>
          <option value="">{t('moderation.filters.all')}</option>
          {REPORT_REASONS.map((value) => (
            <option key={value} value={value}>
              {t(`chat.report.reasons.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.isError ? (
        <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Table<ModReport>
          caption={t('moderation.tabs.reports')}
          columns={columns}
          rows={items}
          rowKey={(report) => report.uuid}
          loading={query.isPending}
          empty={{ icon: Flag, title: t('moderation.reports.empty') }}
          footer={
            query.data && query.data.pagination.last_page > 1 ? (
              <Pagination
                page={query.data.pagination.page}
                lastPage={query.data.pagination.last_page}
                total={query.data.pagination.total}
                perPage={query.data.pagination.per_page}
                onChange={(value) => set('page', String(value))}
              />
            ) : undefined
          }
        />
      )}
    </div>
  )
}

function Posts() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<'published' | 'removed'>('published')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const term = useDebouncedValue(q)
  const query = useModPosts({ status, q: term, page })
  const items = query.data?.items ?? []
  return (
    <div className="flex flex-col gap-4">
      <FilterBar>
        <SearchField
          label={t('moderation.posts.search')}
          showLabel
          value={q}
          onChange={(value) => {
            setQ(value)
            setPage(1)
          }}
          className="lg:min-w-72 lg:flex-1"
        />
        <Select
          label={t('moderation.filters.status')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as 'published' | 'removed')
            setPage(1)
          }}
        >
          <option value="published">{t('moderation.posts.published')}</option>
          <option value="removed">{t('moderation.posts.removed')}</option>
        </Select>
      </FilterBar>
      <Card>
        <CardBody className="flex flex-col gap-4 py-2 sm:py-2">
          {query.isPending ? (
            <SkeletonRows rows={4} label={t('chat.loading')} avatar={false} />
          ) : query.isError ? (
            <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={Newspaper} title={t('moderation.posts.empty')} />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {items.map((post) => (
                <PostRow key={`${post.uuid}-${post.status}`} post={post} />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      {query.data && query.data.pagination.last_page > 1 ? (
        <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
      ) : null}
    </div>
  )
}

function PostRow({ post }: { post: ModPost }) {
  const { t, i18n } = useTranslation()
  const setPost = useSetPost()
  const toast = useToast()
  const { can } = useAdminAccess()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const removed = post.status === 'removed'
  return (
    <li className="flex flex-col gap-2 py-4" data-testid="moderation-post">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 basis-full sm:flex-1">
          <p className="text-sm font-semibold break-words text-foreground">{post.title}</p>
          <p className="mt-1 text-xs text-muted">{[post.author?.name, post.category, post.created_at ? formatDateTime(post.created_at, i18n.resolvedLanguage) : null].filter(Boolean).join(' · ')}</p>
        </div>
        {!open && can('moderation.edit') ? (
          <Button size="sm" variant={removed ? 'secondary' : 'danger'} icon={removed ? Undo2 : EyeOff} onClick={() => setOpen(true)}>
            {removed ? t('moderation.posts.restore') : t('moderation.posts.remove')}
          </Button>
        ) : null}
      </div>
      <p className="line-clamp-3 text-sm break-words whitespace-pre-line text-muted">{post.body}</p>
      {removed && post.removed_reason ? <p className="text-xs text-danger-strong">{t('moderation.posts.removedReason', { reason: post.removed_reason })}</p> : null}
      {open ? (
        <div className="flex flex-col gap-2 rounded-control bg-surface-muted p-3">
          <Input label={t('moderation.action.reason')} value={reason} onChange={(event) => setReason(event.target.value)} error={fieldErrors(setPost.error).reason ?? errorText(setPost.error, t) ?? undefined} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              {t('chat.cancel')}
            </Button>
            <Button
              size="sm"
              variant={removed ? 'primary' : 'danger'}
              disabled={reason.trim().length < 3}
              loading={setPost.isPending}
              onClick={() =>
                setPost.mutate(
                  { post: post.uuid, removed: !removed, reason: reason.trim() },
                  {
                    onSuccess: () => {
                      setOpen(false)
                      toast.show({ title: removed ? t('ui.feedback.restored') : t('ui.feedback.done'), tone: 'success' })
                    },
                  },
                )
              }
            >
              {removed ? t('moderation.posts.confirmRestore') : t('moderation.posts.confirmRemove')}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

/** People who were reported or acted on (the API has no user search: records open from reports and the history). */
function Users() {
  const { t } = useTranslation()
  const reports = useModReports({ status: 'open', type: '', reason: '', page: 1 })
  const history = useModHistory({ page: 1 })
  const people = new Map<string, { uuid: string; name: string; reports: number }>()
  for (const report of reports.data?.items ?? []) {
    if (!report.subject_user) continue
    const entry = people.get(report.subject_user.uuid) ?? { uuid: report.subject_user.uuid, name: report.subject_user.name, reports: 0 }
    entry.reports += 1
    people.set(entry.uuid, entry)
  }
  for (const action of history.data?.items ?? []) {
    if (action.target && !people.has(action.target.uuid)) people.set(action.target.uuid, { uuid: action.target.uuid, name: action.target.name, reports: 0 })
  }
  const list = [...people.values()]
  return (
    <Card>
      <CardHeader title={t('moderation.users.title')} description={t('moderation.users.hint')} />
      <CardBody>
        {reports.isPending || history.isPending ? (
          <SkeletonRows rows={3} label={t('chat.loading')} />
        ) : list.length === 0 ? (
          <EmptyState icon={UsersRound} title={t('moderation.users.empty')} />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {list.map((person) => (
              <li key={person.uuid} data-testid="moderation-person">
                <Link to={paths.admin.moderationUser(person.uuid)} className="flex flex-wrap items-center gap-3 rounded-control px-2 py-3 hover:bg-surface-muted">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{person.name}</span>
                  {person.reports > 0 ? <Badge tone="warning">{t('moderation.users.openReports', { count: person.reports })}</Badge> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function History() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const query = useModHistory({ page })
  return (
    <Card>
      <CardHeader title={t('moderation.history.title')} description={t('moderation.history.hint')} />
      <CardBody className="flex flex-col gap-4">
        {query.isPending ? <SkeletonRows rows={4} label={t('chat.loading')} avatar={false} /> : <HistoryList items={query.data?.items ?? []} showTarget />}
        {query.data && query.data.pagination.last_page > 1 ? (
          <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
        ) : null}
      </CardBody>
    </Card>
  )
}

function Guidelines() {
  const { t } = useTranslation()
  const query = useModGuidelines()
  if (!query.data) return <QueryStates isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} skeleton="form" loadingLabel={t('chat.loading')} />
  return <GuidelinesForm key={query.data.version} data={query.data} />
}

function GuidelinesForm({ data }: { data: ModGuidelines }) {
  const { t, i18n } = useTranslation()
  const save = useSaveGuidelines()
  const toast = useToast()
  const editable = useAdminAccess().can('moderation.edit')
  const [en, setEn] = useState(data.guidelines_en ?? '')
  const [hi, setHi] = useState(data.guidelines_hi ?? '')
  const errors = fieldErrors(save.error)
  return (
    <Card>
      <CardHeader
        title={t('moderation.guidelines.title')}
        description={t('moderation.guidelines.version', { version: data.version, date: data.updated_at ? formatDateTime(data.updated_at, i18n.resolvedLanguage) : '—' })}
      />
      <CardBody>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate({ guidelines_en: en, guidelines_hi: hi }, { onSuccess: () => void toast.show({ title: t('moderation.guidelines.saved'), tone: 'success' }) })
          }}
        >
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Textarea label={t('moderation.guidelines.en')} rows={14} maxLength={20000} readOnly={!editable} value={en} onChange={(event) => setEn(event.target.value)} error={errors.guidelines_en} />
            <Textarea label={t('moderation.guidelines.hi')} lang="hi" rows={14} maxLength={20000} readOnly={!editable} value={hi} onChange={(event) => setHi(event.target.value)} error={errors.guidelines_hi} />
          </div>
          {editable ? (
            <FormActions sticky>
              <Button type="submit" loading={save.isPending}>
                {t('moderation.guidelines.save')}
              </Button>
            </FormActions>
          ) : null}
        </form>
      </CardBody>
    </Card>
  )
}

function Categories() {
  const { t } = useTranslation()
  const query = useModCategories()
  const save = useSaveCategory()
  const toast = useToast()
  const [en, setEn] = useState('')
  const [hi, setHi] = useState('')
  const errors = fieldErrors(save.error)
  const editable = useAdminAccess().can('moderation.edit')
  return (
    <div className="flex flex-col gap-6">
      {editable ? (
      <Card>
        <CardHeader title={t('moderation.categories.add')} />
        <CardBody>
          <form
            className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            onSubmit={(event) => {
              event.preventDefault()
              save.mutate(
                { name_en: en.trim(), name_hi: hi.trim() },
                {
                  onSuccess: () => {
                    setEn('')
                    setHi('')
                    toast.show({ title: t('ui.feedback.created'), tone: 'success' })
                  },
                },
              )
            }}
          >
            <Input label={t('moderation.categories.nameEn')} value={en} onChange={(event) => setEn(event.target.value)} error={errors.name_en} />
            <Input label={t('moderation.categories.nameHi')} lang="hi" value={hi} onChange={(event) => setHi(event.target.value)} error={errors.name_hi} />
            <Button type="submit" icon={Plus} loading={save.isPending} disabled={en.trim().length < 2 || hi.trim().length < 2}>
              {t('moderation.categories.addSubmit')}
            </Button>
          </form>
        </CardBody>
      </Card>
      ) : null}
      <Card>
        <CardHeader title={t('moderation.categories.title')} />
        <CardBody>
          {query.isPending ? (
            <SkeletonRows rows={3} label={t('chat.loading')} avatar={false} />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {(query.data?.items ?? []).map((category) => (
                <CategoryRow key={`${category.uuid}-${category.name_en}-${category.name_hi}`} category={category} />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

function CategoryRow({ category }: { category: ModCategory }) {
  const { t } = useTranslation()
  const save = useSaveCategory()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const editable = useAdminAccess().can('moderation.edit')
  const [en, setEn] = useState(category.name_en)
  const [hi, setHi] = useState(category.name_hi)
  const errors = fieldErrors(save.error)
  return (
    <li className="flex flex-col gap-3 py-3" data-testid="moderation-category">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 basis-full sm:flex-1">
          <p className="text-sm font-medium break-words text-foreground">
            {category.name_en} · <span lang="hi">{category.name_hi}</span>
          </p>
          <p className="text-xs text-muted">{t('moderation.categories.posts', { count: category.posts })}</p>
        </div>
        <Checkbox label={t('moderation.categories.active')} checked={category.is_active} disabled={!editable} onChange={(event) => save.mutate({ uuid: category.uuid, is_active: event.target.checked })} />
        {!editing && editable ? (
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            {t('moderation.categories.rename')}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <Input label={t('moderation.categories.nameEn')} value={en} onChange={(event) => setEn(event.target.value)} error={errors.name_en} />
          <Input label={t('moderation.categories.nameHi')} lang="hi" value={hi} onChange={(event) => setHi(event.target.value)} error={errors.name_hi} />
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {t('chat.cancel')}
            </Button>
            <Button size="sm" loading={save.isPending} onClick={() =>
                save.mutate(
                  { uuid: category.uuid, name_en: en.trim(), name_hi: hi.trim() },
                  {
                    onSuccess: () => {
                      setEditing(false)
                      toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
                    },
                  },
                )
              }>
              {t('chat.save')}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}
