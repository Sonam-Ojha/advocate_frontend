import { FileText, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, FilterBar, Input, PageHeader, Pagination, QueryStates, SearchField, Select, Table, type TableColumn, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { DownloadButton, PaymentStatusBadge, RefundStatusBadge } from '@/features/admin/payments/components'
import { useMoney, usePaymentLabel, useWhen } from '@/features/admin/payments/format'
import { downloadCreditNote, downloadInvoicePdf, downloadInvoicesCsv, useAdminInvoice, useAdminInvoices } from '@/features/admin/payments/queries'
import { PAYMENT_STATUSES, type AdminInvoiceDetail, type AdminInvoiceRow, type InvoiceFilters } from '@/features/admin/payments/types'
import { Facts } from '@/features/admin/people/components'
import { formatDay } from '@/features/billing/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/**
 * Super Admin: invoices (Phase 17 D12; docs/BILLING_AND_INVOICES.md) — search by number, reference, name, email or phone;
 * filters by payment status, issue date and kind; the PDF and the CSV export. Invoices are never edited: corrections are
 * credit notes. `invoices.view` / `invoices.export`.
 */
export function AdminInvoicesPage() {
  const filterPanel = useFilterPanel('admin-invoices-page-filters')
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = usePaymentLabel()
  const money = useMoney()
  const language = i18n.resolvedLanguage
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const badRange = Boolean(from && to && from > to)
  const filters: InvoiceFilters = { search: q, status, tax_invoice: kind, from: badRange ? undefined : from, to: badRange ? undefined : to, page }
  const query = useAdminInvoices(filters)
  const filtered = Boolean(q || status || kind || from || to)
  const reset =
    (set: (value: string) => void) =>
    (value: string) => {
      set(value)
      setPage(1)
    }
  const title = t('adminPayments.invoices.title')

  const columns: TableColumn<AdminInvoiceRow>[] = [
    {
      key: 'number',
      header: t('adminPayments.invoices.number'),
      cell: (row) => (
        <div className="min-w-32">
          <Link to={paths.admin.invoice(row.uuid)} className="font-mono text-sm font-medium text-primary hover:underline">
            {row.number}
          </Link>
          <p className="text-xs text-muted">{label('invoiceKinds', row.title)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: t('adminPayments.table.customer'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium break-words text-foreground">{row.billed_name ?? row.customer?.name ?? t('adminPayments.accountGone')}</p>
          <p className="text-xs break-words text-muted">{row.customer?.email ?? ''}</p>
        </div>
      ),
    },
    { key: 'plan', header: t('adminPayments.table.plan'), hideBelow: 'lg', cell: (row) => <span className="text-sm">{row.plan_name ?? '—'}</span> },
    {
      key: 'amount',
      header: t('adminPayments.table.amount'),
      align: 'right',
      cell: (row) => (
        <div className="text-sm whitespace-nowrap tabular-nums">
          <p className="font-semibold text-foreground">{money(row.amount_minor, row.currency)}</p>
          {row.tax_minor > 0 ? <p className="text-xs text-muted">{t('adminPayments.table.taxShort', { amount: money(row.tax_minor, row.currency) })}</p> : null}
        </div>
      ),
    },
    { key: 'status', header: t('adminPayments.table.status'), cell: (row) => (row.payment_status ? <PaymentStatusBadge status={row.payment_status} /> : '—') },
    { key: 'issued', header: t('adminPayments.invoices.issued'), hideBelow: 'md', cell: (row) => <span className="text-sm whitespace-nowrap text-muted-strong">{formatDay(row.issued_at, language)}</span> },
    {
      key: 'pdf',
      header: <span className="sr-only">{t('adminPayments.invoices.pdf')}</span>,
      align: 'right',
      cell: (row) => (
        <DownloadButton size="sm" variant="ghost" onDownload={() => downloadInvoicePdf(row)}>
          {t('adminPayments.invoices.pdf')}
        </DownloadButton>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-invoices">
      <PageHeader
        title={title}
        actions={
          <>
            {filterPanel.button}
            {can('invoices.export') ? (
              <DownloadButton testId="export-invoices" onDownload={() => downloadInvoicesCsv(filters)}>
                {t('adminPayments.exportCsv')}
              </DownloadButton>
            ) : null}
          </>
        }
      />
      {filterPanel.wrap(
        <FilterBar label={t('adminPayments.filters')}>
          <SearchField
            label={t('adminPayments.search')}
            showLabel
            value={search}
            placeholder={t('adminPayments.invoices.searchPlaceholder')}
            onChange={reset(setSearch)}
            className="sm:col-span-2 lg:w-72"
          />
          <Select label={t('adminPayments.invoices.paymentStatus')} value={status} onChange={(e) => reset(setStatus)(e.target.value)}>
            <option value="">{t('adminPayments.any')}</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {label('statuses', value)}
              </option>
            ))}
          </Select>
          <Select label={t('adminPayments.invoices.kind')} value={kind} onChange={(e) => reset(setKind)(e.target.value)}>
            <option value="">{t('adminPayments.any')}</option>
            <option value="1">{label('invoiceKinds', 'tax_invoice')}</option>
            <option value="0">{label('invoiceKinds', 'invoice_receipt')}</option>
          </Select>
          <Input label={t('adminPayments.from')} type="date" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} />
          <Input label={t('adminPayments.to')} type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} error={badRange ? t('adminPayments.badRange') : undefined} />
        </FilterBar>
      )}
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : FileText}
            title={t(filtered ? 'adminPayments.noMatchTitle' : 'adminPayments.invoices.emptyTitle')}
            description={t(filtered ? 'adminPayments.noMatch' : 'adminPayments.invoices.empty')}
          />
        </Card>
      ) : (
        <Table<AdminInvoiceRow>
          caption={title}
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

/** Super Admin: one invoice — seller, customer (masked), amounts, period, the payment and its credit notes. */
export function AdminInvoicePage() {
  const { uuid = '' } = useParams()
  const query = useAdminInvoice(uuid)
  if (!query.data) {
    return <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.invoices} />
  }
  return <InvoiceView invoice={query.data} />
}

