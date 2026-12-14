import { FileText, FlaskConical, History, RefreshCw, Scale, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, QueryStates, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DisputeDialog, DisputeStatusBadge, DisputeStatusDialog, PaymentStatusBadge, ProviderName, ReconciliationBadge, RefundDialog, RefundStateBadge, RefundItem } from '@/features/admin/payments/components'
import { useMoney, usePaymentLabel, useWhen } from '@/features/admin/payments/format'
import { usePaymentDetail, usePaymentWrite } from '@/features/admin/payments/queries'
import type { PaymentDetail, PaymentDispute } from '@/features/admin/payments/types'
import { Facts } from '@/features/admin/people/components'
import { formError } from '@/features/auth/formErrors'
import { paths } from '@/routes/paths'

const DISPUTABLE = new Set(['paid', 'partially_refunded', 'refunded'])

/**
 * Super Admin: one payment (Phase 17 §15) — every amount, coupon and credit, gateway references, the timeline of
 * provider events, refunds (full or partial with a reason, confirmation and the password again; successful only when the
 * provider confirms), disputes and reconciliation. Account-level data only.
 */
export function PaymentDetailPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const detail = usePaymentDetail(uuid)
  if (!detail.data) {
    return <QueryStates skeleton="detail" isPending={detail.isPending} isError={detail.isError} error={detail.error} onRetry={() => void detail.refetch()} backTo={paths.admin.transactions} />
  }
  return <PaymentView data={detail.data} key={detail.data.payment.uuid} title={t('adminPayments.detail.title', { id: detail.data.payment.uuid.slice(0, 8) })} />
}

type Dialog = 'refund' | 'dispute' | { dispute: PaymentDispute } | null

