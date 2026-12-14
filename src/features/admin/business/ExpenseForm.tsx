import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Dialog, Input, Select, Textarea, useToast } from '@/components/ui'
import { useAdminWrite } from '@/features/admin/queries'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { moneyInput, parseMoney } from '@/features/finance/calc'
import { formatMinor, isoDate, longDate } from './format'
import { EXPENSE_CATEGORIES, type BusinessExpense, type ExpenseInput } from './types'

/**
 * Records a business expense (`POST /admin/expenses`) or corrects one (`POST /admin/expenses/{uuid}/replace`: the old entry is
 * voided with the reason and the new one points back to it). Amounts are typed in rupees and sent as integer minor units.
 * Entries are never edited in place.
 */
export function ExpenseFormDialog({
  categories,
  currency,
  replacing,
  onClose,
}: {
  categories: { value: string; label: string }[]
  currency: string
  /** The entry being corrected (replace flow); absent for a new expense. */
  replacing?: BusinessExpense
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const options = categories.length > 0 ? categories : EXPENSE_CATEGORIES.map((value) => ({ value, label: t(`adminBusiness.categories.${value}`) }))
  const [values, setValues] = useState({
    category: replacing?.category ?? options[0]?.value ?? 'other',
    amount: moneyInput(replacing?.amount_minor),
    spent_on: replacing?.spent_on ?? isoDate(new Date()),
    vendor: replacing?.vendor ?? '',
    reference: replacing?.reference ?? '',
    notes: replacing?.notes ?? '',
    reason: '',
  })
  const [checked, setChecked] = useState(false)
  const write = useAdminWrite((body: ExpenseInput) => ({
    path: replacing ? `/admin/expenses/${replacing.uuid}/replace` : '/admin/expenses',
    method: 'POST',
    body,
  }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const amount = parseMoney(values.amount)
  const amountError = values.amount.trim() === '' ? t('adminBusiness.form.amountRequired') : amount === null || amount < 1 ? t('adminBusiness.form.amountInvalid') : undefined
  const reasonError = replacing && values.reason.trim().length < 3 ? t('adminBusiness.expenses.reasonRequired') : undefined
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (amountError || reasonError || amount === null || !values.spent_on) return
    const body: ExpenseInput = {
      category: values.category,
      amount_minor: amount,
      spent_on: values.spent_on,
      ...(values.vendor.trim() ? { vendor: values.vendor.trim() } : {}),
      ...(values.reference.trim() ? { reference: values.reference.trim() } : {}),
      ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
      ...(replacing ? { reason: values.reason.trim() } : {}),
    }
    write.mutate(body, {
      onSuccess: (message) => {
        toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
        onClose()
      },
    })
  }

  return (
    <Dialog
      open
      size="lg"
      title={replacing ? t('adminBusiness.expenses.replaceTitle') : t('adminBusiness.expenses.addTitle')}
      description={
        replacing
          ? t('adminBusiness.expenses.replaceHint', {
              amount: formatMinor(replacing.amount_minor, replacing.currency, i18n.resolvedLanguage),
              date: longDate(replacing.spent_on, i18n.resolvedLanguage),
            })
          : t('adminBusiness.expenses.addHint')
      }
      closeLabel={t('ui.close')}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="expense-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label={t('adminBusiness.expenses.category')} value={values.category} onChange={set('category')} error={errors.category} required>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Input
            label={t('adminBusiness.expenses.amountField', { currency })}
            inputMode="decimal"
            value={values.amount}
            onChange={set('amount')}
            error={(checked ? amountError : undefined) ?? errors.amount_minor}
            required
          />
          <Input label={t('adminBusiness.expenses.date')} type="date" value={values.spent_on} onChange={set('spent_on')} error={errors.spent_on} required />
          <Input label={t('adminBusiness.expenses.vendorOptional')} value={values.vendor} maxLength={160} onChange={set('vendor')} error={errors.vendor} />
          <Input
            label={t('adminBusiness.expenses.referenceOptional')}
            value={values.reference}
            maxLength={120}
            hint={t('adminBusiness.expenses.referenceHint')}
            onChange={set('reference')}
            error={errors.reference}
          />
        </div>
        <Textarea label={t('adminBusiness.expenses.notesOptional')} value={values.notes} maxLength={2000} rows={2} onChange={set('notes')} error={errors.notes} />
        {replacing ? (
          <Textarea
            label={t('adminBusiness.expenses.correctionReason')}
            value={values.reason}
            maxLength={500}
            rows={2}
            onChange={set('reason')}
            error={(checked ? reasonError : undefined) ?? errors.reason}
            required
          />
        ) : null}
        <p className="text-xs text-muted-strong">{t('adminBusiness.expenses.noEditNote')}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={write.isPending}>
            {replacing ? t('adminBusiness.expenses.saveCorrection') : t('adminBusiness.expenses.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