function InvoiceView({ invoice }: { invoice: AdminInvoiceDetail }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = usePaymentLabel()
  const money = useMoney()
  const when = useWhen()
  const language = i18n.resolvedLanguage
  const currency = invoice.currency
  const amounts: [string, ReactNode][] = [
    [t('adminPayments.amounts.base'), money(invoice.base_minor, currency)],
    [t('adminPayments.amounts.discount'), invoice.discount_minor > 0 ? `− ${money(invoice.discount_minor, currency)}` : money(0, currency)],
    [
      invoice.tax_percent !== null ? t('adminPayments.invoices.taxWithRate', { label: invoice.tax_label, rate: invoice.tax_percent }) : invoice.tax_label,
      money(invoice.tax_minor, currency),
    ],
    [t('adminPayments.amounts.total'), <strong key="total">{money(invoice.amount_minor, currency)}</strong>],
  ]
  const facts: [string, ReactNode][] = [
    [t('adminPayments.invoices.kind'), label('invoiceKinds', invoice.title)],
    [t('adminPayments.invoices.billedTo'), [invoice.billed_name, invoice.customer?.email, invoice.customer?.phone].filter(Boolean).join(' · ')],
    [t('adminPayments.table.plan'), [invoice.plan_name, invoice.billing_cycle ? label('cycles', invoice.billing_cycle) : null].filter(Boolean).join(' · ')],
    [t('adminPayments.invoices.period'), t('adminPayments.invoices.periodValue', { from: formatDay(invoice.period_start, language), to: formatDay(invoice.period_end, language) })],
    [t('adminPayments.invoices.issued'), when(invoice.issued_at)],
    [t('adminPayments.invoices.paymentStatus'), invoice.payment_status ? <PaymentStatusBadge key="status" status={invoice.payment_status} /> : ''],
    [t('adminPayments.detail.reference'), invoice.transaction_reference ? <span key="ref" className="font-mono text-xs break-all">{invoice.transaction_reference}</span> : ''],
    [t('adminPayments.invoices.seller'), [invoice.seller.name, invoice.seller.address, invoice.seller.state].filter(Boolean).join(', ')],
    [t('adminPayments.settings.gstin'), invoice.seller.gstin ?? ''],
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-invoice">
      <PageHeader
        title={t('adminPayments.invoices.detailTitle', { number: invoice.number })}
        description={invoice.billed_name ?? undefined}
        breadcrumbs={[{ label: t('adminPayments.invoices.title'), to: paths.admin.invoices }]}
        meta={<Badge tone={invoice.is_tax_invoice ? 'primary' : 'neutral'}>{label('invoiceKinds', invoice.title)}</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            {invoice.payment && can('payments.view') ? (
              <ButtonLink to={paths.admin.payment(invoice.payment.uuid)} variant="secondary">
                {t('adminPayments.invoices.openPayment')}
              </ButtonLink>
            ) : null}
            <DownloadButton testId="download-invoice" onDownload={() => downloadInvoicePdf(invoice)}>
              {t('adminPayments.invoices.downloadPdf')}
            </DownloadButton>
          </div>
        }
      />
      {!invoice.is_tax_invoice ? <Alert tone="info">{t('adminPayments.invoices.receiptNotice')}</Alert> : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="invoice-amounts-heading">
          <CardHeader id="invoice-amounts-heading" title={t('adminPayments.detail.amounts')} />
          <CardBody>
            <Facts items={amounts} testId="invoice-amounts" />
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="invoice-facts-heading">
          <CardHeader id="invoice-facts-heading" title={t('adminPayments.detail.details')} />
          <CardBody>
            <Facts items={facts} testId="invoice-facts" />
          </CardBody>
        </Card>
      </div>
      <Card role="region" aria-labelledby="invoice-credit-heading">
        <CardHeader id="invoice-credit-heading" title={t('adminPayments.invoices.creditNotes')} />
        <CardBody>
          {invoice.credit_notes.length === 0 ? (
            <EmptyState icon={FileText} title={t('adminPayments.invoices.noCreditNotes')} as="h3" className="py-6" />
          ) : (
            <ul className="flex flex-col divide-y divide-border" data-testid="credit-notes">
              {invoice.credit_notes.map((note) => (
                <li key={note.uuid} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="min-w-0 basis-full sm:flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono font-medium text-foreground">{note.number ?? '—'}</span>
                      <RefundStatusBadge status={note.status} />
                      <span className="text-foreground">{money(note.amount_minor, note.currency)}</span>
                    </p>
                    <p className="text-xs text-muted">{[label('refundTypes', note.type), when(note.succeeded_at)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <DownloadButton size="sm" variant="ghost" onDownload={() => downloadCreditNote(note)}>
                    {t('adminPayments.refund.creditNote')}
                  </DownloadButton>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
