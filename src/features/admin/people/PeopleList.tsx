import { BadgeCheck, Clock, Download, LogOut, RotateCcw, Search, ShieldAlert, ShieldBan, Users, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  FilterBar,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  SearchField,
  TabPanel,
  Tabs,
  Select,
  Table,
  Textarea,
  useToast,
  type TableColumn,
} from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { apiBlob, saveBlob } from '@/lib/api/client'
import { paths } from '@/routes/paths'
import { useAdminAccess } from '../access'
import { queryString } from '../queries'
import { AccountStatusBadge, VerificationBadge } from './components'
import { useLabel } from './format'
import { useBulkAction, usePeople } from './queries'
import { ACCESS_FILTERS, ACCOUNT_STATUSES, VERIFICATION_FILTERS, type AdvocateRow, type BulkResult, type ClientRow, type PeopleKind, type PersonRow } from './types'

type BulkAction = 'suspend' | 'restore' | 'revoke_sessions'

const isAdvocate = (row: PersonRow): row is AdvocateRow => 'verification_status' in row

type VerificationCounts = Record<'all' | (typeof VERIFICATION_FILTERS)[number], number>
const VERIFICATION_ICONS = { unverified: ShieldAlert, pending: Clock, verified: BadgeCheck } as const

/**
 * Super Admin: the advocate or client list (Phase 16, group A). Search by name, email, phone (and enrollment number
 * for advocates), filters, row selection with bulk suspend / restore / sign out everywhere (reason required, password
 * asked again by the client when the server needs it) and the CSV export of the filtered list.
 */
