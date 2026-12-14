import { History, Receipt, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Card, EmptyState, Input, Pagination, SearchField, Select, Table, type TableColumn } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { ListToolbar, QueryState } from '@/features/practice/components'
import { useDebouncedValue } from '@/features/practice/hooks'
import type { Paginated } from '@/features/practice/types'
import { paths } from '@/routes/paths'
import { useAdminBillingAudit, useAdminPayments, useAdminPlans, useAdminSubscribers } from '../adminQueries'
import { AUDIT_TYPES, SUBSCRIBER_STATUSES, type AdminAuditEntry, type AdminPayment, type AdminSubscriber } from '../adminTypes'
import { auditFacts } from './audit'
import { planName } from './names'
import { failureText, formatDay, formatMoney } from '../format'
import { PaymentStatusBadge } from '../History'
import { AccessBadge } from '../StatusPanel'

const PER_PAGE = 15

function Pager({ data, onChange }: { data: Paginated<unknown>; onChange: (page: number) => void }) {
  const { page, last_page, total, per_page } = data.pagination
  return <Pagination page={page} lastPage={last_page} total={total} perPage={per_page} onChange={onChange} />
}

/** Super Admin: advocates and their access — search (name, email, mobile) and filters. Account data only. */
export function Subscribers() {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [plan, setPlan] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const plans = useAdminPlans()
  const query = useAdminSubscribers({ search: q, status, plan, page, per_page: PER_PAGE })
  const language = i18n.resolvedLanguage
  const reset = () => setPage(1)
  const subscriberColumns: TableColumn<AdminSubscriber>[] = [
    {
      key: 'advocate',
      header: t('adminBilling.table.advocate'),
      cell: (subscriber) => (
        <div className="min-w-48">
          <Link to={paths.admin.billingSubscriber(subscriber.uuid)} className="font-medium text-foreground hover:text-primary hover:underline">
            {subscriber.name}
          </Link>
          <p className="text-xs break-words text-muted">{[subscriber.phone, subscriber.email].filter(Boolean).join(' · ')}</p>
        </div>
      ),
    },
    { key: 'plan', header: t('adminBilling.subscribers.plan'), hideBelow: 'md', cell: (subscriber) => <span className="text-muted-strong">{subscriber.access ? (subscriber.access.plan?.name ?? t('billing.overview.noPlan')) : '—'}</span> },
    {
      key: 'ends',
      header: t('adminBilling.table.validUntil'),
      hideBelow: 'sm',
      className: 'whitespace-nowrap',
      cell: (subscriber) =>
        !subscriber.access
          ? '—'
          : subscriber.access.status === 'complimentary'
            ? subscriber.access.complimentary?.expires_at
              ? formatDay(subscriber.access.complimentary.expires_at, language)
              : t('billing.overview.forever')
            : formatDay(subscriber.access.ends_at, language) || '—',
    },
    { key: 'access', header: t('adminBilling.table.access'), align: 'right', cell: (subscriber) => (subscriber.access ? <AccessBadge access={subscriber.access} /> : '—') },
  ]

  return (
    <div className="flex flex-col gap-4" data-testid="billing-subscribers">
      <ListToolbar>
        <SearchField
          label={t('adminBilling.subscribers.search')}
          showLabel
          value={search}
          placeholder={t('adminBilling.subscribers.searchPlaceholder')}
          onChange={(value) => {
            setSearch(value)
            reset()
          }}
          className="sm:col-span-2 lg:w-80"
        />
        <Select
          label={t('adminBilling.subscribers.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            reset()
          }}
        >
          <option value="">{t('adminBilling.subscribers.anyStatus')}</option>
          {SUBSCRIBER_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`billing.status.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t('adminBilling.subscribers.plan')}
          value={plan}
          onChange={(e) => {
            setPlan(e.target.value)
            reset()
          }}
        >
          <option value="">{t('adminBilling.subscribers.anyPlan')}</option>
          {(plans.data?.plans ?? []).map((item) => (
            <option key={item.uuid} value={item.uuid}>
              {planName(item, language)} · {t(`billing.cycles.${item.billing_cycle}`)}
            </option>
          ))}
        </Select>
      </ListToolbar>

      {!query.data ? (
        <QueryState skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={q || status || plan ? Search : Users}
            title={q || status || plan ? t('adminBilling.subscribers.noMatchTitle') : t('adminBilling.subscribers.emptyTitle')}
            description={q || status || plan ? t('adminBilling.subscribers.noMatch') : t('adminBilling.subscribers.empty')}
          />
        </Card>
      ) : (
        <>
          <div data-testid="subscriber-list">
            <Table<AdminSubscriber> caption={t('adminBilling.table.subscribers')} columns={subscriberColumns} rows={query.data.items} rowKey={(row) => row.uuid} />
          </div>
          <Pager data={query.data} onChange={setPage} />
        </>
      )}
    </div>
  )
}

/** Super Admin: payment history of every advocate, with status, search and date filters. */
export function AdminPayments() {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAdminPayments({ search: q, status, from, to, page, per_page: PER_PAGE })
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || status || from || to)
  const paymentColumns: TableColumn<AdminPayment>[] = [
    {
      key: 'advocate',
      header: t('adminBilling.table.advocate'),
      cell: (payment) => (
        <div className="min-w-56">
          {payment.user ? (
            <Link to={paths.admin.billingSubscriber(payment.user.uuid)} className="font-medium text-foreground hover:text-primary hover:underline">
              {payment.user.name}
            </Link>
          ) : (
            <span className="font-medium text-foreground">—</span>
          )}
          <p className="text-xs break-words text-muted">
            {[
              payment.plan.name,
              formatDateTime(payment.paid_at ?? payment.failed_at ?? payment.created_at, language),
              t('adminBilling.payments.gateway', { gateway: payment.gateway }),
              payment.invoice?.number,
              payment.status === 'failed' ? failureText(payment.failure_code, t, i18n.exists) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: t('adminBilling.revenue.amount'),
      align: 'right',
      className: 'whitespace-nowrap',
      cell: (payment) => <span className="font-semibold tabular-nums">{formatMoney(payment.amount_minor, payment.currency, language)}</span>,
    },
    { key: 'status', header: t('adminBilling.payments.status'), align: 'right', cell: (payment) => <PaymentStatusBadge payment={payment} /> },
  ]
  const change = (set: (value: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value)
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-4" data-testid="billing-payments">
      <ListToolbar>
        <SearchField
          label={t('adminBilling.subscribers.search')}
          showLabel
          value={search}
          placeholder={t('adminBilling.subscribers.searchPlaceholder')}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          className="sm:col-span-2 lg:w-80"
        />
        <Select label={t('adminBilling.payments.status')} value={status} onChange={change(setStatus)}>
          <option value="">{t('adminBilling.payments.anyStatus')}</option>
          {(['paid', 'failed', 'created'] as const).map((value) => (
            <option key={value} value={value}>
              {t(`billing.paymentStatus.${value}`)}
            </option>
          ))}
        </Select>
        <Input label={t('adminBilling.payments.from')} type="date" value={from} max={to || undefined} onChange={change(setFrom)} />
        <Input label={t('adminBilling.payments.to')} type="date" value={to} min={from || undefined} onChange={change(setTo)} />
      </ListToolbar>

      {!query.data ? (
        <QueryState skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : Receipt}
            title={filtered ? t('adminBilling.payments.noMatchTitle') : t('adminBilling.payments.emptyTitle')}
            description={filtered ? t('adminBilling.payments.noMatch') : t('adminBilling.payments.empty')}
          />
        </Card>
      ) : (
        <>
          <div data-testid="admin-payment-list">
            <Table<AdminPayment> caption={t('adminBilling.table.payments')} columns={paymentColumns} rows={query.data.items} rowKey={(row) => row.uuid} />
          </div>
          <Pager data={query.data} onChange={setPage} />
        </>
      )}
    </div>
  )
}

export function AuditEntries({ entries, withUser = true }: { entries: AdminAuditEntry[]; withUser?: boolean }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  return (
    <ul className="flex flex-col divide-y divide-border" data-testid="billing-audit-list">
      {entries.map((entry) => (
        <li key={entry.uuid} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
          <p className="text-sm font-medium text-foreground">
            {i18n.exists(`adminBilling.audit.types.${entry.type}`) ? t(`adminBilling.audit.types.${entry.type}`) : entry.type}
            {withUser && entry.user ? (
              <>
                {' · '}
                <Link to={paths.admin.billingSubscriber(entry.user.uuid)} className="text-primary hover:underline">
                  {entry.user.name}
                </Link>
              </>
            ) : null}
          </p>
          {auditFacts(entry, t, language).map((fact) => (
            <p key={fact} className="text-sm break-words text-muted">
              {fact}
            </p>
          ))}
          <p className="text-xs text-muted">
            {[formatDateTime(entry.created_at, language), entry.actor ? t('adminBilling.audit.by', { name: entry.actor.name }) : t('adminBilling.audit.bySystem')].join(' · ')}
          </p>
        </li>
      ))}
    </ul>
  )
}

/** Super Admin: every billing action (plans, settings, access, payments, exports). */
export function BillingAuditLog() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAdminBillingAudit({ search: q, type, page, per_page: PER_PAGE })

  return (
    <div className="flex flex-col gap-4" data-testid="billing-audit">
      <ListToolbar>
        <SearchField
          label={t('adminBilling.subscribers.search')}
          showLabel
          value={search}
          placeholder={t('adminBilling.subscribers.searchPlaceholder')}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          className="sm:col-span-2 lg:w-80"
        />
        <Select
          label={t('adminBilling.audit.type')}
          value={type}
          onChange={(e) => {
            setType(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminBilling.audit.anyType')}</option>
          {AUDIT_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`adminBilling.audit.types.${value}`)}
            </option>
          ))}
        </Select>
      </ListToolbar>
      {!query.data ? (
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={History} title={t('adminBilling.audit.emptyTitle')} description={t('adminBilling.audit.empty')} />
        </Card>
      ) : (
        <>
          <Card className="p-4">
            <AuditEntries entries={query.data.items} />
          </Card>
          <Pager data={query.data} onChange={setPage} />
        </>
      )}
    </div>
  )
}
