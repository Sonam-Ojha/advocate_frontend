import { CheckCircle2, CircleDot, Clock, Hammer, Plus, Sparkles, ThumbsUp, Vote } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Badge, Button, Checkbox, Dialog, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, StatCard, Table, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { BOARD_STATUSES } from '@/features/admin/control/constants'
import { BoardStatusBadge, FeatureRequestForm, type FeatureRequestInput } from '@/features/admin/control/FeatureBoard'
import { formatMonth } from '@/features/featureBoard/format'
import { useControlWrite, useFeatureBoardAdmin } from '@/features/admin/control/queries'
import type { AdminFeatureRequest, FeatureRequestStatus } from '@/features/admin/control/types'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/**
 * Super Admin: the feature board (Phase 18, D7, docs/FEATURE_BOARD.md). Items advocates and clients can see and vote on, the coming-soon
 * list and the vote counts. New items are created here or promoted from feedback. `feature_board.view` / `.edit`.
 */
export function FeatureBoardAdminPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const navigate = useNavigate()
  const toast = useToast()
  const [status, setStatus] = useState<FeatureRequestStatus | ''>('')
  const [comingSoon, setComingSoon] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const term = useDebouncedValue(search.trim(), 300)
  const query = useFeatureBoardAdmin({ status, coming_soon: comingSoon, search: term, page })
  const create = useControlWrite<FeatureRequestInput, AdminFeatureRequest>((input) => ({ path: '/admin/feature-board', method: 'POST', body: input }))
  const b = 'adminControl.board'

  const columns: TableColumn<AdminFeatureRequest>[] = [
    {
      key: 'title',
      header: t(`${b}.columns.title`),
      cell: (row) => (
        <div className="flex min-w-48 flex-col gap-1">
          <Link to={paths.admin.featureRequest(row.uuid)} className="font-medium text-primary hover:underline">
            {row.title_en}
          </Link>
          {row.coming_soon ? (
            <Badge tone="accent" icon={Sparkles}>
              {t(`${b}.comingSoon`)}
            </Badge>
          ) : null}
        </div>
      ),
    },
    { key: 'status', header: t(`${b}.columns.status`), cell: (row) => <BoardStatusBadge status={row.status} /> },
    { key: 'audience', header: t(`${b}.columns.audience`), cell: (row) => t(`${b}.audiences.${row.audience}`), hideBelow: 'md' },
    { key: 'votes', header: t(`${b}.columns.votes`), align: 'right', cell: (row) => <span className="font-semibold tabular-nums">{row.votes}</span> },
    { key: 'expected', header: t(`${b}.columns.expected`), cell: (row) => formatMonth(row.expected, i18n.resolvedLanguage) || '—', hideBelow: 'lg' },
  ]

  const reset = () => setPage(1)
  const summary = query.data?.summary

  return (
    <div className="flex flex-col gap-6" data-testid="feature-board-admin">
      <PageHeader
        title={t(`${b}.title`)}
        description={t(`${b}.description`)}
        actions={
          can('feature_board.edit') ? (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              {t(`${b}.new`)}
            </Button>
          ) : undefined
        }
      />
      {summary ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="board-summary">
          <li><StatCard label={t(`${b}.summary.open`)} value={summary.open} icon={CircleDot} tone="primary" /></li>
          <li><StatCard label={t(`${b}.summary.planned`)} value={summary.planned} icon={Clock} tone="accent" /></li>
          <li><StatCard label={t(`${b}.summary.in_progress`)} value={summary.in_progress} icon={Hammer} tone="warning" /></li>
          <li><StatCard label={t(`${b}.summary.released`)} value={summary.released} icon={CheckCircle2} tone="success" /></li>
          <li><StatCard label={t(`${b}.summary.coming_soon`)} value={summary.coming_soon} icon={Sparkles} tone="accent" /></li>
          <li><StatCard label={t(`${b}.summary.votes`)} value={summary.votes} icon={ThumbsUp} tone="neutral" /></li>
        </ul>
      ) : null}
      <FilterBar label={t(`${b}.title`)}>
        <SearchField label={t(`${b}.filters.search`)} value={search} onChange={(value) => { setSearch(value); reset() }} />
        <Select label={t(`${b}.filters.status`)} value={status} onChange={(event) => { setStatus(event.target.value as FeatureRequestStatus | ''); reset() }}>
          <option value="">{t(`${b}.filters.anyStatus`)}</option>
          {BOARD_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`${b}.statuses.${value}`)}
            </option>
          ))}
        </Select>
        <Checkbox label={t(`${b}.filters.comingSoon`)} checked={comingSoon} onChange={(event) => { setComingSoon(event.target.checked); reset() }} />
      </FilterBar>
      {query.data ? (
        <>
          <Table<AdminFeatureRequest>
            caption={t(`${b}.tableCaption`)}
            columns={columns}
            rows={query.data.items}
            rowKey={(row) => row.uuid}
            loading={query.isFetching && query.isPlaceholderData}
            empty={{ icon: Vote, title: t(`${b}.empty`), description: t(`${b}.emptyHelp`) }}
          />
          <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
        </>
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
      <Dialog open={creating} title={t(`${b}.newTitle`)} closeLabel={t('ui.close')} onClose={() => { setCreating(false); create.reset() }} size="lg">
        {creating ? (
          <FeatureRequestForm
            submitLabel={t(`${b}.create`)}
            pending={create.isPending}
            error={create.error}
            onCancel={() => { setCreating(false); create.reset() }}
            onSubmit={(input) =>
              create.mutate(input, {
                onSuccess: ({ data, message }) => {
                  setCreating(false)
                  toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
                  void navigate(paths.admin.featureRequest(data.uuid))
                },
              })
            }
          />
        ) : null}
      </Dialog>
    </div>
  )
}
