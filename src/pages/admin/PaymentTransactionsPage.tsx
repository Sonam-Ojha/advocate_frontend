import { CircleX, RefreshCw, Receipt, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, EmptyState, FilterBar, Input, PageHeader, Pagination, QueryStates, SearchField, Select, useToast, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { FigureList } from '@/features/admin/business/components'
import { DownloadButton, PaymentsTable } from '@/features/admin/payments/components'
import { useMoney, usePaymentLabel, useWhen } from '@/features/admin/payments/format'
import { downloadPaymentsCsv, usePaymentWrite, usePayments, useReconciliation, type PaymentListKind } from '@/features/admin/payments/queries'
import { GATEWAYS, PAYMENT_STATUSES, RECONCILIATION_STATUSES, REFUND_STATES, type PaymentFilters } from '@/features/admin/payments/types'
import { useSubscriptionPlans } from '@/features/admin/subscriptions/queries'
import { formError } from '@/features/auth/formErrors'
import { planName } from '@/features/billing/admin/names'
import { useDebouncedValue } from '@/features/practice/hooks'

/** Super Admin: every payment (Phase 17 §15) with filters, totals, reconciliation and the CSV export. `payments.view`. */
export function TransactionsPage() {
  return <PaymentListPage kind="all" />
}

/** Super Admin: failed payments to review, with the provider's failure code translated. `payments.view`. */
export function FailedPaymentsPage() {
  return <PaymentListPage kind="failed" />
}

function PaymentListPage({ kind }: { kind: PaymentListKind }) {
  const filterPanel = useFilterPanel('payment-list-page-filters')
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = usePaymentLabel()
  const money = useMoney()
  const failed = kind === 'failed'
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [gateway, setGateway] = useState('')
  const [plan, setPlan] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [reconciliation, setReconciliation] = useState('')
  const [refund, setRefund] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const plans = useSubscriptionPlans({}, can('plans.view'))
  const badRange = Boolean(from && to && from > to)
  const filters: PaymentFilters = {
    search: q,
    status: failed ? undefined : status,
    gateway,
    plan,
    from: badRange ? undefined : from,
    to: badRange ? undefined : to,
    reconciliation: failed ? undefined : reconciliation,
    refund: failed ? undefined : refund,
    page,
  }
  const query = usePayments(kind, filters)
  const filtered = Boolean(q || status || gateway || plan || from || to || reconciliation || refund)
  const reset =
    (set: (value: string) => void) =>
    (value: string) => {
      set(value)
      setPage(1)
    }
  const title = t(`adminPayments.lists.${kind}.title`)
  const totals = query.data?.totals
  const currency = query.data?.items[0]?.currency

  return (
    <div className="flex flex-col gap-6" data-testid={`payments-${kind}`}>
      <PageHeader
        title={title}
        actions={
          <>
            {filterPanel.button}
            {can('payments.export') ? (
              <DownloadButton testId="export-payments" onDownload={() => downloadPaymentsCsv({ ...filters, status: failed ? 'failed' : filters.status })}>
                {t('adminPayments.exportCsv')}
              </DownloadButton>
            ) : null}
          </>
        }
      />
      {failed ? <Alert tone="info">{t('adminPayments.lists.failed.retryNote')}</Alert> : null}
      {filterPanel.wrap(
        <FilterBar label={t('adminPayments.filters')}>
          <SearchField
            label={t('adminPayments.search')}
            showLabel
            value={search}
            placeholder={t('adminPayments.searchPlaceholder')}
            onChange={reset(setSearch)}
            className="sm:col-span-2 lg:w-72"
          />
          {failed ? null : (
            <Select label={t('adminPayments.table.status')} value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
              <option value="">{t('adminPayments.any')}</option>
              {PAYMENT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {label('statuses', value)}
                </option>
              ))}
            </Select>
          )}
          <Select label={t('adminPayments.table.provider')} value={gateway} onChange={(e) => reset(setGateway)(e.target.value)}>
            <option value="">{t('adminPayments.any')}</option>
            {GATEWAYS.map((value) => (
              <option key={value} value={value}>
                {label('gateways', value)}
              </option>
            ))}
          </Select>
          {can('plans.view') ? (
            <Select label={t('adminPayments.table.plan')} value={plan} onChange={(e) => reset(setPlan)(e.target.value)}>
              <option value="">{t('adminPayments.any')}</option>
              {(plans.data?.plans ?? []).map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {planName(item, i18n.resolvedLanguage)}
                </option>
              ))}
            </Select>
          ) : null}
          {failed ? null : (
            <>
              <Select label={t('adminPayments.table.refund')} value={refund} onChange={(e) => reset(setRefund)(e.target.value)}>
                <option value="">{t('adminPayments.any')}</option>
                {REFUND_STATES.map((value) => (
                  <option key={value} value={value}>
                    {label('refundStates', value)}
                  </option>
                ))}
              </Select>
              <Select label={t('adminPayments.table.reconciliation')} value={reconciliation} onChange={(e) => reset(setReconciliation)(e.target.value)}>
                <option value="">{t('adminPayments.any')}</option>
                {RECONCILIATION_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {label('reconciliationStatuses', value)}
                  </option>
                ))}
              </Select>
            </>
          )}
          <Input label={t('adminPayments.from')} type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} />
          <Input
            label={t('adminPayments.to')}
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => reset(setTo)(e.target.value)}
            error={badRange ? t('adminPayments.badRange') : undefined}
          />
        </FilterBar>
      )}

      {totals && !failed ? (
        <p className="text-sm text-muted-strong" data-testid="payments-totals">
          {t('adminPayments.lists.totals', { count: totals.count, paid: money(totals.paid_minor, currency), refunded: money(totals.refunded_minor, currency) })}
        </p>
      ) : null}

      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : failed ? CircleX : Receipt}
            title={t(filtered ? 'adminPayments.noMatchTitle' : `adminPayments.lists.${kind}.emptyTitle`)}
            description={t(filtered ? 'adminPayments.noMatch' : `adminPayments.lists.${kind}.empty`)}
          />
        </Card>
      ) : (
        <PaymentsTable
          caption={title}
          rows={query.data.items}
          failed={failed}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}

      {failed ? null : <ReconciliationCard />}
    </div>
  )
}