function PaymentView({ data, title }: { data: PaymentDetail; title: string }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const label = usePaymentLabel()
  const money = useMoney()
  const when = useWhen()
  const [dialog, setDialog] = useState<Dialog>(null)
  const { payment, refundable_minor: refundable } = data
  const currency = payment.currency
  const reconcile = usePaymentWrite(() => ({ path: `/admin/payments/${payment.uuid}/reconcile`, method: 'POST', body: {} }))
  const runReconcile = () =>
    reconcile.mutate(undefined, {
      onSuccess: (result) => {
        const code = (result.data as { code?: string }).code
        toast.show({ title: t('adminPayments.detail.reconciled', { result: label('reconciliationCodes', code) }), tone: 'success' })
      },
      onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }),
    })

  const amounts: [string, ReactNode][] = [
    [t('adminPayments.amounts.base'), money(payment.base_minor, currency)],
    [t('adminPayments.amounts.discount'), payment.discount_minor > 0 ? `− ${money(payment.discount_minor, currency)}` : money(0, currency)],
    [t('adminPayments.amounts.coupon'), payment.coupon ? t('adminPayments.amounts.couponValue', { code: payment.coupon.code, amount: money(payment.coupon.discount_minor, currency) }) : ''],
    [t('adminPayments.amounts.couponStatus'), data.coupon_redemption ? label('redemptionStatuses', data.coupon_redemption.status) : ''],
    [t('adminPayments.amounts.credit'), payment.credit_minor > 0 ? `− ${money(payment.credit_minor, currency)}` : ''],
    [t('adminPayments.amounts.tax'), money(payment.tax_minor, currency)],
    [t('adminPayments.amounts.total'), <strong key="total">{money(payment.amount_minor, currency)}</strong>],
    [t('adminPayments.amounts.refunded'), money(payment.refunded_minor, currency)],
    [t('adminPayments.amounts.refundable'), money(refundable, currency)],
  ]
  const facts: [string, ReactNode][] = [
    [t('adminPayments.table.customer'), payment.customer ? [payment.customer.name, payment.customer.email, payment.customer.phone].filter(Boolean).join(' · ') : t('adminPayments.accountGone')],
    [t('adminPayments.table.plan'), [payment.plan.name ?? payment.plan.code, payment.plan.billing_cycle ? label('cycles', payment.plan.billing_cycle) : null, payment.plan.version ? t('adminPayments.detail.version', { version: payment.plan.version }) : null].filter(Boolean).join(' · ')],
    [t('adminPayments.detail.purpose'), payment.purpose ? label('purposes', payment.purpose) : ''],
    [t('adminPayments.table.provider'), <ProviderName key="provider" gateway={payment.gateway} sandbox={payment.sandbox} />],
    [t('adminPayments.detail.platform'), payment.platform ? label('platforms', payment.platform) : ''],
    [t('adminPayments.detail.reference'), payment.transaction_reference ? <span key="ref" className="font-mono text-xs break-all">{payment.transaction_reference}</span> : ''],
    [t('adminPayments.detail.paymentId'), <span key="id" className="font-mono text-xs break-all">{payment.uuid}</span>],
    [t('adminPayments.table.refund'), <RefundStateBadge key="refund" state={payment.refund_status} />],
    [t('adminPayments.detail.failure'), payment.failure_code ? label('failureCodes', payment.failure_code) : ''],
    [
      t('adminPayments.table.reconciliation'),
      <span key="rec" className="inline-flex flex-wrap items-center gap-2">
        <ReconciliationBadge status={payment.reconciliation.status} />
        {payment.reconciliation.code ? <span className="text-xs text-muted">{label('reconciliationCodes', payment.reconciliation.code)}</span> : null}
        {payment.reconciliation.checked_at ? <span className="text-xs text-muted">{when(payment.reconciliation.checked_at)}</span> : null}
      </span>,
    ],
  ]
  const timeline = [
    { key: 'created', label: t('adminPayments.timeline.created'), at: payment.created_at, detail: null as string | null },
    { key: 'paid', label: t('adminPayments.timeline.paid'), at: payment.paid_at, detail: null },
    { key: 'failed', label: t('adminPayments.timeline.failed'), at: payment.failed_at, detail: payment.failure_code ? label('failureCodes', payment.failure_code) : null },
    { key: 'cancelled', label: t('adminPayments.timeline.cancelled'), at: payment.cancelled_at, detail: null },
    ...data.events.map((event, index) => ({
      key: `event-${index}`,
      label: label('eventTypes', event.type.replace(/\./g, '_')),
      at: event.received_at,
      detail: label('eventOutcomes', event.outcome),
    })),
  ]
    .filter((item) => item.at)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)))

  return (
    <div className="flex flex-col gap-6" data-testid="payment-detail">
      <PageHeader
        title={title}
        description={payment.customer?.name ?? t('adminPayments.accountGone')}
        breadcrumbs={[{ label: t('adminPayments.lists.all.title'), to: paths.admin.transactions }]}
        meta={<PaymentStatusBadge status={payment.status} />}
        actions={
          <div className="flex flex-wrap gap-2" data-testid="payment-actions">
            {payment.invoice && can('invoices.view') ? (
              <ButtonLink to={paths.admin.invoice(payment.invoice.uuid)} variant="secondary" icon={FileText}>
                {t('adminPayments.detail.openInvoice', { number: payment.invoice.number })}
              </ButtonLink>
            ) : null}
            {can('payments.edit') ? (
              <Button variant="secondary" icon={RefreshCw} loading={reconcile.isPending} onClick={runReconcile} data-testid="reconcile-payment">
                {t('adminPayments.detail.reconcile')}
              </Button>
            ) : null}
            {can('payments.edit') && DISPUTABLE.has(payment.status) ? (
              <Button variant="secondary" icon={Scale} onClick={() => setDialog('dispute')}>
                {t('adminPayments.dispute.record')}
              </Button>
            ) : null}
            {can('payments.refund') && refundable > 0 ? (
              <Button variant="danger" icon={Undo2} onClick={() => setDialog('refund')} data-testid="open-refund">
                {t('adminPayments.refund.open')}
              </Button>
            ) : null}
          </div>
        }
      />

      {payment.sandbox ? (
        <Alert tone="info" title={t('adminPayments.detail.sandboxTitle')}>
          <span className="inline-flex items-center gap-1">
            <FlaskConical size={14} aria-hidden />
            {t('adminPayments.detail.sandboxNotice')}
          </span>
        </Alert>
      ) : null}
      {payment.reconciliation.status === 'mismatch' ? <Alert tone="danger">{t('adminPayments.detail.mismatchNotice')}</Alert> : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="payment-amounts-heading">
          <CardHeader id="payment-amounts-heading" title={t('adminPayments.detail.amounts')} />
          <CardBody>
            <Facts items={amounts} testId="payment-amounts" />
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="payment-facts-heading">
          <CardHeader id="payment-facts-heading" title={t('adminPayments.detail.details')} />
          <CardBody>
            <Facts items={facts} testId="payment-facts" />
          </CardBody>
        </Card>
      </div>

      <Card role="region" aria-labelledby="payment-refunds-heading">
        <CardHeader id="payment-refunds-heading" title={t('adminPayments.detail.refunds')} description={t('adminPayments.detail.refundsHelp')} />
        <CardBody>
          {data.refunds.length === 0 ? (
            <EmptyState icon={Undo2} title={t('adminPayments.detail.noRefunds')} as="h3" className="py-6" />
          ) : (
            <ul className="flex flex-col divide-y divide-border" data-testid="payment-refunds">
              {data.refunds.map((refund) => (
                <RefundItem key={refund.uuid} refund={refund} currency={currency} />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card role="region" aria-labelledby="payment-disputes-heading">
        <CardHeader id="payment-disputes-heading" title={t('adminPayments.detail.disputes')} description={t('adminPayments.detail.disputesHelp')} />
        <CardBody>
          {data.disputes.length === 0 ? (
            <EmptyState icon={Scale} title={t('adminPayments.detail.noDisputes')} as="h3" className="py-6" />
          ) : (
            <ul className="flex flex-col divide-y divide-border" data-testid="payment-disputes">
              {data.disputes.map((dispute) => (
                <li key={dispute.uuid} className="flex flex-wrap items-center gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 basis-full sm:flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <DisputeStatusBadge status={dispute.status} />
                      <span className="font-medium text-foreground">{dispute.amount_minor !== null ? money(dispute.amount_minor, dispute.currency) : t('adminPayments.dispute.noAmount')}</span>
                      <Badge tone="neutral">{label('disputeSources', dispute.source)}</Badge>
                    </p>
                    <p className="text-xs break-words text-muted">
                      {[dispute.reason_code, dispute.provider_reference, when(dispute.opened_at), dispute.resolved_at ? t('adminPayments.dispute.resolved', { date: when(dispute.resolved_at) }) : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {dispute.notes ? <p className="mt-1 text-sm break-words whitespace-pre-line text-foreground">{dispute.notes}</p> : null}
                  </div>
                  {can('payments.edit') ? (
                    <Button size="sm" variant="secondary" onClick={() => setDialog({ dispute })}>
                      {t('adminPayments.dispute.update')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card role="region" aria-labelledby="payment-timeline-heading">
        <CardHeader id="payment-timeline-heading" title={t('adminPayments.detail.timeline')} description={t('adminPayments.detail.timelineHelp')} />
        <CardBody>
          {timeline.length === 0 ? (
            <EmptyState icon={History} title={t('adminPayments.detail.noEvents')} as="h3" className="py-6" />
          ) : (
            <ol className="flex flex-col divide-y divide-border" data-testid="payment-timeline">
              {timeline.map((item) => (
                <li key={item.key} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 basis-full font-medium text-foreground sm:flex-1">{item.label}</span>
                  {item.detail ? <Badge tone="neutral">{item.detail}</Badge> : null}
                  <span className="text-xs whitespace-nowrap text-muted">{when(item.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>

      {dialog === 'refund' ? <RefundDialog payment={payment} refundableMinor={refundable} onClose={() => setDialog(null)} /> : null}
      {dialog === 'dispute' ? <DisputeDialog payment={payment} onClose={() => setDialog(null)} /> : null}
      {dialog && typeof dialog === 'object' ? <DisputeStatusDialog dispute={dialog.dispute} onClose={() => setDialog(null)} /> : null}
    </div>
  )
}
