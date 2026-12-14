import { Plus, Save, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, FormActions, IconButton, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { FinanceNav, FinanceState } from '@/features/finance/components'
import { useCategoryActions, useFinanceCategories, useFinanceSettings, useSaveFinanceSettings } from '@/features/finance/queries'
import type { FinanceDirection, FinanceSettings } from '@/features/finance/types'
import { requestError } from '@/features/tasks/errors'

/** Advocate: invoice and receipt numbering, due dates, fee reminders, invoice details and own categories. */
export function FinanceSettingsPage() {
  const { t } = useTranslation()
  const query = useFinanceSettings()

  return (
    <div className="flex flex-col gap-6" data-testid="finance-settings">
      <PageHeader title={t('finance.settings.title')} description={t('finance.settings.description')} />
      <FinanceNav />
      {!query.data ? (
        <FinanceState query={query} skeleton="form" />
      ) : (
        <>
          <SettingsForm key={JSON.stringify(query.data)} settings={query.data} />
          <Categories canManage={query.data.can_manage} />
        </>
      )}
    </div>
  )
}

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

function SettingsForm({ settings }: { settings: FinanceSettings }) {
  const { t } = useTranslation()
  const save = useSaveFinanceSettings()
  const readOnly = !settings.can_manage
  const [form, setForm] = useState({
    invoice_prefix: settings.invoice_prefix,
    invoice_next_number: String(settings.invoice_next_number),
    receipt_prefix: settings.receipt_prefix,
    receipt_next_number: String(settings.receipt_next_number),
    number_padding: String(settings.number_padding),
    default_due_days: String(settings.default_due_days),
    reminder_days: settings.reminder_days.join(', '),
    overdue_reminder_every: String(settings.overdue_reminder_every),
    business_name: settings.business_name ?? '',
    business_address: settings.business_address ?? '',
    tax_label: settings.tax_label ?? '',
    tax_id: settings.tax_id ?? '',
    invoice_terms: settings.invoice_terms ?? '',
  })
  const [withYear, setWithYear] = useState(settings.number_with_year)
  const [reminders, setReminders] = useState(settings.reminders_enabled)
  const [local, setLocal] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<string | null>(null)
  const toast = useToast()
  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error, t)

  const bind = (key: keyof typeof form) => ({
    value: form[key],
    disabled: readOnly,
    onChange: (event: { target: { value: string } }) => {
      setSaved(null)
      setForm((current) => ({ ...current, [key]: event.target.value }))
    },
    error: errors[key],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    const whole = (key: keyof typeof form, min: number, max: number) => {
      const value = form[key].trim()
      if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) problems[key] = t('finance.settings.numberRange', { min, max })
      return Number(value)
    }
    const days = form.reminder_days
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '')
    if (days.some((part) => !/^\d+$/.test(part) || Number(part) > 60) || days.length > 5 || new Set(days.map(Number)).size !== days.length) {
      problems.reminder_days = t('finance.settings.reminderDaysInvalid')
    }
    const input = {
      invoice_prefix: form.invoice_prefix.trim(),
      invoice_next_number: whole('invoice_next_number', 1, 999999999),
      receipt_prefix: form.receipt_prefix.trim(),
      receipt_next_number: whole('receipt_next_number', 1, 999999999),
      number_padding: whole('number_padding', 1, 8),
      number_with_year: withYear,
      default_due_days: whole('default_due_days', 0, 365),
      reminders_enabled: reminders,
      reminder_days: days.map(Number),
      overdue_reminder_every: whole('overdue_reminder_every', 0, 60),
      business_name: blank(form.business_name),
      business_address: blank(form.business_address),
      tax_label: blank(form.tax_label),
      tax_id: blank(form.tax_id),
      invoice_terms: blank(form.invoice_terms),
    }
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    save.mutate(input, {
      onSuccess: (result) => {
        setSaved(result.message ?? null)
        toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
      },
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {readOnly ? <Alert tone="info">{t('finance.settings.readOnly')}</Alert> : null}
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : saved ? (
        <Alert tone="success" role="status">
          {saved}
        </Alert>
      ) : null}

      <Card>
        <CardHeader title={t('finance.settings.numbering')} description={t('finance.settings.numberingHint')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label={t('finance.settings.invoicePrefix')} maxLength={20} {...bind('invoice_prefix')} />
          <Input label={t('finance.settings.invoiceNext')} inputMode="numeric" {...bind('invoice_next_number')} />
          <Input label={t('finance.settings.receiptPrefix')} maxLength={20} {...bind('receipt_prefix')} />
          <Input label={t('finance.settings.receiptNext')} inputMode="numeric" {...bind('receipt_next_number')} />
          <Input label={t('finance.settings.padding')} hint={t('finance.settings.paddingHint')} inputMode="numeric" {...bind('number_padding')} />
          <Checkbox
            className="sm:pt-8"
            label={t('finance.settings.withYear')}
            checked={withYear}
            disabled={readOnly}
            onChange={(event) => {
              setSaved(null)
              setWithYear(event.target.checked)
            }}
          />
          <p className="text-sm text-muted sm:col-span-2 sm:pt-8" data-testid="number-preview">
            {t('finance.settings.preview', { invoice: settings.next_invoice_preview, receipt: settings.next_receipt_preview })}
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('finance.settings.reminders')} description={t('finance.settings.remindersHint')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label={t('finance.settings.dueDays')} hint={t('finance.settings.dueDaysHint')} inputMode="numeric" {...bind('default_due_days')} />
          <Checkbox
            className="sm:pt-8"
            label={t('finance.settings.remindersEnabled')}
            checked={reminders}
            disabled={readOnly}
            onChange={(event) => {
              setSaved(null)
              setReminders(event.target.checked)
            }}
          />
          <Input label={t('finance.settings.reminderDays')} hint={t('finance.settings.reminderDaysHint')} {...bind('reminder_days')} />
          <Input label={t('finance.settings.overdueEvery')} hint={t('finance.settings.overdueEveryHint')} inputMode="numeric" {...bind('overdue_reminder_every')} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('finance.settings.invoiceDetails')} description={t('finance.settings.invoiceDetailsHint')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('finance.settings.businessName')} placeholder={settings.business_name_default} maxLength={200} {...bind('business_name')} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t('finance.settings.taxLabel')} placeholder="GSTIN" maxLength={30} {...bind('tax_label')} />
            <Input label={t('finance.settings.taxId')} maxLength={40} {...bind('tax_id')} />
          </div>
          <Textarea label={t('finance.settings.businessAddress')} rows={3} maxLength={400} {...bind('business_address')} />
          <Textarea label={t('finance.settings.terms')} hint={t('finance.settings.termsHint')} rows={3} maxLength={600} {...bind('invoice_terms')} />
        </CardBody>
      </Card>

      {readOnly ? null : (
        <FormActions sticky>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('finance.settings.save')}
          </Button>
        </FormActions>
      )}
    </form>
  )
}

