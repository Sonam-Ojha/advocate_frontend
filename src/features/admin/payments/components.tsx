import { Download, FlaskConical, RefreshCw } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Checkbox, Dialog, Input, SegmentedControl, Select, Table, Textarea, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { parseMoney } from '@/features/finance/calc'
import { paths } from '@/routes/paths'
import { DISPUTE_STATUS_TONE, PAYMENT_STATUS_TONE, RECONCILIATION_TONE, REFUND_STATE_TONE, REFUND_STATUS_TONE, useMoney, usePaymentLabel, useWhen } from './format'
import { downloadCreditNote, usePaymentWrite } from './queries'
import { emptyRefundForm, refundAmount, refundPayload, validateRefund, type RefundForm } from './refund'
import { DISPUTE_STATUSES, type AdminPayment, type DisputeStatus, type PaymentDispute, type PaymentRefund, type PaymentStatus, type ReconciliationStatus, type RefundState, type RefundStatus } from './types'

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const label = usePaymentLabel()
  return <Badge tone={PAYMENT_STATUS_TONE[status] ?? 'neutral'}>{label('statuses', status)}</Badge>
}

export function RefundStateBadge({ state }: { state: RefundState }) {
  const label = usePaymentLabel()
  return <Badge tone={REFUND_STATE_TONE[state] ?? 'neutral'}>{label('refundStates', state)}</Badge>
}

export function ReconciliationBadge({ status }: { status: ReconciliationStatus }) {
  const label = usePaymentLabel()
  return <Badge tone={RECONCILIATION_TONE[status] ?? 'neutral'}>{label('reconciliationStatuses', status)}</Badge>
}

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  const label = usePaymentLabel()
  return <Badge tone={REFUND_STATUS_TONE[status] ?? 'neutral'}>{label('refundStatuses', status)}</Badge>
}

export function DisputeStatusBadge({ status }: { status: DisputeStatus }) {
  const label = usePaymentLabel()
  return <Badge tone={DISPUTE_STATUS_TONE[status] ?? 'neutral'}>{label('disputeStatuses', status)}</Badge>
}

/** The provider name, with a "Sandbox" badge for the development gateway (no real money). */
export function ProviderName({ gateway, sandbox }: { gateway: string | null; sandbox?: boolean }) {
  const { t } = useTranslation()
  const label = usePaymentLabel()
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span>{label('gateways', gateway ?? 'none')}</span>
      {sandbox ? (
        <Badge tone="accent" icon={FlaskConical}>
          {t('adminPayments.sandbox')}
        </Badge>
      ) : null}
    </span>
  )
}

/** A short, readable form of a payment / refund id (the full id stays in the title and the accessible name). */
export function ShortId({ uuid }: { uuid: string }) {
  return (
    <span className="font-mono text-xs" title={uuid}>
      {uuid.slice(0, 8)}
    </span>
  )
}

