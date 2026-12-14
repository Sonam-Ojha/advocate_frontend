import { Download, Paperclip, Save, Trash2, Upload } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, IconButton, Input, PageHeader, Select, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { useCurrentPractice } from '@/features/chambers/practice'
import { useDocumentsConfig } from '@/features/documents/queries'
import { moneyInput, parseMoney } from '@/features/finance/calc'
import { FinanceState } from '@/features/finance/components'
import { formatBytes } from '@/features/finance/format'
import { CasePicker } from '@/features/finance/pickers'
import { useDownloadFinanceFile, useEntry, useEntryActions, useFinanceCategories, useFinanceSettings, useSaveEntry } from '@/features/finance/queries'
import { PAYMENT_METHODS, type FinanceCategory, type FinanceDirection, type FinanceEntry, type PaymentMethod } from '@/features/finance/types'
import { ConfirmAction } from '@/features/practice/components'
import { todayIso } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

const MAX_BILLS = 5

/** New income / expense entry (/advocate/finance/entries/new?direction=) or edit (/:uuid/edit). */
export function EntryFormPage() {
  const { uuid } = useParams()
  const [params] = useSearchParams()
  const query = useEntry(uuid ?? '')
  if (!uuid) return <EntryForm direction={params.get('direction') === 'income' ? 'income' : 'expense'} />
  if (!query.data) return <FinanceState query={query} skeleton="form" />
  return <EntryForm entry={query.data} direction={query.data.direction} />
}

