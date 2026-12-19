import { useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Gift, Infinity as InfinityIcon, MoreHorizontal, RotateCcw, Search, ShieldOff, Timer, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, Card, CardBody, CardHeader, EmptyState, FilterBar, IconButton, Menu, PageHeader, Pagination, QueryStates, SearchField, Select, StatCard, Table, useToast, Badge, type TableColumn, type Tone, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AccountPicker } from '@/features/admin/platform/AccountPicker'
import { platformKeys, useComplimentaryList, useComplimentaryStats } from '@/features/admin/platform/queries'
import { COMPLIMENTARY_STATUSES, type ComplimentaryRow, type ComplimentaryStatus, type PickedAccount } from '@/features/admin/platform/types'
import { AccessActionForm, type AccessPanel } from '@/features/billing/admin/AccessActionForm'
import { useSubscriberAction, type SubscriberAction } from '@/features/billing/adminQueries'
import { formatDay } from '@/features/billing/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

const STATUS_TONE: Record<ComplimentaryStatus, Tone> = { active: 'success', scheduled: 'primary', expired: 'neutral', revoked: 'danger' }
const EXPIRING = ['7', '30', '90'] as const

type Action = { panel: AccessPanel; advocate: { uuid: string; name: string }; row: ComplimentaryRow | null }

/**
 * Super Admin: every complimentary access grant on the platform (Phase 16, docs/COMPLIMENTARY_ACCESS.md) — figures,
 * filters (status, type, expiring soon, search) and the Phase 11 actions (grant, change the expiry, revoke, reactivate)
 * through the same form and endpoints as the subscriber page. Every step needs a reason; nothing is deleted.
 * Account-level data only.
 */
