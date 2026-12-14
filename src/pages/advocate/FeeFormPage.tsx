import { Plus, Save, Send, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, IconButton, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { feeTotals, moneyInput, parseMoney, parseQuantity, type DraftItem } from '@/features/finance/calc'
import { AmountRows, FinanceState } from '@/features/finance/components'
import { formatMoney } from '@/features/finance/format'
import { CasePicker, ClientPicker } from '@/features/finance/pickers'
import { useFee, useFinanceSettings, useSaveFee } from '@/features/finance/queries'
import { FEE_TYPES, type FeeDetail, type FeeInput, type FeeType } from '@/features/finance/types'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

interface ItemRow extends DraftItem {
  key: number
  description: string
}

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/** New fee (/advocate/finance/fees/new?client=&case=) or edit (/advocate/finance/fees/:uuid/edit). */
export function FeeFormPage() {
  const { uuid } = useParams()
  const query = useFee(uuid ?? '')
  if (!uuid) return <FeeForm />
  if (!query.data) return <FinanceState query={query} skeleton="form" />
  return <FeeForm fee={query.data} />
}

function FeeForm({ fee }: { fee?: FeeDetail }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const settings = useFinanceSettings()
  const currency = fee?.currency ?? settings.data?.currency ?? 'INR'
  const save = useSaveFee(fee?.uuid)

  const [client, setClient] = useState(fee?.client?.uuid ?? params.get('client') ?? '')
  const [caseUuid, setCaseUuid] = useState(fee?.case?.uuid ?? params.get('case') ?? '')
  const [title, setTitle] = useState(fee?.title ?? '')
  const [feeType, setFeeType] = useState<FeeType>(fee?.fee_type ?? 'fixed')
  const [items, setItems] = useState<ItemRow[]>(() =>
    fee && fee.items.length > 0
      ? fee.items.map((item, index) => ({ key: index, description: item.description, quantity: String(item.quantity), rate: moneyInput(item.rate_minor) }))
      : [{ key: 0, description: '', quantity: '1', rate: '' }],
  )
  const [discount, setDiscount] = useState(fee && fee.discount_minor > 0 ? moneyInput(fee.discount_minor) : '')
  const [tax, setTax] = useState(fee && fee.tax_percent > 0 ? String(fee.tax_percent) : '')
  const [issueDate, setIssueDate] = useState(fee?.issue_date ?? '')
  const [dueDate, setDueDate] = useState(fee?.due_date ?? '')
  const [notes, setNotes] = useState(fee?.notes ?? '')
  const [privateNotes, setPrivateNotes] = useState(fee?.private_notes ?? '')
  const [number, setNumber] = useState('')
  const [local, setLocal] = useState<Record<string, string>>({})

  const totals = feeTotals(items, discount, tax)
  const money = (minor: number) => formatMoney(minor, currency, language)
  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error, t)
  const issued = fee?.status === 'issued'

  const setItem = (key: number, patch: Partial<ItemRow>) => setItems((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const addItem = () => setItems((rows) => [...rows, { key: Math.max(...rows.map((row) => row.key)) + 1, description: '', quantity: '1', rate: '' }])
  const removeItem = (key: number) => setItems((rows) => (rows.length > 1 ? rows.filter((row) => row.key !== key) : rows))

  const validate = (): FeeInput | null => {
    const problems: Record<string, string> = {}
    if (!fee && !client) problems.client = t('finance.form.clientRequired')
    if (title.trim().length < 2) problems.title = t('finance.form.titleRequired')
    const lines = items.map((item, index) => {
      const quantity = parseQuantity(item.quantity)
      const rate = parseMoney(item.rate)
      if (item.description.trim() === '') problems[`items.${index}.description`] = t('finance.form.itemDescriptionRequired')
      if (quantity === null) problems[`items.${index}.quantity`] = t('finance.form.quantityInvalid')
      if (rate === null) problems[`items.${index}.rate_minor`] = t('finance.form.amountInvalid')
      return { description: item.description.trim(), quantity: (quantity ?? 100) / 100, rate_minor: rate ?? 0 }
    })
    const discountMinor = discount.trim() === '' ? 0 : parseMoney(discount)
    if (discountMinor === null) problems.discount_minor = t('finance.form.amountInvalid')
    else if (discountMinor > totals.subtotal_minor) problems.discount_minor = t('finance.form.discountTooLarge')
    if (tax.trim() !== '' && !/^\d{1,3}(\.\d{1,2})?$/.test(tax.trim())) problems.tax_percent = t('finance.form.taxInvalid')
    else if (Number(tax || 0) > 100) problems.tax_percent = t('finance.form.taxInvalid')
    if (issueDate && dueDate && dueDate < issueDate) problems.due_date = t('finance.form.dueBeforeIssue')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return null
    return {
      ...(fee ? {} : { client }),
      case: caseUuid || null,
      title: title.trim(),
      fee_type: feeType,
      items: lines,
      discount_minor: discountMinor ?? 0,
      tax_percent: tax.trim() === '' ? 0 : Number(tax),
      issue_date: issueDate || null,
      due_date: dueDate || null,
      notes: blank(notes),
      private_notes: blank(privateNotes),
    }
  }

  const submit = (issue: boolean) => {
    const input = validate()
    if (!input) return
    save.mutate(issue ? { ...input, issue: true, number: blank(number) } : input, {
      onSuccess: (saved) => {
        toast.show({ title: t(fee ? 'ui.feedback.saved' : 'ui.feedback.created'), tone: 'success' })
        void navigate(paths.advocate.fee(saved.uuid))
      },
    })
  }
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit(false)
  }

  const back = fee ? paths.advocate.fee(fee.uuid) : paths.advocate.fees

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6" data-testid="fee-form">
      <PageHeader
        breadcrumbs={[
          { label: t('finance.title'), to: paths.advocate.finance },
          { label: t('finance.nav.fees'), to: paths.advocate.fees },
          ...(fee ? [{ label: fee.title, to: paths.advocate.fee(fee.uuid) }] : []),
        ]}
        title={fee ? t('finance.form.editTitle') : t('finance.form.newTitle')}
        description={t('finance.form.description')}
      />

      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {issued ? <Alert tone="info">{t('finance.form.issuedNotice', { number: fee.number, paid: money(fee.paid_minor) })}</Alert> : null}

      <Card>
        <CardHeader title={t('finance.form.sectionWho')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fee ? (
            <Input label={t('finance.pickers.client')} value={fee.client?.name ?? ''} disabled readOnly />
          ) : (
            <ClientPicker
              value={client}
              required
              error={errors.client}
              onChange={(value) => {
                setClient(value)
                setCaseUuid('')
              }}
            />
          )}
          <CasePicker key={client} value={caseUuid} client={client || undefined} onChange={setCaseUuid} error={errors.case} disabled={!client} />
          <Input
            label={t('finance.form.title')}
            hint={t('finance.form.titleHint')}
            required
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            error={errors.title}
          />
          <Select label={t('finance.form.feeType')} value={feeType} onChange={(event) => setFeeType(event.target.value as FeeType)} error={errors.fee_type}>
            {FEE_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`finance.feeType.${type}`)}
              </option>
            ))}
          </Select>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('finance.form.sectionItems')} description={t('finance.form.itemsHint')} />
        <CardBody className="flex flex-col gap-4">
          {errors.items ? (
            <Alert tone="danger" role="alert">
              {errors.items}
            </Alert>
          ) : null}
          <ul className="flex flex-col gap-4" aria-label={t('finance.form.sectionItems')}>
            {items.map((item, index) => (
              <li
                key={item.key}
                className="grid grid-cols-1 items-start gap-3 rounded-control border border-border p-3 sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_6rem_9rem_8rem_2.75rem]"
                data-testid="fee-item"
              >
                <Input
                  label={t('finance.form.itemDescription')}
                  className="sm:col-span-2 md:col-span-1"
                  maxLength={300}
                  value={item.description}
                  onChange={(event) => setItem(item.key, { description: event.target.value })}
                  error={errors[`items.${index}.description`]}
                />
                <Input
                  label={t('finance.form.quantity')}
                  inputMode="decimal"
                  value={item.quantity}
                  onChange={(event) => setItem(item.key, { quantity: event.target.value })}
                  error={errors[`items.${index}.quantity`]}
                />
                <Input
                  label={t('finance.form.rate', { currency })}
                  inputMode="decimal"
                  value={item.rate}
                  onChange={(event) => setItem(item.key, { rate: event.target.value })}
                  error={errors[`items.${index}.rate_minor`]}
                />
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-foreground">{t('finance.form.lineAmount')}</span>
                  <span className="flex h-11 items-center text-sm font-semibold text-foreground tabular-nums" data-testid="fee-line-amount">
                    {money(totals.lines[index] ?? 0)}
                  </span>
                </div>
                <div className="flex h-full items-end justify-end pb-0.5">
                  <IconButton
                    icon={Trash2}
                    label={t('finance.form.removeItem', { number: index + 1 })}
                    disabled={items.length === 1}
                    onClick={() => removeItem(item.key)}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div>
            <Button variant="secondary" size="sm" icon={Plus} onClick={addItem} disabled={items.length >= 30}>
              {t('finance.form.addItem')}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 md:grid-cols-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('finance.form.discount', { currency })}
                inputMode="decimal"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
                error={errors.discount_minor}
              />
              <Input
                label={t('finance.form.taxPercent')}
                hint={t('finance.form.taxHint')}
                inputMode="decimal"
                value={tax}
                onChange={(event) => setTax(event.target.value)}
                error={errors.tax_percent}
              />
            </div>
            <div data-testid="fee-totals">
              <AmountRows
                rows={[
                  { label: t('finance.fee.subtotal'), value: money(totals.subtotal_minor) },
                  { label: t('finance.fee.discount'), value: totals.discount_minor > 0 ? `− ${money(totals.discount_minor)}` : money(0) },
                  { label: t('finance.fee.tax'), value: money(totals.tax_minor) },
                  { label: t('finance.fee.total'), value: money(totals.total_minor), strong: true },
                ]}
              />
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('finance.form.sectionDates')} description={t('finance.form.datesHint', { days: settings.data?.default_due_days ?? 15 })} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input type="date" label={t('finance.fee.issueDate')} value={issueDate} onChange={(event) => setIssueDate(event.target.value)} error={errors.issue_date} />
          <Input type="date" label={t('finance.fee.dueDate')} value={dueDate} onChange={(event) => setDueDate(event.target.value)} error={errors.due_date} />
          <Textarea
            label={t('finance.form.notes')}
            hint={t('finance.form.notesHint')}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            error={errors.notes}
          />
          <Textarea
            label={t('finance.form.privateNotes')}
            hint={t('finance.form.privateNotesHint')}
            maxLength={2000}
            value={privateNotes}
            onChange={(event) => setPrivateNotes(event.target.value)}
            error={errors.private_notes}
          />
          {!fee ? (
            <Input
              label={t('finance.form.ownNumber')}
              hint={t('finance.form.ownNumberHint', { next: settings.data?.next_invoice_preview ?? '' })}
              maxLength={40}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              error={errors.number}
            />
          ) : null}
        </CardBody>
      </Card>

      <FormActions sticky>
        <ButtonLink to={back} variant="ghost">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" variant={fee ? 'primary' : 'secondary'} icon={Save} loading={save.isPending}>
          {fee ? t('finance.form.save') : t('finance.form.saveDraft')}
        </Button>
        {!fee ? (
          <Button icon={Send} loading={save.isPending} onClick={() => submit(true)}>
            {t('finance.form.saveAndIssue')}
          </Button>
        ) : null}
      </FormActions>
    </form>
  )
}