function EntryForm({ entry, direction }: { entry?: FinanceEntry; direction: FinanceDirection }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const { can } = useCurrentPractice()
  const manage = can('finances.manage')
  const categories = useFinanceCategories()
  const settings = useFinanceSettings()
  const currency = entry?.currency ?? settings.data?.currency ?? 'INR'
  const save = useSaveEntry(entry?.uuid)
  const actions = useEntryActions(entry?.uuid ?? '')
  const download = useDownloadFinanceFile()
  const documents = useDocumentsConfig()
  const fileInput = useRef<HTMLInputElement>(null)
  const today = todayIso()

  const [category, setCategory] = useState(entry ? (entry.custom_category ? `c:${entry.custom_category.uuid}` : entry.category) : '')
  const [date, setDate] = useState(entry?.entry_date ?? today)
  const [amount, setAmount] = useState(entry ? moneyInput(entry.amount_minor) : '')
  const [description, setDescription] = useState(entry?.description ?? '')
  const [party, setParty] = useState(entry?.party ?? '')
  const [method, setMethod] = useState<PaymentMethod | ''>(entry?.method ?? '')
  const [reference, setReference] = useState(entry?.reference ?? '')
  const [caseUuid, setCaseUuid] = useState(entry?.case?.uuid ?? '')
  const [files, setFiles] = useState<File[]>([])
  const [local, setLocal] = useState<Record<string, string>>({})

  const errors = { ...fieldErrors(save.error), ...local }
  const message =
    requestError(save.error, t) ??
    requestError(actions.remove.error, t) ??
    requestError(actions.addFile.error, t) ??
    requestError(actions.removeFile.error, t) ??
    requestError(download.error, t)
  const fileError = errors.file ?? errors.files ?? errors['files.0'] ?? fieldErrors(actions.addFile.error).file
  const back = paths.advocate.entries(direction)
  const accept = documents.allowed_extensions.map((extension) => `.${extension}`).join(',')
  const billCount = entry ? entry.files.length : files.length

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const amountMinor = parseMoney(amount)
    const problems: Record<string, string> = {}
    if (!category) problems.category = t('finance.entry.categoryRequired')
    if (amountMinor === null || amountMinor <= 0) problems.amount_minor = t('finance.form.amountInvalid')
    if (description.trim().length < 2) problems.description = t('finance.entry.descriptionRequired')
    if (!date) problems.entry_date = t('finance.payment.dateRequired')
    else if (date > today) problems.entry_date = t('finance.payment.dateFuture')
    setLocal(problems)
    if (Object.keys(problems).length > 0 || amountMinor === null) return
    const custom = category.startsWith('c:') ? category.slice(2) : null
    save.mutate(
      {
        input: {
          ...(entry ? {} : { direction }),
          category: custom ? null : (category as FinanceCategory),
          custom_category: custom,
          entry_date: date,
          amount_minor: amountMinor,
          description: description.trim(),
          party: party.trim() || null,
          method: method || null,
          reference: reference.trim() || null,
          case: caseUuid || null,
        },
        files,
      },
      {
        onSuccess: () => {
          toast.show({ title: t(entry ? 'ui.feedback.saved' : 'ui.feedback.created'), tone: 'success' })
          void navigate(back)
        },
      },
    )
  }

  const pick = (list: FileList | null) => {
    if (!list || list.length === 0) return
    const picked = [...list]
    if (entry) {
      for (const file of picked.slice(0, MAX_BILLS - entry.files.length)) actions.addFile.mutate(file)
    } else {
      setFiles((current) => [...current, ...picked].slice(0, MAX_BILLS))
    }
    if (fileInput.current) fileInput.current.value = ''
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="entry-form">
      <PageHeader
        breadcrumbs={[
          { label: t('finance.title'), to: paths.advocate.finance },
          { label: t('finance.nav.entries'), to: paths.advocate.entries() },
        ]}
        title={t(entry ? `finance.entry.edit_${direction}` : `finance.entry.new_${direction}`)}
        description={t(`finance.entry.description_${direction}`)}
      />

      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {!categories.data && categories.isError ? <FinanceState query={categories} /> : null}

      <Card>
        <CardHeader title={t('finance.entry.details')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label={t('finance.entries.category')}
            required
            value={category}
            disabled={!manage || categories.isPending}
            onChange={(event) => setCategory(event.target.value)}
            error={errors.category ?? errors.custom_category}
            hint={t('finance.entry.categoryHint')}
          >
            <option value="">{t('finance.entry.chooseCategory')}</option>
            {(categories.data?.built_in[direction] ?? []).map((value) => (
              <option key={value} value={value}>
                {t(`finance.categories.${value}`)}
              </option>
            ))}
            {(categories.data?.custom ?? [])
              .filter((item) => item.direction === direction && (item.is_active || item.uuid === entry?.custom_category?.uuid))
              .map((item) => (
                <option key={item.uuid} value={`c:${item.uuid}`}>
                  {item.name}
                </option>
              ))}
          </Select>
          <Input
            label={t('finance.payment.amount', { currency })}
            required
            inputMode="decimal"
            disabled={!manage}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            error={errors.amount_minor}
          />
          <Input
            label={t('finance.entry.what')}
            required
            maxLength={300}
            className="sm:col-span-2"
            disabled={!manage}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={errors.description}
          />
          <Input type="date" label={t('finance.entry.date')} required max={today} disabled={!manage} value={date} onChange={(event) => setDate(event.target.value)} error={errors.entry_date} />
          <Input
            label={t(direction === 'expense' ? 'finance.entry.paidTo' : 'finance.entry.receivedFrom')}
            maxLength={160}
            disabled={!manage}
            value={party}
            onChange={(event) => setParty(event.target.value)}
            error={errors.party}
          />
          <Select label={t('finance.payment.method')} value={method} disabled={!manage} onChange={(event) => setMethod(event.target.value as PaymentMethod | '')} error={errors.method}>
            <option value="">{t('finance.entry.noMethod')}</option>
            {PAYMENT_METHODS.map((value) => (
              <option key={value} value={value}>
                {t(`finance.method.${value}`)}
              </option>
            ))}
          </Select>
          <Input
            label={t('finance.payment.reference')}
            maxLength={120}
            disabled={!manage}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            error={errors.reference}
          />
          <CasePicker value={caseUuid} onChange={setCaseUuid} label={t('finance.entry.case')} error={errors.case} disabled={!manage} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={t('finance.entry.billsTitle')}
          description={t('finance.entry.billsHint', { max: MAX_BILLS, size: documents.max_upload_mb })}
          action={
            manage ? (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept={accept}
                  className="sr-only"
                  aria-label={t('finance.entry.addBill')}
                  data-testid="bill-input"
                  onChange={(event) => pick(event.target.files)}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Upload}
                  disabled={billCount >= MAX_BILLS}
                  loading={actions.addFile.isPending}
                  onClick={() => fileInput.current?.click()}
                >
                  {t('finance.entry.addBill')}
                </Button>
              </>
            ) : undefined
          }
        />
        <CardBody className="flex flex-col gap-3">
          {fileError ? (
            <Alert tone="danger" role="alert">
              {fileError}
            </Alert>
          ) : null}
          {billCount === 0 ? <p className="text-sm text-muted">{t('finance.entry.noBills')}</p> : null}
          <ul className="flex flex-col gap-2" data-testid="bill-list">
            {entry
              ? entry.files.map((file) => (
                  <li key={file.uuid} className="flex items-center gap-3 rounded-control border border-border px-3 py-2">
                    <Paperclip size={16} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">{file.name}</span>
                      <span className="block text-xs text-muted">{formatBytes(file.size_bytes)}</span>
                    </span>
                    <IconButton
                      icon={Download}
                      label={t('finance.entry.downloadBill', { name: file.name })}
                      onClick={() => download.mutate({ path: `/finance/entries/${entry.uuid}/files/${file.uuid}`, name: file.name })}
                    />
                    {manage ? (
                      <IconButton icon={Trash2} label={t('finance.entry.removeBill', { name: file.name })} onClick={() => actions.removeFile.mutate(file.uuid)} />
                    ) : null}
                  </li>
                ))
              : files.map((file, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-control border border-border px-3 py-2">
                    <Paperclip size={16} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">{file.name}</span>
                      <span className="block text-xs text-muted">{formatBytes(file.size)}</span>
                    </span>
                    <IconButton
                      icon={Trash2}
                      label={t('finance.entry.removeBill', { name: file.name })}
                      onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}
                    />
                  </li>
                ))}
          </ul>
        </CardBody>
      </Card>

      {manage ? (
        <FormActions sticky>
          {entry ? (
            <div className="sm:mr-auto">
              <ConfirmAction
                label={t('finance.entry.delete')}
                question={t('finance.entry.deleteQuestion')}
                confirmLabel={t('finance.entry.delete')}
                icon={Trash2}
                variant="danger"
                pending={actions.remove.isPending}
                onConfirm={() =>
                  actions.remove.mutate(undefined, {
                    onSuccess: () => {
                      toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                      void navigate(back)
                    },
                  })
                }
              />
            </div>
          ) : null}
          <ButtonLink to={back} variant="ghost">
            {t('practice.cancel')}
          </ButtonLink>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('finance.form.save')}
          </Button>
        </FormActions>
      ) : (
        <p className="text-sm text-muted-strong">{t('finance.fee.readOnly')}</p>
      )}
    </form>
  )
}
