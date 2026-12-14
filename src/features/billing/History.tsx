import { Download, FileText, Receipt } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, Pagination } from '@/components/ui'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { failureText, formatDay, formatMoney, PAYMENT_TONES } from './format'
import { useDownloadCreditNote, useDownloadInvoice, useInvoices, usePayments, useRefunds } from './queries'
import type { BillingInvoice, BillingPayment } from './types'

export function PaymentStatusBadge({ payment }: { payment: Pick<BillingPayment, 'status'> }) {
  const { t, i18n } = useTranslation()
  const key = `billing.paymentStatus.${payment.status}`
  return <Badge tone={PAYMENT_TONES[payment.status] ?? 'neutral'}>{i18n.exists(key) ? t(key) : payment.status}</Badge>
}

/** "Receipt" for an invoice that is a payment receipt, not a GST tax invoice (the server's flag). */
export function InvoiceKindBadge({ invoice }: { invoice: Pick<BillingInvoice, 'is_tax_invoice'> }) {
  const { t } = useTranslation()
  if (invoice.is_tax_invoice === undefined) return null
  return <Badge tone={invoice.is_tax_invoice ? 'primary' : 'neutral'}>{invoice.is_tax_invoice ? t('billing.invoices.taxInvoice') : t('billing.invoices.receipt')}</Badge>
}

/** Payments, then refunds (with their credit notes) when there are any. */
export function PaymentHistory() {
  return (
    <div className="flex flex-col gap-8">
      <PaymentList />
      <RefundList />
    </div>
  )
}