export function ComplimentaryPage() {
  const filterPanel = useFilterPanel('complimentary-page-filters')
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [expiring, setExpiring] = useState('')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<Action | null>(null)
  const [granting, setGranting] = useState(false)
  const q = useDebouncedValue(search.trim())
  const filters = { search: q, status, type, expiring_within: expiring, page }
  const query = useComplimentaryList(filters)
  const stats = useComplimentaryStats()
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || status || type || expiring)
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setPage(1)
  }

  const open = (next: Action) => {
    setGranting(false)
    setAction(next)
  }

  const columns: TableColumn<ComplimentaryRow>[] = [
    {
      key: 'advocate',
      header: t('adminComplimentary.table.advocate'),
      cell: (row) => (
        <div className="min-w-44">
          <p className="font-medium break-words text-foreground">{row.advocate?.name ?? t('adminComplimentary.accountGone')}</p>
          <p className="text-xs break-words text-muted">{[row.advocate?.email, row.advocate?.phone].filter(Boolean).join(' · ')}</p>
        </div>
      ),
    },
    {
      key: 'access',
      header: t('adminComplimentary.table.access'),
      cell: (row) => (
        <div className="flex flex-col items-start gap-1">
          <span className="text-sm whitespace-nowrap text-foreground">{t(`billing.status.complimentary_${row.type}`)}</span>
          <Badge tone={STATUS_TONE[row.status]}>{t(`adminComplimentary.statuses.${row.status}`)}</Badge>
          {row.plan !== undefined ? (
            <span className="text-xs text-muted">{row.plan ? t('adminSubscriptions.complimentary.planLine', { plan: row.plan.name }) : t('adminSubscriptions.complimentary.allFeaturesLine')}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'period',
      header: t('adminComplimentary.table.period'),
      cell: (row) => (
        <div className="text-sm whitespace-nowrap">
          <p className="text-foreground">
            {formatDay(row.starts_at, language)} – {row.expires_at ? formatDay(row.expires_at, language) : t('billing.overview.forever')}
          </p>
          {row.days_left !== null ? <p className="text-xs text-muted">{t('adminComplimentary.daysLeft', { value: row.days_left })}</p> : null}
        </div>
      ),
    },
    {
      key: 'granted',
      header: t('adminComplimentary.table.granted'),
      hideBelow: 'md',
      cell: (row) => (
        <div className="max-w-xs text-xs text-muted">
          <p>{[row.granted_by ? t('adminAiExtra.by', { name: row.granted_by.name }) : null, formatDay(row.created_at, language)].filter(Boolean).join(' · ')}</p>
          <p className="break-words">{t('adminAiExtra.reasonLine', { reason: row.reason })}</p>
          {row.revoked_at ? (
            <p className="break-words text-danger-strong">
              {t('adminComplimentary.revokedLine', { date: formatDay(row.revoked_at, language), name: row.revoked_by?.name ?? '—', reason: row.revoke_reason ?? '' })}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminComplimentary.table.actions')}</span>,
      align: 'right',
      cell: (row) => {
        const advocate = row.advocate
        if (!advocate) return null
        const who = { uuid: advocate.uuid, name: advocate.name }
        const current = row.status === 'active' || row.status === 'scheduled'
        const items = [
          current && can('complimentary.edit')
            ? { key: 'change', label: t('adminBilling.complimentary.change'), icon: CalendarClock, onSelect: () => open({ panel: 'changeComplimentary', advocate: who, row }) }
            : null,
          current && can('complimentary.edit')
            ? { key: 'revoke', label: t('adminBilling.complimentary.revoke'), icon: ShieldOff, danger: true, onSelect: () => open({ panel: 'revoke', advocate: who, row }) }
            : null,
          row.status === 'revoked' && can('complimentary.create')
            ? { key: 'reactivate', label: t('adminBilling.complimentary.reactivate'), icon: RotateCcw, onSelect: () => open({ panel: 'reactivate', advocate: who, row }) }
            : null,
          can('billing.view') ? { key: 'subscriber', label: t('adminComplimentary.openSubscriber'), icon: UserRound, onSelect: () => navigate(paths.admin.billingSubscriber(advocate.uuid)) } : null,
        ]
        if (!items.some(Boolean)) return null
        return <Menu label={t('adminComplimentary.actionsFor', { name: advocate.name })} trigger={<MoreHorizontal size={18} aria-hidden />} items={items} align="right" />
      },
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-complimentary">
      <PageHeader
        title={t('adminComplimentary.title')}
        actions={
          <>
            {filterPanel.button}
            {can('complimentary.create') ? (
              <Button
                icon={Gift}
                onClick={() => {
                  setAction(null)
                  setGranting(true)
                }}
              >
                {t('adminComplimentary.grant')}
              </Button>
            ) : null}
          </>
        }
      />

      {stats.data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="complimentary-stats">
          <StatCard icon={Gift} tone="success" label={t('adminComplimentary.stats.active')} value={stats.data.active} footer={t('adminComplimentary.stats.advocates', { value: stats.data.advocates })} />
          <StatCard icon={InfinityIcon} tone="accent" label={t('adminComplimentary.stats.lifetime')} value={stats.data.lifetime} />
          <StatCard icon={CalendarClock} tone="primary" label={t('adminComplimentary.stats.temporary')} value={stats.data.temporary} />
          <StatCard
            icon={Timer}
            tone="warning"
            label={t('adminComplimentary.stats.expiring30')}
            value={stats.data.expiring_30_days}
            footer={t('adminComplimentary.stats.expiring7', { value: stats.data.expiring_7_days })}
          />
        </div>
      ) : (
        <QueryStates skeleton="cards" isPending={stats.isPending} isError={stats.isError} error={stats.error} onRetry={() => void stats.refetch()} />
      )}
      {stats.data ? (
        <p className="text-xs text-muted" data-testid="complimentary-other-counts">
          {t('adminComplimentary.stats.others', { scheduled: stats.data.scheduled, expired: stats.data.expired, revoked: stats.data.revoked })}
        </p>
      ) : null}

      {granting ? <GrantPicker onPick={(account) => open({ panel: 'grant', advocate: { uuid: account.uuid, name: account.name }, row: null })} onCancel={() => setGranting(false)} /> : null}
      {action ? <ActionPanel key={`${action.panel}-${action.advocate.uuid}-${action.row?.uuid ?? ''}`} action={action} onClose={() => setAction(null)} /> : null}

      {filterPanel.wrap(
        <FilterBar label={t('adminComplimentary.filters')}>
          <SearchField
            label={t('adminComplimentary.search')}
            showLabel
            value={search}
            placeholder={t('adminComplimentary.searchPlaceholder')}
            onChange={reset(setSearch)}
            className="sm:col-span-2 lg:w-80"
          />
          <Select label={t('adminComplimentary.table.status')} value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
            <option value="">{t('adminConsole.anyStatus')}</option>
            {COMPLIMENTARY_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`adminComplimentary.statuses.${value}`)}
              </option>
            ))}
          </Select>
          <Select label={t('adminComplimentary.type')} value={type} onChange={(e) => reset(setType)(e.target.value)}>
            <option value="">{t('adminComplimentary.anyType')}</option>
            <option value="lifetime">{t('adminBilling.complimentary.lifetime')}</option>
            <option value="temporary">{t('adminBilling.complimentary.temporary')}</option>
          </Select>
          <Select label={t('adminComplimentary.expiring')} value={expiring} onChange={(e) => reset(setExpiring)(e.target.value)}>
            <option value="">{t('adminComplimentary.anyExpiry')}</option>
            {EXPIRING.map((value) => (
              <option key={value} value={value}>
                {t('adminComplimentary.expiringWithin', { value })}
              </option>
            ))}
          </Select>
        </FilterBar>
      )}

      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : Gift}
            title={t(filtered ? 'adminConsole.noMatchTitle' : 'adminComplimentary.emptyTitle')}
            description={t(filtered ? 'adminConsole.noMatch' : 'adminComplimentary.empty')}
          />
        </Card>
      ) : (
        <Table<ComplimentaryRow>
          caption={t('adminComplimentary.title')}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}
    </div>
  )
}