/** Counts by reconciliation status, the last check and a run over recent payments (`payments.edit`). */
function ReconciliationCard() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const label = usePaymentLabel()
  const when = useWhen()
  const query = useReconciliation()
  const run = usePaymentWrite(() => ({ path: '/admin/payments/reconciliation/run', method: 'POST', body: {} }))
  const start = () =>
    run.mutate(undefined, {
      onSuccess: (result) => {
        const totals = (result.data as { totals?: Record<string, number> }).totals ?? {}
        toast.show({ title: t('adminPayments.reconciliation.done', { checked: totals.checked ?? 0, mismatch: totals.mismatch ?? 0, recovered: totals.recovered ?? 0 }), tone: 'success' })
      },
      onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }),
    })

  return (
    <Card role="region" aria-labelledby="reconciliation-heading" data-testid="reconciliation-card">
      <CardHeader
        id="reconciliation-heading"
        title={t('adminPayments.reconciliation.title')}
        action={
          can('payments.edit') ? (
            <Button variant="secondary" icon={RefreshCw} loading={run.isPending} onClick={start} data-testid="run-reconciliation">
              {t('adminPayments.reconciliation.run')}
            </Button>
          ) : null
        }
      />
      <CardBody>
        {query.data ? (
          <FigureList
            items={[
              ...RECONCILIATION_STATUSES.map((status): [string, string] => [label('reconciliationStatuses', status), String(query.data.counts[status] ?? 0)]),
              [t('adminPayments.reconciliation.lastChecked'), when(query.data.last_checked_at) || t('adminPayments.reconciliation.never')],
            ]}
          />
        ) : (
          <QueryStates inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        )}
      </CardBody>
    </Card>
  )
}
