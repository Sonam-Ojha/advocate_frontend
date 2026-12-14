import { Ban, CircleCheck, CircleX, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, ConfirmDialog, PageHeader, useToast } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { failureText, formatMoney } from '@/features/billing/format'
import { PaymentStatusBadge } from '@/features/billing/History'
import { useCancelPayment, usePayment, useSimulatePayment, useSubscription, useVerifyPayment } from '@/features/billing/queries'
import type { BillingPayment } from '@/features/billing/types'
import { DetailList, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

/**
 * Advocate: one payment (Phase 11, Phase 17) — what is being paid with the full breakdown, its state and the next
 * step. An unfinished payment can be checked with the server ("verify status": the server asks the gateway; the
 * client never marks a payment paid) or cancelled. With the development sandbox the outcome is simulated here (the
 * server runs it through the real signed-webhook path); no money moves. A real gateway's checkout is not built
 * yet and the page says so.
 */
export function SubscriptionPaymentPage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const payment = usePayment(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="subscription-payment">
      <PageHeader
        title={t('billing.payment.title')}
        breadcrumbs={[
          { label: t('billing.title'), to: paths.advocate.subscription() },
          { label: t('billing.tabs.payments'), to: paths.advocate.subscription('payments') },
        ]}
      />
      {!payment.data ? (
        <QueryState isPending={payment.isPending} isError={payment.isError} error={payment.error} onRetry={() => void payment.refetch()} skeleton="detail" />
      ) : (
        <PaymentCard payment={payment.data.payment} />
      )}
    </div>
  )
}