/** The advocate's payments, newest first; a paid one links to its invoice. */
function PaymentList() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const payments = usePayments(page)
  const language = i18n.resolvedLanguage

  if (!payments.data) return <QueryState isPending={payments.isPending} isError={payments.isError} error={payments.error} onRetry={() => void payments.refetch()} />
  if (payments.data.items.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Receipt}
          title={t('billing.payments.emptyTitle')}
          description={t('billing.payments.emptyDescription')}
          action={
            <ButtonLink to={paths.advocate.subscription('plans')} variant="secondary">
              {t('billing.tabs.plans')}
            </ButtonLink>
          }
        />
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3" data-testid="payment-list">
        {payments.data.items.map((payment) => (
          <li key={payment.uuid}>
            <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
              <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <Link to={paths.advocate.subscriptionPayment(payment.uuid)} className="font-medium text-foreground hover:text-primary">
                  {payment.plan.name ?? t('billing.payments.plan')}
                  {payment.plan.billing_cycle ? ` · ${t(`billing.cycles.${payment.plan.billing_cycle}`)}` : ''}
                </Link>
                <p className="text-xs text-muted">
                  {formatDay(payment.paid_at ?? payment.failed_at ?? payment.created_at, language)}
                  {' · '}
                  {t(`billing.purpose.${payment.purpose === 'renewal' || payment.purpose === 'upgrade' ? payment.purpose : 'new'}`)}
                  {payment.status === 'failed' ? ` · ${failureText(payment.failure_code, t, i18n.exists)}` : ''}
                  {payment.coupon ? ` · ${t('billing.coupon.applied', { code: payment.coupon.code })}` : ''}
                  {payment.refunded_minor ? ` · ${t('billing.refunds.refundedAmount', { amount: formatMoney(payment.refunded_minor, payment.currency, language) })}` : ''}
                </p>
              </div>
              <span className="text-sm font-semibold text-foreground">{formatMoney(payment.amount_minor, payment.currency, language)}</span>
              <PaymentStatusBadge payment={payment} />
              {payment.invoice ? (
                <Link to={paths.advocate.subscriptionInvoice(payment.invoice.uuid)} className="text-sm font-medium text-primary hover:underline">
                  {t('billing.invoices.number', { number: payment.invoice.number })}
                </Link>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
      <Pagination
        page={payments.data.pagination.page}
        lastPage={payments.data.pagination.last_page}
        total={payments.data.pagination.total}
        perPage={payments.data.pagination.per_page}
        onChange={setPage}
      />
    </div>
  )
}

/** Invoices of paid payments, each with a PDF download. */
export function InvoiceList() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const invoices = useInvoices(page)
  const download = useDownloadInvoice()
  const language = i18n.resolvedLanguage
  const error = requestError(download.error, t)

  if (!invoices.data) return <QueryState isPending={invoices.isPending} isError={invoices.isError} error={invoices.error} onRetry={() => void invoices.refetch()} />
  if (invoices.data.items.length === 0) {
    return (
      <Card>
        <EmptyState icon={FileText} title={t('billing.invoices.emptyTitle')} description={t('billing.invoices.emptyDescription')} />
      </Card>
    )
  }

  const receipts = invoices.data.items.some((invoice) => invoice.is_tax_invoice === false)

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      {receipts ? <Alert tone="info">{t('billing.invoices.receiptNote')}</Alert> : null}
      <ul className="flex flex-col gap-3" data-testid="invoice-list">
        {invoices.data.items.map((invoice) => (
          <li key={invoice.uuid}>
            <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
              <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <Link to={paths.advocate.subscriptionInvoice(invoice.uuid)} className="font-medium text-foreground hover:text-primary">
                  {invoice.number}
                </Link>
                <p className="text-xs text-muted">
                  {invoice.plan_name} · {formatDay(invoice.issued_at, language)}
                </p>
              </div>
              <InvoiceKindBadge invoice={invoice} />
              <span className="text-sm font-semibold text-foreground">{formatMoney(invoice.amount_minor, invoice.currency, language)}</span>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                loading={download.isPending && download.variables?.uuid === invoice.uuid}
                onClick={() => download.mutate(invoice)}
                aria-label={t('billing.invoices.downloadNumber', { number: invoice.number })}
              >
                {t('billing.invoices.download')}
              </Button>
            </Card>
          </li>
        ))}
      </ul>
      <Pagination
        page={invoices.data.pagination.page}
        lastPage={invoices.data.pagination.last_page}
        total={invoices.data.pagination.total}
        perPage={invoices.data.pagination.per_page}
        onChange={setPage}
      />
    </div>
  )
}

/** Refunds of the advocate's payments; a succeeded one has a credit note to download. Nothing when there are none. */
function RefundList() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const refunds = useRefunds(page)
  const download = useDownloadCreditNote()
  const language = i18n.resolvedLanguage
  const error = requestError(download.error, t)

  if (!refunds.data || refunds.data.items.length === 0) return null

  return (
    <section aria-labelledby="refunds-heading" className="flex flex-col gap-3">
      <h2 id="refunds-heading" className="text-base font-semibold text-foreground">
        {t('billing.refunds.title')}
      </h2>
      <p className="text-sm text-muted">{t('billing.refunds.description')}</p>
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      <ul className="flex flex-col gap-3" data-testid="refund-list">
        {refunds.data.items.map((refund) => {
          const statusKey = `billing.refunds.status.${refund.status}`
          return (
            <li key={refund.uuid}>
              <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
                <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <Link to={paths.advocate.subscriptionPayment(refund.payment.uuid)} className="font-medium text-foreground hover:text-primary">
                    {refund.payment.invoice ? t('billing.invoices.number', { number: refund.payment.invoice }) : t('billing.refunds.payment')}
                  </Link>
                  <p className="text-xs text-muted">
                    {t(`billing.refunds.type.${refund.type === 'partial' ? 'partial' : 'full'}`)} · {formatDay(refund.succeeded_at ?? refund.requested_at, language)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-foreground">{formatMoney(refund.amount_minor, refund.currency, language)}</span>
                <Badge tone={refund.status === 'succeeded' ? 'success' : refund.status === 'failed' ? 'danger' : 'warning'}>{i18n.exists(statusKey) ? t(statusKey) : refund.status}</Badge>
                {refund.status === 'succeeded' && refund.credit_note_number ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Download}
                    loading={download.isPending && download.variables?.uuid === refund.uuid}
                    onClick={() => download.mutate({ uuid: refund.uuid, number: refund.credit_note_number })}
                    aria-label={t('billing.refunds.downloadNumber', { number: refund.credit_note_number })}
                  >
                    {t('billing.refunds.creditNote')}
                  </Button>
                ) : null}
              </Card>
            </li>
          )
        })}
      </ul>
      <Pagination
        page={refunds.data.pagination.page}
        lastPage={refunds.data.pagination.last_page}
        total={refunds.data.pagination.total}
        perPage={refunds.data.pagination.per_page}
        onChange={setPage}
      />
    </section>
  )
}