/** Step 1 of a new grant: the advocate (the console search; advocates only). */
function GrantPicker({ onPick, onCancel }: { onPick: (account: PickedAccount) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  return (
    <Card role="region" aria-labelledby="complimentary-grant-heading" data-testid="complimentary-grant">
      <CardHeader
        id="complimentary-grant-heading"
        title={t('adminComplimentary.grantTitle')}
        action={<IconButton icon={X} label={t('ui.close')} onClick={onCancel} />}
      />
      <CardBody>
        <AccountPicker label={t('adminComplimentary.advocate')} value={null} onChange={(account) => (account ? onPick(account) : undefined)} only="advocate" testId="grant-picker" />
      </CardBody>
    </Card>
  )
}

/** The Phase 11 form (`AccessActionForm`) and endpoints for one advocate; the list and figures refresh afterwards. */
function ActionPanel({ action, onClose }: { action: Action; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const queryClient = useQueryClient()
  const mutation = useSubscriberAction(action.advocate.uuid)
  const row = action.row

  const submit = (input: SubscriberAction) =>
    mutation.mutate(input, {
      onSuccess: (result) => {
        void queryClient.invalidateQueries({ queryKey: platformKeys.complimentary })
        if (result.message) toast.show({ title: result.message, tone: 'success' })
        onClose()
      },
    })

  return (
    <div className="flex flex-col gap-2" data-testid="complimentary-action">
      <p className="text-sm text-muted">{t('adminComplimentary.actionFor', { name: action.advocate.name })}</p>
      <AccessActionForm
        panel={action.panel}
        current={action.panel === 'changeComplimentary' ? row : null}
        revoked={action.panel === 'reactivate' ? row : null}
        error={mutation.error}
        pending={mutation.isPending}
        onCancel={onClose}
        onSubmit={submit}
      />
    </div>
  )
}
