import { Ban, ChevronRight, Download, HandCoins, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, Input, PageHeader, Pagination, Select, useToast } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { AmountRows, FinanceNav, FinanceState } from '@/features/finance/components'
import { formatMoney } from '@/features/finance/format'
import { useDownloadFinanceFile, usePayment, usePayments, useVoidPayment } from '@/features/finance/queries'
import { PAYMENT_METHODS, type ClientPayment, type PaymentMethod } from '@/features/finance/types'
import { DetailList, ListToolbar } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { useListParams } from '@/features/practice/hooks'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

const KEYS = ['method', 'kind', 'client', 'from', 'to'] as const

/** Advocate: every payment received from clients (receipts), newest first. */
export function PaymentsPage() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { can } = useCurrentPractice()
  const { values, page, set, setPage } = useListParams(KEYS)
  const query = usePayments({
    method: values.method as PaymentMethod | '',
    kind: values.kind as 'advance' | 'voided' | '',
    client: values.client,
    from: values.from,
    to: values.to,
    page,
  })
  const data = query.data
  const manage = can('finances.manage') && (data?.can_manage ?? true)
  const filtered = Boolean(values.method || values.kind || values.client || values.from || values.to)

  return (
    <div className="flex flex-col gap-6" data-testid="payments-page">
      <PageHeader
        title={t('finance.payments.title')}
        description={t('finance.payments.description')}
        actions={
          manage && data ? (
            <ButtonLink to={paths.advocate.newPayment({ client: values.client || undefined })} icon={HandCoins}>
              {t('finance.payments.addAdvance')}
            </ButtonLink>
          ) : undefined
        }
      />
      <FinanceNav />

      <ListToolbar>
        <Select label={t('finance.payment.method')} value={values.method} onChange={(event) => set('method', event.target.value)}>
          <option value="">{t('finance.payments.anyMethod')}</option>
          {PAYMENT_METHODS.map((value) => (
            <option key={value} value={value}>
              {t(`finance.method.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('finance.payments.kind')} value={values.kind} onChange={(event) => set('kind', event.target.value)}>
          <option value="">{t('finance.payments.kindAll')}</option>
          <option value="advance">{t('finance.payments.kindAdvance')}</option>
          <option value="voided">{t('finance.payments.kindVoided')}</option>
        </Select>
        <Input type="date" label={t('finance.filters.from')} value={values.from} onChange={(event) => set('from', event.target.value)} />
        <Input type="date" label={t('finance.filters.to')} value={values.to} onChange={(event) => set('to', event.target.value)} />
      </ListToolbar>

      {!data ? <FinanceState query={query} skeleton="table" /> : null}

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('finance.payments.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState icon={HandCoins} title={t('finance.payments.emptyTitle')} description={t('finance.payments.emptyDescription')} />
            )
          ) : (
            <ul className="divide-y divide-border" aria-label={t('finance.payments.title')}>
              {data.items.map((payment) => (
                <li key={payment.uuid}>
                  <Link
                    to={paths.advocate.payment(payment.uuid)}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none"
                  >
                    <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-foreground">{payment.receipt_number}</span>
                        <PaymentBadges payment={payment} />
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {[payment.client?.name, payment.allocations.map((row) => row.number).filter(Boolean).join(', '), payment.case?.title]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className="text-sm text-muted">
                      {formatDate(payment.paid_on, language)} · {t(`finance.method.${payment.method}`)}
                    </span>
                    <span className={payment.voided ? 'text-sm font-semibold text-muted line-through tabular-nums' : 'text-sm font-semibold text-foreground tabular-nums'}>
                      {formatMoney(payment.amount_minor, payment.currency, language)}
                    </span>
                    <ChevronRight size={18} className="hidden text-muted sm:block" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {data ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}

function PaymentBadges({ payment }: { payment: ClientPayment }) {
  const { t } = useTranslation()
  return (
    <>
      {payment.voided ? <Badge tone="danger">{t('finance.payment.voided')}</Badge> : null}
      {!payment.voided && payment.unallocated_minor > 0 ? <Badge tone="accent">{t('finance.payment.advanceBadge')}</Badge> : null}
    </>
  )
}

/** Advocate: one payment with its receipt, what it was used for, and voiding. */
export function PaymentDetailPage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const query = usePayment(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="payment-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('finance.title'), to: paths.advocate.finance },
          { label: t('finance.nav.payments'), to: paths.advocate.payments },
        ]}
        title={query.data ? t('finance.payment.titleNumber', { number: query.data.receipt_number }) : t('finance.payment.title')}
      />
      {!query.data ? <FinanceState query={query} skeleton="detail" /> : <PaymentView payment={query.data} />}
    </div>
  )
}

function PaymentView({ payment }: { payment: ClientPayment }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { can } = useCurrentPractice()
  const download = useDownloadFinanceFile()
  const voidPayment = useVoidPayment(payment.uuid)
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const money = (minor: number) => formatMoney(minor, payment.currency, language)
  const failure = requestError(voidPayment.error, t) ?? requestError(download.error, t)

  return (
    <>
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {payment.voided ? (
        <Alert tone="warning" title={t('finance.payment.voidedTitle')}>
          {t('finance.payment.voidedNotice', { date: formatDate(payment.voided.at.slice(0, 10), language), reason: payment.voided.reason ?? '—' })}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title={money(payment.amount_minor)}
            description={`${formatDate(payment.paid_on, language)} · ${t(`finance.method.${payment.method}`)}`}
            action={<PaymentBadges payment={payment} />}
          />
          <CardBody className="flex flex-col gap-5">
            <DetailList
              items={[
                {
                  label: t('finance.pickers.client'),
                  value: payment.client ? (
                    <Link to={paths.advocate.client(payment.client.uuid)} className="font-medium text-primary hover:underline">
                      {payment.client.name}
                    </Link>
                  ) : null,
                },
                {
                  label: t('finance.pickers.case'),
                  value: payment.case ? (
                    <Link to={paths.advocate.case(payment.case.uuid)} className="font-medium text-primary hover:underline">
                      {payment.case.title}
                    </Link>
                  ) : null,
                },
                { label: t('finance.payment.reference'), value: payment.reference },
                { label: t('finance.payment.recordedBy'), value: payment.recorded_by },
                { label: t('finance.payment.notes'), value: payment.notes, wide: true },
              ]}
            />
            <div className="border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-foreground">{t('finance.payment.usedFor')}</h3>
              {payment.allocations.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{t('finance.payment.usedForNothing')}</p>
              ) : (
                <ul className="mt-2 flex flex-col gap-2" data-testid="payment-allocations">
                  {payment.allocations.map((row, index) => (
                    <li key={index} className="flex flex-wrap justify-between gap-2 text-sm">
                      {row.fee ? (
                        <Link to={paths.advocate.fee(row.fee)} className="min-w-0 truncate font-medium text-primary hover:underline">
                          {[row.number, row.title].filter(Boolean).join(' · ')}
                        </Link>
                      ) : (
                        <span>{row.title}</span>
                      )}
                      <span className="text-foreground tabular-nums">{money(row.amount_minor)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <AmountRows
                className="mt-4"
                rows={[
                  { label: t('finance.payment.allocated'), value: money(payment.allocated_minor) },
                  { label: t('finance.payment.unallocated'), value: money(payment.unallocated_minor), strong: true },
                ]}
              />
            </div>
          </CardBody>
        </Card>

        <Card className="h-fit">
          <CardHeader title={t('finance.fee.actions')} />
          <CardBody className="flex flex-col items-stretch gap-3">
            <Button
              variant="secondary"
              icon={Download}
              loading={download.isPending}
              onClick={() => download.mutate({ path: `/finance/payments/${payment.uuid}/receipt`, name: `receipt-${payment.receipt_number}.pdf` })}
            >
              {t('finance.payment.downloadReceipt')}
            </Button>
            {!payment.voided && can('finances.manage') ? (
              asking ? (
                <div className="flex flex-col gap-3 rounded-control border border-border p-3">
                  <p className="text-sm text-foreground">{t('finance.payment.voidQuestion')}</p>
                  <Input label={t('finance.payment.voidReason')} required maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={reason.trim().length < 3}
                      loading={voidPayment.isPending}
                      onClick={() =>
                        voidPayment.mutate(reason.trim(), {
                          onSuccess: () => {
                            setAsking(false)
                            toast.show({ title: t('ui.feedback.done'), description: t('finance.payment.voidedTitle'), tone: 'success' })
                          },
                        })
                      }
                    >
                      {t('finance.payment.voidConfirm')}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
                      {t('practice.cancel')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="secondary" icon={Ban} onClick={() => setAsking(true)}>
                  {t('finance.payment.void')}
                </Button>
              )
            ) : null}
            <p className="text-xs text-muted">{t('finance.payment.voidHint')}</p>
          </CardBody>
        </Card>
      </div>
    </>
  )
}
