import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Button, Card, CardBody, CardHeader, PageHeader } from '@/components/ui'
import { formatDay, formatMoney } from '@/features/billing/format'
import { InvoiceKindBadge, PaymentStatusBadge } from '@/features/billing/History'
import { useDownloadCreditNote, useDownloadInvoice, useInvoice } from '@/features/billing/queries'
import type { BillingInvoice } from '@/features/billing/types'
import { DetailList, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

/**
 * Advocate: one invoice (Phase 11, Phase 17) with its amounts, payment status, transaction reference, credit notes
 * and the PDF download. A payment receipt (not a GST tax invoice, the server's flag) says so.
 */
export function SubscriptionInvoicePage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const invoice = useInvoice(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="subscription-invoice">
      <PageHeader
        title={invoice.data ? t(invoice.data.is_tax_invoice === false ? 'billing.invoices.receiptNumber' : 'billing.invoices.number', { number: invoice.data.number }) : t('billing.invoices.title')}
        breadcrumbs={[
          { label: t('billing.title'), to: paths.advocate.subscription() },
          { label: t('billing.tabs.invoices'), to: paths.advocate.subscription('invoices') },
        ]}
      />
      {!invoice.data ? (
        <QueryState isPending={invoice.isPending} isError={invoice.isError} error={invoice.error} onRetry={() => void invoice.refetch()} skeleton="detail" />
      ) : (
        <InvoiceCard invoice={invoice.data} />
      )}
    </div>
  )
}

function InvoiceCard({ invoice }: { invoice: BillingInvoice }) {
  const { t, i18n } = useTranslation()
  const download = useDownloadInvoice()
  const creditNote = useDownloadCreditNote()
  const language = i18n.resolvedLanguage
  const money = (minor: number) => formatMoney(minor, invoice.currency, language)
  const error = requestError(download.error ?? creditNote.error, t)
  const taxLabel = invoice.tax_label ? (invoice.tax_percent ? `${invoice.tax_label} (${invoice.tax_percent}%)` : invoice.tax_label) : t('billing.payment.tax')
  const seller = invoice.seller.gstin ?? invoice.seller.tax_id

  return (
    <Card role="region" aria-labelledby="invoice-heading" className="max-w-3xl">
      <CardHeader
        id="invoice-heading"
        title={invoice.seller.name}
        description={[invoice.seller.address, seller ? t('billing.invoices.taxId', { id: seller }) : null].filter(Boolean).join(' · ') || undefined}
        action={
          <Button size="sm" icon={Download} loading={download.isPending} onClick={() => download.mutate(invoice)}>
            {t('billing.invoices.downloadPdf')}
          </Button>
        }
      />
      <CardBody className="flex flex-col gap-5">
        {error ? (
          <Alert tone="danger" role="alert">
            {error}
          </Alert>
        ) : null}
        {invoice.is_tax_invoice === false ? (
          <Alert tone="info" title={t('billing.invoices.receipt')}>
            <span data-testid="receipt-note">{t('billing.invoices.receiptNote')}</span>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <InvoiceKindBadge invoice={invoice} />
          {invoice.payment_status ? <PaymentStatusBadge payment={{ status: invoice.payment_status }} /> : null}
        </div>
        <DetailList
          items={[
            { label: t('billing.invoices.billedTo'), value: invoice.billed_name },
            { label: t('billing.invoices.issued'), value: formatDay(invoice.issued_at, language) },
            { label: t('billing.payments.plan'), value: invoice.billing_cycle ? `${invoice.plan_name} · ${t(`billing.cycles.${invoice.billing_cycle}`)}` : invoice.plan_name },
            { label: t('billing.invoices.period'), value: `${formatDay(invoice.period_start, language)} – ${formatDay(invoice.period_end, language)}` },
            ...(invoice.transaction_reference
              ? [{ label: t('billing.invoices.transaction'), value: <span className="font-mono text-xs break-all">{invoice.transaction_reference}</span>, wide: true }]
              : []),
          ]}
        />
        <dl className="flex flex-col gap-2 border-t border-border pt-4 text-sm" data-testid="invoice-amounts">
          {[
            [t('billing.payment.price'), money(invoice.base_minor)],
            [invoice.coupon_code ? `${t('billing.payment.discount')} (${t('billing.coupon.applied', { code: invoice.coupon_code })})` : t('billing.payment.discount'), invoice.discount_minor > 0 ? `− ${money(invoice.discount_minor)}` : money(0)],
            [taxLabel, money(invoice.tax_minor)],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="text-foreground">{value}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold text-foreground">
            <dt>{t('billing.payment.total')}</dt>
            <dd>{money(invoice.amount_minor)}</dd>
          </div>
        </dl>
        {invoice.credit_notes && invoice.credit_notes.length > 0 ? (
          <section aria-labelledby="credit-notes-heading" className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 id="credit-notes-heading" className="text-sm font-semibold text-foreground">
              {t('billing.refunds.creditNotes')}
            </h3>
            <ul className="flex flex-col gap-2" data-testid="credit-notes">
              {invoice.credit_notes.map((note) => (
                <li key={note.uuid} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="min-w-0 basis-full text-foreground sm:flex-1 sm:basis-0">
                    {note.number ?? t('billing.refunds.creditNote')} · {formatDay(note.succeeded_at, language)}
                  </span>
                  <span className="font-medium text-foreground">− {formatMoney(note.amount_minor, note.currency, language)}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Download}
                    loading={creditNote.isPending && creditNote.variables?.uuid === note.uuid}
                    onClick={() => creditNote.mutate({ uuid: note.uuid, number: note.number })}
                    aria-label={t('billing.refunds.downloadNumber', { number: note.number ?? '' })}
                  >
                    {t('billing.refunds.creditNote')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </CardBody>
    </Card>
  )
}