export function PeopleList({ kind }: { kind: PeopleKind }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const label = useLabel()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [params] = useSearchParams()
  const [verification, setVerification] = useState(() => {
    const value = params.get('verification') ?? ''
    return (VERIFICATION_FILTERS as readonly string[]).includes(value) ? value : ''
  })
  const [access, setAccess] = useState('')
  const [reported, setReported] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Map<string, string>>(new Map())
  const [bulk, setBulk] = useState<BulkAction | null>(null)
  const [result, setResult] = useState<{ message: string; data: BulkResult; names: Map<string, string> } | null>(null)
  const [exporting, setExporting] = useState(false)
  const q = useDebouncedValue(search.trim())
  const advocates = kind === 'advocates'
  const filters = advocates ? { search: q, status, verification, access, from, to, sort } : { search: q, status, reported, from, to, sort }
  const query = usePeople(kind, { ...filters, page })
  const counts = advocates ? (query.data as { verification_counts?: VerificationCounts } | undefined)?.verification_counts : undefined
  const canBulk = can(`${kind}.suspend`)
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || status || verification || access || reported || from || to)
  const detailPath = (uuid: string) => (advocates ? paths.admin.advocate(uuid) : paths.admin.client(uuid))

  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      saveBlob(await apiBlob(`/admin/${kind}/export${queryString(filters)}`), `${kind}.csv`)
    } catch (error) {
      toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' })
    } finally {
      setExporting(false)
    }
  }

  const rows: PersonRow[] = query.data?.items ?? []
  const allOnPage = rows.length > 0 && rows.every((row) => selected.has(row.uuid))
  const toggle = (row: PersonRow) =>
    setSelected((current) => {
      const next = new Map(current)
      if (next.has(row.uuid)) next.delete(row.uuid)
      else next.set(row.uuid, row.name)
      return next
    })
  const togglePage = () =>
    setSelected((current) => {
      const next = new Map(current)
      for (const row of rows) {
        if (allOnPage) next.delete(row.uuid)
        else next.set(row.uuid, row.name)
      }
      return next
    })

  const columns: TableColumn<PersonRow>[] = [
    ...(canBulk
      ? [
          {
            key: 'select',
            header: (
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={allOnPage}
                onChange={togglePage}
                aria-label={t('adminPeople.list.selectPage')}
              />
            ),
            cell: (row: PersonRow) => (
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={selected.has(row.uuid)}
                onChange={() => toggle(row)}
                aria-label={t('adminPeople.list.select', { name: row.name })}
              />
            ),
          },
        ]
      : []),
    {
      key: 'name',
      header: t('adminPeople.list.name'),
      cell: (row) => (
        <div className="min-w-48">
          <p className="flex flex-wrap items-center gap-2">
            <Link to={detailPath(row.uuid)} className="font-medium text-primary hover:underline">
              {row.name}
            </Link>
            {isAdvocate(row) && row.has_admin_access ? <Badge tone="accent">{t('adminPeople.adminAccess')}</Badge> : null}
          </p>
          <p className="text-xs break-words text-muted">{[row.email, row.phone].filter(Boolean).join(' · ')}</p>
        </div>
      ),
    },
    ...(advocates
      ? ([
          {
            key: 'enrollment',
            header: t('adminPeople.list.enrollment'),
            hideBelow: 'lg',
            cell: (row) =>
              isAdvocate(row) ? (
                <div>
                  <p className="text-foreground">{row.enrollment_number ?? '—'}</p>
                  {row.bar_council ? <p className="text-xs text-muted">{row.bar_council}</p> : null}
                </div>
              ) : null,
          },
          { key: 'verification', header: t('adminPeople.list.verification'), cell: (row) => (isAdvocate(row) ? <VerificationBadge status={row.verification_status} /> : null) },
          {
            key: 'access',
            header: t('adminPeople.list.access'),
            hideBelow: 'md',
            cell: (row) => (isAdvocate(row) ? <span className="text-muted-strong">{label('adminPeople.accessStates', row.access_status)}</span> : null),
          },
          {
            key: 'counts',
            header: t('adminPeople.list.casesClients'),
            hideBelow: 'lg',
            align: 'right',
            cell: (row) => (isAdvocate(row) ? <span className="text-muted-strong">{`${row.cases ?? '—'} / ${row.clients ?? '—'}`}</span> : null),
          },
        ] satisfies TableColumn<PersonRow>[])
      : ([
          { key: 'linked', header: t('adminPeople.list.linkedAdvocates'), align: 'right', hideBelow: 'md', cell: (row) => <span>{(row as ClientRow).linked_advocates}</span> },
          {
            key: 'reports',
            header: t('adminPeople.list.openReports'),
            align: 'right',
            cell: (row) => {
              const count = (row as ClientRow).open_reports
              return count > 0 ? <Badge tone="warning">{count}</Badge> : <span className="text-muted">0</span>
            },
          },
        ] satisfies TableColumn<PersonRow>[])),
    { key: 'status', header: t('adminPeople.list.status'), cell: (row) => <AccountStatusBadge status={row.status} /> },
    {
      key: 'joined',
      header: t('adminPeople.list.joined'),
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div className="text-xs text-muted">
          <p>{formatDateTime(row.created_at, language)}</p>
          <p>{row.last_login_at ? t('adminPeople.list.lastSignIn', { date: formatDateTime(row.last_login_at, language) }) : t('adminPeople.list.neverSignedIn')}</p>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid={`admin-${kind}`}>
      <PageHeader
        title={t(`adminPeople.${kind}.title`)}
        description={t(`adminPeople.${kind}.description`)}
        actions={
          can(`${kind}.export`) ? (
            <Button variant="secondary" icon={Download} loading={exporting} onClick={() => void exportCsv()}>
              {t('adminPeople.list.export')}
            </Button>
          ) : null
        }
      />

      {advocates ? (
        <Tabs
          label={t('adminPeople.list.verification')}
          value={verification || 'all'}
          onChange={(value) => change(setVerification)(value === 'all' ? '' : value)}
          items={[
            { value: 'all', label: t('adminPeople.list.allVerification'), icon: Users, count: counts?.all },
            ...VERIFICATION_FILTERS.map((value) => ({ value, label: t(`peopleAccount.verificationStates.${value}`), icon: VERIFICATION_ICONS[value], count: counts?.[value] })),
          ]}
        />
      ) : null}

      <TabPanel label={t('adminPeople.list.verification')} value={verification || 'all'} className="flex flex-col gap-6">
      <FilterBar label={t('adminPeople.list.filters')}>
        <SearchField
          label={t('adminPeople.list.search')}
          showLabel
          value={search}
          placeholder={t(`adminPeople.${kind}.searchPlaceholder`)}
          onChange={change(setSearch)}
          className="sm:col-span-2 lg:w-80"
        />
        <Select label={t('adminPeople.list.status')} value={status} onChange={(e) => change(setStatus)(e.target.value)}>
          <option value="">{t('adminConsole.anyStatus')}</option>
          {ACCOUNT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`adminPeople.accountStatuses.${value}`)}
            </option>
          ))}
        </Select>
        {advocates ? (
          <>
            <Select label={t('adminPeople.list.access')} value={access} onChange={(e) => change(setAccess)(e.target.value)}>
              <option value="">{t('adminPeople.list.any')}</option>
              {ACCESS_FILTERS.map((value) => (
                <option key={value} value={value}>
                  {t(`adminPeople.accessStates.${value}`)}
                </option>
              ))}
            </Select>
          </>
        ) : (
          <Select label={t('adminPeople.list.reported')} value={reported} onChange={(e) => change(setReported)(e.target.value)}>
            <option value="">{t('adminPeople.list.any')}</option>
            <option value="1">{t('adminPeople.list.reportedYes')}</option>
            <option value="0">{t('adminPeople.list.reportedNo')}</option>
          </Select>
        )}
        <Input label={t('adminPeople.list.joinedFrom')} type="date" value={from} max={to || undefined} onChange={(e) => change(setFrom)(e.target.value)} />
        <Input label={t('adminPeople.list.joinedTo')} type="date" value={to} min={from || undefined} onChange={(e) => change(setTo)(e.target.value)} />
        <Select label={t('adminPeople.list.sort')} value={sort} onChange={(e) => change(setSort)(e.target.value)}>
          <option value="">{t('adminPeople.list.sorts.joined')}</option>
          <option value="name">{t('adminPeople.list.sorts.name')}</option>
          <option value="last_sign_in">{t('adminPeople.list.sorts.last_sign_in')}</option>
        </Select>
      </FilterBar>

      {result ? (
        <Alert tone={result.data.skipped > 0 ? 'warning' : 'success'} role="status">
          <div className="flex flex-col gap-2" data-testid="bulk-result">
            <p className="font-medium">{result.message}</p>
            {result.data.results
              .filter((item) => item.result === 'skipped')
              .map((item) => (
                <p key={item.uuid} className="text-sm">
                  {t('adminPeople.bulk.skippedItem', { name: result.names.get(item.uuid) ?? item.uuid, reason: label('adminPeople.bulk.codes', item.code ?? 'refused') })}
                </p>
              ))}
            <Button variant="ghost" size="sm" icon={X} className="self-start" onClick={() => setResult(null)}>
              {t('ui.close')}
            </Button>
          </div>
        </Alert>
      ) : null}

      {canBulk && selected.size > 0 ? (
        <Card className="flex flex-wrap items-center gap-2 p-3" data-testid="bulk-bar" role="region" aria-label={t('adminPeople.bulk.label')}>
          <p className="min-w-0 basis-full text-sm font-medium text-foreground sm:flex-1">{t('adminPeople.bulk.selected', { count: selected.size })}</p>
          <Button size="sm" variant="danger" icon={ShieldBan} onClick={() => setBulk('suspend')}>
            {t('adminPeople.actions.suspend')}
          </Button>
          <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => setBulk('restore')}>
            {t('adminPeople.actions.restore')}
          </Button>
          <Button size="sm" variant="secondary" icon={LogOut} onClick={() => setBulk('revoke_sessions')}>
            {t('adminPeople.actions.revokeSessions')}
          </Button>
          <Button size="sm" variant="ghost" icon={X} onClick={() => setSelected(new Map())}>
            {t('adminPeople.bulk.clear')}
          </Button>
        </Card>
      ) : null}

      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : Users}
            title={t(filtered ? 'adminConsole.noMatchTitle' : `adminPeople.${kind}.emptyTitle`)}
            description={t(filtered ? 'adminConsole.noMatch' : `adminPeople.${kind}.empty`)}
          />
        </Card>
      ) : (
        <Table<PersonRow>
          caption={t(`adminPeople.${kind}.title`)}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination
              page={query.data.pagination.page}
              lastPage={query.data.pagination.last_page}
              total={query.data.pagination.total}
              perPage={query.data.pagination.per_page}
              onChange={setPage}
            />
          }
        />
      )}

      {bulk ? (
        <BulkDialog
          kind={kind}
          action={bulk}
          selected={selected}
          onClose={() => setBulk(null)}
          onDone={(message, data) => {
            setResult({ message, data, names: new Map(selected) })
            setSelected(new Map())
            setBulk(null)
          }}
        />
      ) : null}
      </TabPanel>
    </div>
  )
}

function BulkDialog({
  kind,
  action,
  selected,
  onClose,
  onDone,
}: {
  kind: PeopleKind
  action: BulkAction
  selected: Map<string, string>
  onClose: () => void
  onDone: (message: string, data: BulkResult) => void
}) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  const write = useBulkAction(kind)
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(
      { action, users: [...selected.keys()], reason: reason.trim() },
      { onSuccess: ({ data, message }) => onDone(message ?? t('adminConsole.saved'), data) },
    )
  }
  return (
    <Dialog
      open
      title={t(`adminPeople.bulk.titles.${action}`, { count: selected.size })}
      description={t(`adminPeople.bulk.help.${action}`)}
      closeLabel={t('ui.close')}
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="bulk-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Textarea label={t('adminConsole.reason')} hint={t('adminPeople.reasonHint')} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} error={errors.reason} required />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" variant={action === 'restore' ? 'primary' : 'danger'} loading={write.isPending} disabled={reason.trim().length < 3}>
            {t('adminConsole.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