/** The practice's own income and expense categories, beside the built-in ones. */
function Categories({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation()
  const query = useFinanceCategories()
  const actions = useCategoryActions()
  const [direction, setDirection] = useState<FinanceDirection>('expense')
  const [name, setName] = useState('')
  const failure = requestError(actions.add.error, t) ?? requestError(actions.remove.error, t)
  const nameError = fieldErrors(actions.add.error).name

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim().length < 2) return
    actions.add.mutate({ direction, name: name.trim() }, { onSuccess: () => setName('') })
  }

  return (
    <Card role="region" aria-labelledby="finance-categories">
      <CardHeader id="finance-categories" title={t('finance.settings.categories')} description={t('finance.settings.categoriesHint')} />
      <CardBody className="flex flex-col gap-4">
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {!query.data ? (
          <FinanceState query={query} />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(['expense', 'income'] as const).map((group) => (
                <div key={group}>
                  <h3 className="text-sm font-semibold text-foreground">{t(group === 'expense' ? 'finance.entries.expenses' : 'finance.entries.otherIncome')}</h3>
                  <ul className="mt-2 flex flex-wrap gap-2" data-testid={`categories-${group}`}>
                    {query.data.built_in[group].map((category) => (
                      <li key={category}>
                        <Badge tone="neutral">{t(`finance.categories.${category}`)}</Badge>
                      </li>
                    ))}
                    {query.data.custom
                      .filter((category) => category.direction === group)
                      .map((category) => (
                        <li key={category.uuid} className="inline-flex items-center gap-1 rounded-sm bg-primary-soft pl-2 text-xs font-medium text-primary">
                          <span className={category.is_active ? undefined : 'line-through'}>{category.name}</span>
                          {canManage && category.is_active ? (
                            <IconButton
                              icon={Trash2}
                              className="size-7"
                              label={t('finance.settings.removeCategory', { name: category.name })}
                              onClick={() => actions.remove.mutate(category.uuid)}
                            />
                          ) : (
                            <span className="pr-2">{category.is_active ? '' : t('finance.settings.categoryOff')}</span>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
            {canManage ? (
              <form onSubmit={add} noValidate className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-end">
                <Select label={t('finance.settings.categoryKind')} value={direction} onChange={(event) => setDirection(event.target.value as FinanceDirection)}>
                  <option value="expense">{t('finance.entries.expenses')}</option>
                  <option value="income">{t('finance.entries.otherIncome')}</option>
                </Select>
                <Input label={t('finance.settings.categoryName')} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} error={nameError} />
                <Button type="submit" variant="secondary" icon={Plus} loading={actions.add.isPending} disabled={name.trim().length < 2}>
                  {t('finance.settings.addCategory')}
                </Button>
              </form>
            ) : null}
          </>
        )}
      </CardBody>
    </Card>
  )
}
