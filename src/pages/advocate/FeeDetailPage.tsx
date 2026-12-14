import { BellRing, Ban, Download, HandCoins, Pencil, PiggyBank, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, Input, PageHeader, useToast } from '@/components/ui'
import { AmountRows, FeeStatusBadge, FinanceState } from '@/features/finance/components'
import { formatMoney } from '@/features/finance/format'
import { useDownloadFinanceFile, useFee, useFeeActions } from '@/features/finance/queries'
import type { FeeDetail } from '@/features/finance/types'
import { ConfirmAction, DetailList } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

/** Advocate: one fee record / invoice with its lines, payments and the actions the server allows. */
export function FeeDetailPage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const query = useFee(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="fee-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('finance.title'), to: paths.advocate.finance },
          { label: t('finance.nav.fees'), to: paths.advocate.fees },
        ]}
        title={query.data ? query.data.title : t('finance.fee.title')}
        description={query.data ? (query.data.number ?? t('finance.fees.noNumber')) : undefined}
      />
      {!query.data ? <FinanceState query={query} skeleton="detail" /> : <FeeView fee={query.data} />}
    </div>
  )
}

function FeeView({ fee }: { fee: FeeDetail }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const navigate = useNavigate()
  const toast = useToast()
  const actions = useFeeActions(fee.uuid)
  const download = useDownloadFinanceFile()
  const [panel, setPanel] = useState<'issue' | 'cancel' | null>(null)
  const [number, setNumber] = useState('')
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const money = (minor: number) => formatMoney(minor, fee.currency, language)

  const failure =
    requestError(actions.issue.error, t) ??
    requestError(actions.cancel.error, t) ??
    requestError(actions.applyAdvance.error, t) ??
    requestError(actions.remind.error, t) ??
    requestError(actions.remove.error, t) ??
    requestError(download.error, t)
  const done = (message: string | null | undefined) => {
    setNotice(message ?? null)
    setPanel(null)
  }
  const anyAction = Object.values(fee.can).some(Boolean)

  return (
    <>
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : notice ? (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      ) : null}
      {fee.status === 'draft' ? <Alert tone="warning">{t('finance.fee.draftNotice')}</Alert> : null}
      {fee.status === 'cancelled' ? <Alert tone="info">{t('finance.fee.cancelledNotice', { reason: fee.cancel_reason ?? '—' })}</Alert> : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title={t('finance.fee.summary')}
              action={<FeeStatusBadge fee={fee} />}
            />
            <CardBody className="flex flex-col gap-5">
              <DetailList
                items={[
                  {
                    label: t('finance.pickers.client'),
                    value: fee.client ? (
                      <Link to={paths.advocate.client(fee.client.uuid)} className="font-medium text-primary hover:underline">
                        {fee.client.name}
                      </Link>
                    ) : null,
                  },
                  {
                    label: t('finance.pickers.case'),
                    value: fee.case ? (
                      <Link to={paths.advocate.case(fee.case.uuid)} className="font-medium text-primary hover:underline">
                        {fee.case.title}
                      </Link>
                    ) : null,
                  },
                  { label: t('finance.form.feeType'), value: t(`finance.feeType.${fee.fee_type}`) },
                  { label: t('finance.fee.number'), value: fee.number },
                  { label: t('finance.fee.issueDate'), value: fee.issue_date ? formatDate(fee.issue_date, language) : null },
                  { label: t('finance.fee.dueDate'), value: fee.due_date ? formatDate(fee.due_date, language) : null },
                  { label: t('finance.form.notes'), value: fee.notes, wide: true },
                  { label: t('finance.form.privateNotes'), value: fee.private_notes, wide: true },
                ]}
              />
            </CardBody>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title={t('finance.form.sectionItems')} />
            <div className="mt-4 overflow-x-auto border-t border-border">
              <table className="w-full min-w-[30rem] text-sm" data-testid="fee-items">
                <thead className="bg-surface-muted text-left text-xs font-semibold tracking-wide text-muted-strong uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3 sm:px-6">{t('finance.form.itemDescription')}</th>
                    <th scope="col" className="px-3 py-3 text-right">{t('finance.form.quantity')}</th>
                    <th scope="col" className="px-3 py-3 text-right">{t('finance.fee.rate')}</th>
                    <th scope="col" className="px-5 py-3 text-right sm:px-6">{t('finance.form.lineAmount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {fee.items.map((item, index) => (
                    <tr key={index}>
                      <td className="px-5 py-3 text-foreground sm:px-6">{item.description}</td>
                      <td className="px-3 py-3 text-right text-foreground tabular-nums">{item.quantity}</td>
                      <td className="px-3 py-3 text-right text-foreground tabular-nums">{money(item.rate_minor)}</td>
                      <td className="px-5 py-3 text-right font-medium text-foreground tabular-nums sm:px-6">{money(item.amount_minor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <CardBody data-testid="fee-amounts">
              <AmountRows
                className="ml-auto max-w-sm"
                rows={[
                  { label: t('finance.fee.subtotal'), value: money(fee.subtotal_minor) },
                  { label: t('finance.fee.discount'), value: fee.discount_minor > 0 ? `− ${money(fee.discount_minor)}` : money(0) },
                  { label: fee.tax_percent > 0 ? t('finance.fee.taxAt', { percent: fee.tax_percent }) : t('finance.fee.tax'), value: money(fee.tax_minor) },
                  { label: t('finance.fee.total'), value: money(fee.total_minor), strong: true },
                  { label: t('finance.fee.paid'), value: money(fee.paid_minor), tone: 'success' },
                  { label: t('finance.fee.balance'), value: money(fee.balance_minor), strong: true, tone: fee.payment_status === 'overdue' ? 'danger' : undefined },
                ]}
              />
            </CardBody>
          </Card>

          <Card className="overflow-hidden" role="region" aria-labelledby="fee-payments">
            <CardHeader
              id="fee-payments"
              title={t('finance.fee.payments')}
              action={
                fee.can.record_payment ? (
                  <ButtonLink to={paths.advocate.newPayment({ fee: fee.uuid })} size="sm" icon={HandCoins}>
                    {t('finance.fee.recordPayment')}
                  </ButtonLink>
                ) : undefined
              }
            />
            {fee.payments.length === 0 ? (
              <EmptyState icon={HandCoins} tone="neutral" title={t('finance.fee.noPayments')} />
            ) : (
              <ul className="mt-4 divide-y divide-border border-t border-border" data-testid="fee-payment-list">
                {fee.payments.map((payment) => (
                  <li key={payment.uuid} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 sm:px-6">
                    <Link to={paths.advocate.payment(payment.uuid)} className="min-w-0 basis-full font-medium text-primary hover:underline sm:flex-1 sm:basis-0">
                      {payment.receipt_number}
                    </Link>
                    <span className="text-sm text-muted">
                      {formatDate(payment.paid_on, language)} · {t(`finance.method.${payment.method}`)}
                    </span>
                    <span className="text-sm font-semibold text-foreground tabular-nums">{money(payment.amount_minor)}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Download}
                      onClick={() =>
                        download.mutate({ path: `/finance/payments/${payment.uuid}/receipt`, name: `receipt-${payment.receipt_number}.pdf` })
                      }
                    >
                      {t('finance.payment.receipt')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="h-fit" role="region" aria-labelledby="fee-actions">
          <CardHeader id="fee-actions" title={t('finance.fee.actions')} />
          <CardBody className="flex flex-col items-stretch gap-3" data-testid="fee-actions">
            {fee.status !== 'draft' ? (
              <Button
                variant="secondary"
                icon={Download}
                loading={download.isPending}
                onClick={() => download.mutate({ path: `/finance/fees/${fee.uuid}/pdf`, name: `invoice-${fee.number ?? 'draft'}.pdf` })}
              >
                {t('finance.fee.downloadPdf')}
              </Button>
            ) : null}
            {fee.can.edit ? (
              <ButtonLink to={paths.advocate.editFee(fee.uuid)} variant="secondary" icon={Pencil}>
                {t('finance.fee.edit')}
              </ButtonLink>
            ) : null}
            {fee.can.issue ? (
              panel === 'issue' ? (
                <div className="flex flex-col gap-3 rounded-control border border-border p-3">
                  <Input
                    label={t('finance.form.ownNumber')}
                    hint={t('finance.fee.issueHint')}
                    maxLength={40}
                    value={number}
                    onChange={(event) => setNumber(event.target.value)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      icon={Send}
                      loading={actions.issue.isPending}
                      onClick={() => actions.issue.mutate({ number: number.trim() || null }, { onSuccess: (result) => done(result.message) })}
                    >
                      {t('finance.fee.issueConfirm')}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setPanel(null)}>
                      {t('practice.cancel')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button icon={Send} onClick={() => setPanel('issue')}>
                  {t('finance.fee.issue')}
                </Button>
              )
            ) : null}
            {fee.can.apply_advance ? (
              <Button
                variant="secondary"
                icon={PiggyBank}
                loading={actions.applyAdvance.isPending}
                onClick={() => actions.applyAdvance.mutate(undefined, { onSuccess: (result) => done(result.message) })}
              >
                {t('finance.fee.applyAdvance', { amount: money(Math.min(fee.client_advance_minor, fee.balance_minor)) })}
              </Button>
            ) : null}
            {fee.can.remind ? (
              <>
                <Button
                  variant="secondary"
                  icon={BellRing}
                  disabled={!fee.client_reachable}
                  loading={actions.remind.isPending}
                  onClick={() => actions.remind.mutate(undefined, { onSuccess: (result) => done(result.message) })}
                >
                  {t('finance.fee.remind')}
                </Button>
                <p className="text-xs text-muted">
                  {fee.client_reachable
                    ? fee.last_reminded_at
                      ? t('finance.fee.lastReminded', { date: formatDate(fee.last_reminded_at.slice(0, 10), language) })
                      : t('finance.fee.remindHint')
                    : t('finance.fee.notReachable')}
                </p>
              </>
            ) : null}
            {fee.can.cancel ? (
              panel === 'cancel' ? (
                <div className="flex flex-col gap-3 rounded-control border border-border p-3">
                  <Input label={t('finance.fee.cancelReason')} required maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={reason.trim().length < 3}
                      loading={actions.cancel.isPending}
                      onClick={() => actions.cancel.mutate({ reason: reason.trim() }, { onSuccess: (result) => done(result.message) })}
                    >
                      {t('finance.fee.cancelConfirm')}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setPanel(null)}>
                      {t('practice.cancel')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="secondary" icon={Ban} onClick={() => setPanel('cancel')}>
                  {t('finance.fee.cancel')}
                </Button>
              )
            ) : null}
            {fee.can.delete ? (
              <ConfirmAction
                label={t('finance.fee.delete')}
                question={t('finance.fee.deleteQuestion')}
                confirmLabel={t('finance.fee.delete')}
                icon={Trash2}
                variant="danger"
                pending={actions.remove.isPending}
                onConfirm={() =>
                  actions.remove.mutate(undefined, {
                    onSuccess: () => {
                      toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                      void navigate(paths.advocate.fees)
                    },
                  })
                }
              />
            ) : null}
            {!anyAction ? <p className="text-sm text-muted">{t('finance.fee.readOnly')}</p> : null}
            {fee.client_advance_minor > 0 && !fee.can.apply_advance && fee.status !== 'cancelled' ? (
              <p className="text-xs text-muted">{t('finance.fee.advanceAvailable', { amount: money(fee.client_advance_minor) })}</p>
            ) : null}
          </CardBody>
        </Card>
      </div>
    </>
  )
}
