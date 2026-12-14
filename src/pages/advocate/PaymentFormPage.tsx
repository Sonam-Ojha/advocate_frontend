import { HandCoins } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { moneyInput, parseMoney } from '@/features/finance/calc'
import { AmountRows, FinanceState } from '@/features/finance/components'
import { formatMoney, newRequestId } from '@/features/finance/format'
import { CasePicker, ClientPicker } from '@/features/finance/pickers'
import { useFee, useFinanceSettings, useRecordPayment } from '@/features/finance/queries'
import { PAYMENT_METHODS, type FeeDetail, type PaymentMethod } from '@/features/finance/types'
import { todayIso } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'

/**
 * Record a payment: for an invoice (?fee=) or as an advance from a client (?client=).
 * Money is only ever recorded here by the advocate — no payment gateway is involved.
 */
export function PaymentFormPage() {
  const [params] = useSearchParams()
  const feeUuid = params.get('fee') ?? ''
  const fee = useFee(feeUuid)
  if (feeUuid && !fee.data) return <FinanceState query={fee} skeleton="form" />
  return <PaymentForm fee={fee.data} presetClient={params.get('client') ?? ''} />
}

function PaymentForm({ fee, presetClient }: { fee?: FeeDetail; presetClient: string }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const navigate = useNavigate()
  const toast = useToast()
  const settings = useFinanceSettings()
  const currency = fee?.currency ?? settings.data?.currency ?? 'INR'
  const record = useRecordPayment()
  // One id per attempt: a double click or a retry after a lost answer never records twice.
  const [requestId] = useState(newRequestId)
  const today = todayIso()

  const [client, setClient] = useState(presetClient)
  const [caseUuid, setCaseUuid] = useState('')
  const [amount, setAmount] = useState(fee ? moneyInput(fee.balance_minor) : '')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [paidOn, setPaidOn] = useState(today)
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [local, setLocal] = useState<Record<string, string>>({})

  const money = (minor: number) => formatMoney(minor, currency, language)
  const errors = { ...fieldErrors(record.error), ...local }
  const duplicate = record.error instanceof ApiError && record.error.code === 'payment_duplicate'
  const message = duplicate ? null : requestError(record.error, t)
  const amountMinor = parseMoney(amount)
  const extra = fee && amountMinor !== null ? Math.max(0, amountMinor - fee.balance_minor) : 0
  const back = fee ? paths.advocate.fee(fee.uuid) : paths.advocate.payments

  const send = (confirmDuplicate: boolean) => {
    const problems: Record<string, string> = {}
    if (!fee && !client) problems.client = t('finance.form.clientRequired')
    if (amountMinor === null || amountMinor <= 0) problems.amount_minor = t('finance.form.amountInvalid')
    if (!paidOn) problems.paid_on = t('finance.payment.dateRequired')
    else if (paidOn > today) problems.paid_on = t('finance.payment.dateFuture')
    setLocal(problems)
    if (Object.keys(problems).length > 0 || amountMinor === null) return
    record.mutate(
      {
        request_id: requestId,
        ...(fee ? { fee: fee.uuid } : { client, case: caseUuid || null }),
        amount_minor: amountMinor,
        method,
        paid_on: paidOn,
        reference: reference.trim() || null,
        notes: notes.trim() || null,
        ...(confirmDuplicate ? { confirm_duplicate: true } : {}),
      },
      {
        onSuccess: (result) => {
          toast.show({ title: result.message || t('ui.feedback.saved'), tone: 'success' })
          void navigate(paths.advocate.payment(result.data.uuid))
        },
      },
    )
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    send(false)
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="payment-form">
      <PageHeader
        breadcrumbs={[
          { label: t('finance.title'), to: paths.advocate.finance },
          fee ? { label: t('finance.nav.fees'), to: paths.advocate.fees } : { label: t('finance.nav.payments'), to: paths.advocate.payments },
          ...(fee ? [{ label: fee.title, to: paths.advocate.fee(fee.uuid) }] : []),
        ]}
        title={fee ? t('finance.payment.newForFee', { number: fee.number ?? fee.title }) : t('finance.payment.newAdvance')}
        description={fee ? t('finance.payment.newForFeeDescription') : t('finance.payment.newAdvanceDescription')}
      />

      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {duplicate ? (
        <Alert tone="warning" role="alert" title={t('finance.payment.duplicateTitle')}>
          <p>{record.error instanceof ApiError ? record.error.message : null}</p>
          <Button variant="secondary" size="sm" className="mt-2" loading={record.isPending} onClick={() => send(true)}>
            {t('finance.payment.recordAnyway')}
          </Button>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t('finance.payment.details')} />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fee ? null : (
              <>
                <ClientPicker
                  value={client}
                  required
                  error={errors.client}
                  onChange={(value) => {
                    setClient(value)
                    setCaseUuid('')
                  }}
                />
                <CasePicker key={client} value={caseUuid} client={client || undefined} onChange={setCaseUuid} disabled={!client} error={errors.case} />
              </>
            )}
            <Input
              label={t('finance.payment.amount', { currency })}
              required
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              error={errors.amount_minor}
              hint={extra > 0 ? t('finance.payment.extraHint', { amount: money(extra) }) : undefined}
            />
            <Select label={t('finance.payment.method')} value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)} error={errors.method}>
              {PAYMENT_METHODS.map((value) => (
                <option key={value} value={value}>
                  {t(`finance.method.${value}`)}
                </option>
              ))}
            </Select>
            <Input type="date" label={t('finance.payment.paidOn')} required max={today} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} error={errors.paid_on} />
            <Input
              label={t('finance.payment.reference')}
              hint={t('finance.payment.referenceHint')}
              maxLength={120}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              error={errors.reference}
            />
            <Textarea
              label={t('finance.payment.notes')}
              className="sm:col-span-2"
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              error={errors.notes}
            />
          </CardBody>
        </Card>

        <Card className="h-fit">
          <CardHeader title={fee ? t('finance.payment.invoice') : t('finance.payment.advanceTitle')} />
          <CardBody className="flex flex-col gap-4">
            {fee ? (
              <AmountRows
                rows={[
                  { label: t('finance.pickers.client'), value: fee.client?.name ?? '—' },
                  { label: t('finance.fee.total'), value: money(fee.total_minor) },
                  { label: t('finance.fee.paid'), value: money(fee.paid_minor) },
                  { label: t('finance.fee.balance'), value: money(fee.balance_minor), strong: true },
                ]}
              />
            ) : (
              <p className="text-sm text-muted">{t('finance.payment.advanceExplained')}</p>
            )}
            <p className="text-xs text-muted">{t('finance.payment.receiptHint')}</p>
          </CardBody>
        </Card>
      </div>

      <FormActions sticky>
        <ButtonLink to={back} variant="ghost">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" icon={HandCoins} loading={record.isPending}>
          {t('finance.payment.record')}
        </Button>
      </FormActions>
    </form>
  )
}
