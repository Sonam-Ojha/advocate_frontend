import { Scale, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, Select, TabPanel, Tabs } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DisputeStatusBadge, DisputeStatusDialog, RefundItem } from '@/features/admin/payments/components'
import { useMoney, usePaymentLabel, useWhen } from '@/features/admin/payments/format'
import { useDisputes, useRefunds } from '@/features/admin/payments/queries'
import { DISPUTE_STATUSES, REFUND_STATUSES, type PaymentDispute } from '@/features/admin/payments/types'
import { paths } from '@/routes/paths'

const TABS = ['refunds', 'disputes'] as const
type RefundsTab = (typeof TABS)[number]

/**
 * Super Admin: refunds and disputes (Phase 17 §15). A refund is created from its payment; here its status is followed
 * (successful only when the provider confirms) and checked again. Disputes come from provider webhooks or are recorded
 * by an admin. The tab lives in `?tab=`. `payments.view`.
 */
export function PaymentRefundsPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab') as RefundsTab | null
  const tab: RefundsTab = wanted && TABS.includes(wanted) ? wanted : 'refunds'
  const label = t('adminPayments.refunds.tabs')
  return (
    <div className="flex flex-col gap-6" data-testid="payment-refunds-page">
      <PageHeader title={t('adminPayments.refunds.title')} description={t('adminPayments.refunds.description')} />
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: t(`adminPayments.refunds.${value}`) }))}
        onChange={(value) =>
          setParams(
            (current) => {
              const next = new URLSearchParams(current)
              if (value === 'refunds') next.delete('tab')
              else next.set('tab', value)
              return next
            },
            { replace: true },
          )
        }
      />
      <TabPanel label={label} value={tab}>
        {tab === 'refunds' ? <RefundList /> : <DisputeList />}
      </TabPanel>
    </div>
  )
}

function RefundList() {
  const { t } = useTranslation()
  const label = usePaymentLabel()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const query = useRefunds({ status, page })
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">{t('adminPayments.refunds.providerNote')}</Alert>
      <FilterBar label={t('adminPayments.filters')}>
        <Select
          label={t('adminPayments.table.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminPayments.any')}</option>
          {REFUND_STATUSES.map((value) => (
            <option key={value} value={value}>
              {label('refundStatuses', value)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Undo2}
            title={t(status ? 'adminPayments.noMatchTitle' : 'adminPayments.refunds.emptyTitle')}
            description={t(status ? 'adminPayments.noMatch' : 'adminPayments.refunds.empty')}
          />
        </Card>
      ) : (
        <Card>
          <CardBody className="flex flex-col gap-4">
            <ul className="flex flex-col divide-y divide-border" data-testid="refund-list">
              {query.data.items.map((refund) => (
                <RefundItem key={refund.uuid} refund={refund} currency={refund.currency} showPayment />
              ))}
            </ul>
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          </CardBody>
        </Card>
      )}
    </div>
  )
}

function DisputeList() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const label = usePaymentLabel()
  const money = useMoney()
  const when = useWhen()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<PaymentDispute | null>(null)
  const query = useDisputes({ status, page })
  return (
    <div className="flex flex-col gap-4">
      <FilterBar label={t('adminPayments.filters')}>
        <Select
          label={t('adminPayments.table.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminPayments.any')}</option>
          {DISPUTE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {label('disputeStatuses', value)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Scale}
            title={t(status ? 'adminPayments.noMatchTitle' : 'adminPayments.refunds.disputesEmptyTitle')}
            description={t(status ? 'adminPayments.noMatch' : 'adminPayments.refunds.disputesEmpty')}
          />
        </Card>
      ) : (
        <Card>
          <CardBody className="flex flex-col gap-4">
            <ul className="flex flex-col divide-y divide-border" data-testid="dispute-list">
              {query.data.items.map((dispute) => (
                <li key={dispute.uuid} className="flex flex-wrap items-center gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 basis-full sm:flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <DisputeStatusBadge status={dispute.status} />
                      <span className="font-medium text-foreground">{dispute.amount_minor !== null ? money(dispute.amount_minor, dispute.currency) : t('adminPayments.dispute.noAmount')}</span>
                      <Badge tone="neutral">{label('disputeSources', dispute.source)}</Badge>
                    </p>
                    <p className="text-xs break-words text-muted">
                      {[dispute.payment?.customer?.name, dispute.reason_code, label('gateways', dispute.gateway ?? 'none'), when(dispute.opened_at)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {dispute.payment ? (
                      <ButtonLink size="sm" variant="ghost" to={paths.admin.payment(dispute.payment.uuid)}>
                        {t('adminPayments.refund.openPayment')}
                      </ButtonLink>
                    ) : null}
                    {can('payments.edit') ? (
                      <Button size="sm" variant="secondary" onClick={() => setEditing(dispute)}>
                        {t('adminPayments.dispute.update')}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          </CardBody>
        </Card>
      )}
      {editing ? <DisputeStatusDialog dispute={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}
