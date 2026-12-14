import { Check, Search, UserX, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Button, Card, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, Select, Table, TabPanel, Tabs, type TableColumn } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'
import { useAdminAccess } from '../access'
import { AdminActionDialog, DeletionStatusBadge } from './components'
import { useDeletionRequests } from './queries'
import { DELETION_STATUSES, type AdminDeletionRequest, type PeopleKind } from './types'

/**
 * Super Admin: account deletion requests of advocates and clients (Phase 16). Approval only deactivates the account —
 * no data is erased — and the page says so; a decline sends the response to the account holder.
 */
export function DeletionRequestsView() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const kinds = (['advocates', 'clients'] as const).filter((kind) => can(`${kind}.view`))
  const [tab, setTab] = useState<PeopleKind>(kinds[0] ?? 'advocates')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-deletion-requests">
      <PageHeader title={t('adminPeople.deletion.title')} description={t('adminPeople.deletion.description')} />
      <Alert tone="info">{t('adminPeople.deletion.noErasure')}</Alert>
      {kinds.length === 0 ? (
        <Card>
          <EmptyState icon={UserX} title={t('adminPeople.deletion.noAccessTitle')} description={t('adminPeople.deletion.noAccess')} />
        </Card>
      ) : kinds.length === 1 ? (
        <DeletionList kind={kinds[0]} />
      ) : (
        <>
          <Tabs<PeopleKind>
            label={t('adminPeople.deletion.title')}
            value={tab}
            onChange={setTab}
            items={kinds.map((kind) => ({ value: kind, label: t(`adminPeople.${kind}.title`) }))}
          />
          <TabPanel label={t('adminPeople.deletion.title')} value={tab}>
            <DeletionList key={tab} kind={tab} />
          </TabPanel>
        </>
      )}
    </div>
  )
}

function DeletionList({ kind }: { kind: PeopleKind }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const [status, setStatus] = useState('pending')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<{ type: 'approve' | 'decline'; request: AdminDeletionRequest } | null>(null)
  const query = useDeletionRequests(kind, { status, page }, true)
  const counts = query.data?.counts ?? {}
  const canDecide = can(`${kind}.edit`)
  const language = i18n.resolvedLanguage

  const columns: TableColumn<AdminDeletionRequest>[] = [
    {
      key: 'account',
      header: t('adminPeople.deletion.account'),
      cell: (row) => (
        <div className="min-w-48">
          {row.account ? (
            <Link to={kind === 'advocates' ? paths.admin.advocate(row.account.uuid) : paths.admin.client(row.account.uuid)} className="font-medium text-primary hover:underline">
              {row.account.name}
            </Link>
          ) : (
            <span>—</span>
          )}
          <p className="text-xs break-words text-muted">{row.account?.email ?? row.account?.phone ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: t('adminPeople.deletion.reason'),
      cell: (row) => (
        <div className="max-w-md">
          <p className="break-words text-foreground">{row.reason ?? t('adminPeople.deletion.noReason')}</p>
          {row.response ? <p className="text-xs break-words text-muted">{t('adminPeople.deletion.responseLine', { text: row.response })}</p> : null}
        </div>
      ),
    },
    {
      key: 'requested',
      header: t('adminPeople.deletion.requested'),
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="text-xs text-muted">
          <p>{formatDateTime(row.requested_at, language)}</p>
          {row.decided_by ? <p>{t('adminPeople.verification.decidedBy', { name: row.decided_by.name })}</p> : null}
        </div>
      ),
    },
    { key: 'status', header: t('adminPeople.list.status'), cell: (row) => <DeletionStatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminPeople.actions.title')}</span>,
      align: 'right',
      cell: (row) =>
        canDecide && row.status === 'pending' ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="secondary" icon={X} onClick={() => setAction({ type: 'decline', request: row })} aria-label={t('adminPeople.deletion.declineFor', { name: row.account?.name ?? '' })}>
              {t('adminPeople.deletion.decline')}
            </Button>
            <Button size="sm" variant="danger" icon={Check} onClick={() => setAction({ type: 'approve', request: row })} aria-label={t('adminPeople.deletion.approveFor', { name: row.account?.name ?? '' })}>
              {t('adminPeople.deletion.approve')}
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <div className="flex flex-col gap-4" data-testid={`deletion-${kind}`}>
      <FilterBar label={t('adminPeople.list.filters')}>
        <Select
          label={t('adminPeople.list.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminConsole.anyStatus')}</option>
          {DELETION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {`${t(`peopleAccount.deletionStatuses.${value}`)} (${counts[value] ?? 0})`}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={status ? Search : UserX} title={t('adminPeople.deletion.emptyTitle')} description={t('adminPeople.deletion.empty')} />
        </Card>
      ) : (
        <Table<AdminDeletionRequest>
          caption={t(`adminPeople.${kind}.title`)}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}
      {action ? (
        <AdminActionDialog
          title={t(`adminPeople.deletion.titles.${action.type}`, { name: action.request.account?.name ?? '' })}
          description={t(`adminPeople.deletion.help.${action.type}`)}
          notice={action.type === 'approve' ? <Alert tone="warning">{t('adminPeople.deletion.approveNotice')}</Alert> : undefined}
          path={`/admin/${kind}/deletion-requests/${action.request.uuid}/${action.type}`}
          fields={[
            {
              name: 'response',
              label: t('adminPeople.deletion.response'),
              required: action.type === 'decline',
              minLength: 3,
              hint: t('adminPeople.deletion.responseHint'),
            },
          ]}
          danger={action.type === 'approve'}
          onClose={() => setAction(null)}
        />
      ) : null}
    </div>
  )
}