function PaymentCard({ payment }: { payment: BillingPayment }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const money = (minor: number) => formatMoney(minor, payment.currency, language)
  const credit = payment.credit_minor ?? 0
  const couponDiscount = payment.coupon?.discount_minor ?? 0
  const planDiscount = Math.max(0, payment.discount_minor - couponDiscount - credit)

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <Card role="region" aria-labelledby="payment-summary-heading">
        <CardHeader id="payment-summary-heading" title={t('billing.payment.summary')} action={<PaymentStatusBadge payment={payment} />} />
        <CardBody className="flex flex-col gap-5">
          <DetailList
            items={[
              { label: t('billing.payments.plan'), value: payment.plan.name },
              { label: t('billing.payment.cycle'), value: payment.plan.billing_cycle ? t(`billing.cycles.${payment.plan.billing_cycle}`) : null },
              { label: t('billing.payment.purpose'), value: t(`billing.purpose.${payment.purpose === 'renewal' ? 'renewal' : payment.purpose === 'upgrade' ? 'upgrade' : 'new'}`) },
              { label: t('billing.payment.started'), value: formatDateTime(payment.created_at, language) },
              { label: t('billing.payment.reference'), value: <span className="font-mono text-xs">{payment.uuid}</span>, wide: true },
            ]}
          />
          <dl className="flex flex-col gap-2 border-t border-border pt-4 text-sm" data-testid="payment-breakdown">
            {[
              ['base', t('billing.payment.price'), money(payment.base_minor)],
              ...(planDiscount > 0 || (!payment.coupon && credit === 0) ? [['discount', t('billing.payment.discount'), planDiscount > 0 ? `− ${money(planDiscount)}` : money(0)]] : []),
              ...(payment.coupon ? [['coupon', t('billing.quote.couponCode', { code: payment.coupon.code }), `− ${money(couponDiscount)}`]] : []),
              ...(credit > 0 ? [['credit', t('billing.quote.credit'), `− ${money(credit)}`]] : []),
              ['tax', t('billing.payment.tax'), money(payment.tax_minor)],
            ].map(([key, label, value]) => (
              <div key={key} className="flex justify-between gap-4">
                <dt className="min-w-0 text-muted">{label}</dt>
                <dd className="shrink-0 text-foreground">{value}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold text-foreground">
              <dt>{t('billing.payment.total')}</dt>
              <dd data-testid="payment-total">{money(payment.amount_minor)}</dd>
            </div>
            {payment.refunded_minor ? (
              <div className="flex justify-between gap-4 text-sm">
                <dt className="text-muted">{t('billing.refunds.refunded')}</dt>
                <dd className="text-foreground">− {money(payment.refunded_minor)}</dd>
              </div>
            ) : null}
          </dl>
        </CardBody>
      </Card>

      <Card role="region" aria-labelledby="payment-next-heading">
        <CardHeader id="payment-next-heading" title={t('billing.payment.next')} />
        <CardBody className="flex flex-col gap-4">
          <NextStep payment={payment} />
        </CardBody>
      </Card>
    </div>
  )
}

function NextStep({ payment }: { payment: BillingPayment }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const money = (minor: number) => formatMoney(minor, payment.currency, language)

  switch (payment.status) {
    case 'paid':
    case 'refunded':
    case 'partially_refunded':
      return (
        <>
          {payment.status === 'paid' ? (
            <Alert tone="success" role="status" title={t('billing.payment.paidTitle')}>
              {t('billing.payment.paid', { time: formatDateTime(payment.paid_at, language) })}
            </Alert>
          ) : (
            <Alert tone="info" role="status" title={t(`billing.paymentStatus.${payment.status}`)}>
              {t('billing.refunds.paymentNote', { amount: money(payment.refunded_minor ?? 0) })}
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            {payment.invoice ? <ButtonLink to={paths.advocate.subscriptionInvoice(payment.invoice.uuid)}>{t('billing.payment.viewInvoice')}</ButtonLink> : null}
            <ButtonLink to={paths.advocate.subscription()} variant="secondary">
              {t('billing.payment.toSubscription')}
            </ButtonLink>
          </div>
        </>
      )
    case 'failed':
      return (
        <>
          <Alert tone="danger" role="alert" title={t('billing.payment.failedTitle')}>
            {failureText(payment.failure_code, t, i18n.exists)} {t('billing.payment.failedAccess')}
          </Alert>
          <ButtonLink to={paths.advocate.subscription('plans')} className="self-start">
            {t('billing.payment.tryAgain')}
          </ButtonLink>
        </>
      )
    case 'cancelled':
      return (
        <>
          <Alert tone="info" role="status" title={t('billing.payment.cancelledTitle')}>
            {t('billing.payment.cancelled')}
          </Alert>
          <ButtonLink to={paths.advocate.subscription('plans')} className="self-start">
            {t('billing.payment.tryAgain')}
          </ButtonLink>
        </>
      )
    default:
      return <OpenPayment payment={payment} />
  }
}

/** Not paid yet: sandbox buttons (development only), a server-side status check, and cancelling. */
function OpenPayment({ payment }: { payment: BillingPayment }) {
  const { t } = useTranslation()
  const toast = useToast()
  const subscription = useSubscription()
  const simulate = useSimulatePayment(payment.uuid)
  const verify = useVerifyPayment(payment.uuid)
  const cancel = useCancelPayment(payment.uuid)
  const [confirming, setConfirming] = useState(false)
  const sandbox = payment.gateway === 'mock' && subscription.data?.payments.sandbox === true
  const error = requestError(simulate.error ?? verify.error ?? cancel.error, t)
  const busy = simulate.isPending || verify.isPending || cancel.isPending

  return (
    <>
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      {sandbox ? (
        <>
          <Alert tone="info" title={t('billing.sandbox.title')}>
            {t('billing.sandbox.payment')}
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button icon={CircleCheck} loading={simulate.isPending && simulate.variables === 'success'} disabled={busy} onClick={() => simulate.mutate('success')}>
              {t('billing.sandbox.succeed')}
            </Button>
            <Button variant="secondary" icon={CircleX} loading={simulate.isPending && simulate.variables === 'failure'} disabled={busy} onClick={() => simulate.mutate('failure')}>
              {t('billing.sandbox.fail')}
            </Button>
          </div>
        </>
      ) : (
        <Alert tone="warning" title={t('billing.payment.checkoutPendingTitle')}>
          {payment.status === 'pending' ? t('billing.payment.pendingGateway') : t('billing.payment.checkoutPending')}
        </Alert>
      )}
      <p className="text-sm text-muted">{t('billing.payment.verifyHint')}</p>
      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button
          variant="secondary"
          icon={RefreshCw}
          loading={verify.isPending}
          disabled={busy}
          onClick={() =>
            verify.mutate(undefined, {
              onSuccess: (data) =>
                toast.show({ title: data.payment.status === 'paid' ? t('billing.payment.verifiedPaid') : t('billing.payment.verifiedOpen'), tone: data.payment.status === 'paid' ? 'success' : 'info' }),
            })
          }
        >
          {t('billing.payment.verify')}
        </Button>
        {payment.can_cancel !== false ? (
          <Button variant="ghost" icon={Ban} disabled={busy} onClick={() => setConfirming(true)}>
            {t('billing.payment.cancel')}
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('billing.payment.cancelTitle')}
        description={t('billing.payment.cancelBody')}
        confirmLabel={t('billing.payment.cancelConfirm')}
        cancelLabel={t('billing.payment.cancelKeep')}
        tone="danger"
        loading={cancel.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          cancel.mutate(undefined, {
            onSuccess: () => {
              setConfirming(false)
              toast.show({ title: t('billing.payment.cancelledTitle'), tone: 'success' })
            },
            onError: () => setConfirming(false),
          })
        }
      />
    </>
  )
}