/** Transactions table (Transactions and Failed payments). Account-level data only; contacts arrive masked. */
export function PaymentsTable({ rows, caption, footer, failed = false }: { rows: AdminPayment[]; caption: string; footer?: ReactNode; failed?: boolean }) {
  const { t, i18n } = useTranslation()
  const label = usePaymentLabel()
  const money = useMoney()
  const language = i18n.resolvedLanguage
  const columns: TableColumn<AdminPayment>[] = [
    {
      key: 'transaction',
      header: t('adminPayments.table.transaction'),
      cell: (row) => (
        <div className="min-w-28">
          <Link to={paths.admin.payment(row.uuid)} className="font-medium text-primary hover:underline" aria-label={t('adminPayments.table.openPayment', { id: row.uuid })}>
            <ShortId uuid={row.uuid} />
          </Link>
          {row.transaction_reference ? <p className="font-mono text-xs break-all text-muted">{row.transaction_reference}</p> : null}
        </div>
      ),
    },
    {
      key: 'customer',
      header: t('adminPayments.table.customer'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium break-words text-foreground">{row.customer?.name ?? t('adminPayments.accountGone')}</p>
          <p className="text-xs break-words text-muted">{[row.customer?.email, row.customer?.phone].filter(Boolean).join(' · ')}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: t('adminPayments.table.plan'),
      hideBelow: 'lg',
      cell: (row) => <span className="text-sm text-foreground">{row.plan.name ?? row.plan.code ?? '—'}</span>,
    },
    {
      key: 'amount',
      header: t('adminPayments.table.amount'),
      align: 'right',
      cell: (row) => (
        <div className="text-sm whitespace-nowrap tabular-nums">
          <p className="font-semibold text-foreground">{money(row.amount_minor, row.currency)}</p>
          {row.discount_minor > 0 ? <p className="text-xs text-muted">{t('adminPayments.table.discountShort', { amount: money(row.discount_minor, row.currency) })}</p> : null}
          {row.tax_minor > 0 ? <p className="text-xs text-muted">{t('adminPayments.table.taxShort', { amount: money(row.tax_minor, row.currency) })}</p> : null}
        </div>
      ),
    },
    { key: 'provider', header: t('adminPayments.table.provider'), hideBelow: 'md', cell: (row) => <ProviderName gateway={row.gateway} sandbox={row.sandbox} /> },
    {
      key: 'status',
      header: t('adminPayments.table.status'),
      cell: (row) => (
        <div className="flex flex-col items-start gap-1">
          <PaymentStatusBadge status={row.status} />
          {failed && row.failure_code ? <span className="text-xs text-danger-strong">{label('failureCodes', row.failure_code)}</span> : null}
        </div>
      ),
    },
    {
      key: 'date',
      header: t('adminPayments.table.date'),
      hideBelow: 'md',
      cell: (row) => <span className="text-sm whitespace-nowrap text-muted-strong">{formatDateTime((failed ? row.failed_at : row.paid_at) ?? row.created_at, language)}</span>,
    },
    ...(failed
      ? []
      : [
          {
            key: 'refund',
            header: t('adminPayments.table.refund'),
            hideBelow: 'lg' as const,
            cell: (row: AdminPayment) => <RefundStateBadge state={row.refund_status} />,
          },
          {
            key: 'reconciliation',
            header: t('adminPayments.table.reconciliation'),
            hideBelow: 'lg' as const,
            cell: (row: AdminPayment) => <ReconciliationBadge status={row.reconciliation.status} />,
          },
        ]),
  ]
  return <Table<AdminPayment> caption={caption} columns={columns} rows={rows} rowKey={(row) => row.uuid} footer={footer} />
}

/** A button that downloads a protected file (PDF, CSV) through `apiBlob`; failures become a toast. */
export function DownloadButton({
  onDownload,
  children,
  testId,
  variant = 'secondary',
  size,
}: {
  onDownload: () => Promise<void>
  children: ReactNode
  testId?: string
  variant?: 'secondary' | 'ghost'
  size?: 'sm' | 'md'
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      await onDownload()
    } catch (error) {
      toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button type="button" variant={variant} size={size} icon={Download} loading={busy} onClick={() => void run()} data-testid={testId}>
      {children}
    </Button>
  )
}

/**
 * Create a refund (Phase 17 §15): full or partial (≤ the refundable amount), a required reason and an explicit
 * confirmation. The server asks for the password again (`admin.reauth`). A refund is successful only when the provider
 * confirms it; until then it stays requested or pending.
 */
export function RefundDialog({ payment, refundableMinor, onClose }: { payment: AdminPayment; refundableMinor: number; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const money = useMoney()
  const [form, setForm] = useState<RefundForm>(emptyRefundForm)
  const [checked, setChecked] = useState(false)
  const write = usePaymentWrite(() => ({ path: `/admin/payments/${payment.uuid}/refunds`, method: 'POST', body: refundPayload(form, refundableMinor) }))
  const local = validateRefund(form, refundableMinor)
  const server = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const amount = refundAmount(form, refundableMinor)
  const set = <K extends keyof RefundForm>(key: K, value: RefundForm[K]) => setForm((current) => ({ ...current, [key]: value }))
  const shown = (field: 'amount' | 'reason' | 'confirm') => (checked && local[field] ? t(`adminPayments.refund.errors.${local[field]}`, { max: money(refundableMinor, payment.currency) }) : undefined)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (Object.keys(local).length > 0) return
    write.mutate(undefined, {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminPayments.refund.requested'), tone: 'success' })
        onClose()
      },
    })
  }

  return (
    <Dialog open title={t('adminPayments.refund.title')} description={t('adminPayments.refund.description', { refundable: money(refundableMinor, payment.currency) })} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="refund-form">
        {failure && Object.keys(server).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Alert tone="warning" title={t('adminPayments.refund.providerTitle')}>
          {t(payment.sandbox ? 'adminPayments.refund.providerSandbox' : 'adminPayments.refund.provider')}
        </Alert>
        <SegmentedControl<RefundForm['kind']>
          label={t('adminPayments.refund.kind')}
          value={form.kind}
          onChange={(kind) => set('kind', kind)}
          options={[
            { value: 'full', label: t('adminPayments.refund.full') },
            { value: 'partial', label: t('adminPayments.refund.partial') },
          ]}
        />
        {form.kind === 'partial' ? (
          <Input
            label={t('adminPayments.refund.amount')}
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => set('amount', e.target.value)}
            hint={t('adminPayments.refund.amountHint', { max: money(refundableMinor, payment.currency) })}
            error={shown('amount') ?? server.amount_minor}
            required
          />
        ) : null}
        <Textarea
          label={t('adminPayments.refund.reason')}
          value={form.reason}
          maxLength={500}
          rows={3}
          onChange={(e) => set('reason', e.target.value)}
          hint={t('adminPayments.reasonHint')}
          error={shown('reason') ?? server.reason}
          required
        />
        <div className="flex flex-col gap-1">
          <Checkbox
            label={t('adminPayments.refund.confirm', {
              amount: amount !== null && amount <= refundableMinor ? money(amount, payment.currency) : '—',
              name: payment.customer?.name ?? t('adminPayments.accountGone'),
            })}
            checked={form.confirmed}
            onChange={(e) => set('confirmed', e.target.checked)}
          />
          {shown('confirm') ?? server.confirm ? <p className="text-xs text-danger-strong">{shown('confirm') ?? server.confirm}</p> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" variant="danger" loading={write.isPending}>
            {t('adminPayments.refund.submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Record a dispute an admin learned of outside a webhook (`payments.edit`): optional amount and code, required reason. */
export function DisputeDialog({ payment, onClose }: { payment: AdminPayment; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const money = useMoney()
  const [amount, setAmount] = useState('')
  const [code, setCode] = useState('')
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const minor = amount.trim() === '' ? null : parseMoney(amount)
  const amountError = amount.trim() !== '' && (minor === null || minor < 1 || minor > payment.amount_minor)
  const reasonError = reason.trim().length < 3
  const write = usePaymentWrite(() => ({
    path: `/admin/payments/${payment.uuid}/disputes`,
    method: 'POST',
    body: { ...(minor !== null ? { amount_minor: minor } : {}), ...(code.trim() ? { reason_code: code.trim() } : {}), reason: reason.trim() },
  }))
  const server = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (amountError || reasonError) return
    write.mutate(undefined, {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminPayments.saved'), tone: 'success' })
        onClose()
      },
    })
  }
  return (
    <Dialog open title={t('adminPayments.dispute.title')} description={t('adminPayments.dispute.description')} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="dispute-form">
        {failure && Object.keys(server).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Input
          label={t('adminPayments.dispute.amount')}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          hint={t('adminPayments.dispute.amountHint', { max: money(payment.amount_minor, payment.currency) })}
          error={(checked && amountError ? t('adminPayments.dispute.amountError') : undefined) ?? server.amount_minor}
        />
        <Input label={t('adminPayments.dispute.code')} value={code} maxLength={80} onChange={(e) => setCode(e.target.value)} error={server.reason_code} />
        <Textarea
          label={t('adminPayments.dispute.reason')}
          value={reason}
          maxLength={1000}
          rows={3}
          onChange={(e) => setReason(e.target.value)}
          hint={t('adminPayments.reasonHint')}
          error={(checked && reasonError ? t('adminPayments.reasonError') : undefined) ?? server.reason}
          required
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={write.isPending}>
            {t('adminPayments.dispute.submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Change a dispute's status (`payments.edit`) with a required reason. */
export function DisputeStatusDialog({ dispute, onClose }: { dispute: PaymentDispute; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const label = usePaymentLabel()
  const [status, setStatus] = useState<DisputeStatus>(dispute.status)
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const write = usePaymentWrite(() => ({ path: `/admin/payments/disputes/${dispute.uuid}`, method: 'PATCH', body: { status, reason: reason.trim() } }))
  const server = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const reasonError = reason.trim().length < 3
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (reasonError) return
    write.mutate(undefined, {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminPayments.saved'), tone: 'success' })
        onClose()
      },
    })
  }
  return (
    <Dialog open title={t('adminPayments.dispute.updateTitle')} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="dispute-status-form">
        {failure && Object.keys(server).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Select label={t('adminPayments.table.status')} value={status} onChange={(e) => setStatus(e.target.value as DisputeStatus)} error={server.status}>
          {DISPUTE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {label('disputeStatuses', value)}
            </option>
          ))}
        </Select>
        <Textarea
          label={t('adminPayments.reason')}
          value={reason}
          maxLength={500}
          rows={3}
          onChange={(e) => setReason(e.target.value)}
          hint={t('adminPayments.reasonHint')}
          error={(checked && reasonError ? t('adminPayments.reasonError') : undefined) ?? server.reason}
          required
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={write.isPending}>
            {t('adminPayments.dispute.updateSubmit')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** One refund: status, amount, reason, who asked, the provider's reference; status check and credit note. */
export function RefundItem({ refund, currency, showPayment = false }: { refund: PaymentRefund; currency: string; showPayment?: boolean }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const label = usePaymentLabel()
  const money = useMoney()
  const when = useWhen()
  const sync = usePaymentWrite(() => ({ path: `/admin/payments/refunds/${refund.uuid}/sync`, method: 'POST', body: {} }))
  const open = refund.status === 'requested' || refund.status === 'pending'
  const check = () =>
    sync.mutate(undefined, {
      onSuccess: (result) => {
        const status = (result.data as { refund?: PaymentRefund }).refund?.status
        toast.show({ title: t('adminPayments.refund.checked', { status: label('refundStatuses', status) }), tone: 'success' })
      },
      onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }),
    })
  return (
    <li className="flex flex-wrap items-center gap-2 py-3 first:pt-0 last:pb-0" data-testid={`refund-${refund.uuid}`}>
      <div className="min-w-0 basis-full sm:flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <RefundStatusBadge status={refund.status} />
          <span className="font-medium text-foreground">{money(refund.amount_minor, refund.currency || currency)}</span>
          <Badge tone="neutral">{label('refundTypes', refund.type)}</Badge>
          {refund.credit_note_number ? <span className="font-mono text-xs text-muted">{refund.credit_note_number}</span> : null}
        </p>
        {showPayment && refund.payment ? (
          <p className="text-xs break-words text-muted">
            {[refund.payment.customer?.name ?? t('adminPayments.accountGone'), refund.payment.customer?.email].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        {refund.reason ? <p className="mt-1 text-sm break-words whitespace-pre-line text-foreground">{refund.reason}</p> : null}
        <p className="text-xs break-words text-muted">
          {[
            refund.requested_by ? t('adminPayments.refund.by', { name: refund.requested_by.name }) : null,
            when(refund.requested_at),
            refund.provider_reference,
            refund.failure_code ? label('failureCodes', refund.failure_code) : null,
            refund.succeeded_at ? t('adminPayments.refund.succeededAt', { date: when(refund.succeeded_at) }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {open ? <p className="text-xs text-warning-strong">{t('adminPayments.refund.waiting')}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {showPayment && refund.payment ? (
          <ButtonLink size="sm" variant="ghost" to={paths.admin.payment(refund.payment.uuid)}>
            {t('adminPayments.refund.openPayment')}
          </ButtonLink>
        ) : null}
        {open && can('payments.refund') ? (
          <Button size="sm" variant="secondary" icon={RefreshCw} loading={sync.isPending} onClick={check}>
            {t('adminPayments.refund.sync')}
          </Button>
        ) : null}
        {refund.status === 'succeeded' && can('invoices.view') ? (
          <DownloadButton size="sm" onDownload={() => downloadCreditNote({ uuid: refund.uuid, number: refund.credit_note_number })}>
            {t('adminPayments.refund.creditNote')}
          </DownloadButton>
        ) : null}
      </div>
    </li>
  )
}
