import { Plus, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Checkbox, FormActions, FormSection, Input, PageHeader, QueryStates, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useInvoiceSettings, useReminderSettings, useSaveInvoiceSettings, useSaveReminderSettings } from '@/features/admin/payments/queries'
import {
  AFTER_EXPIRY_PRESETS,
  REMINDER_DAY_PRESETS,
  invoiceSettingsForm,
  invoiceSettingsPayload,
  parseDay,
  toggleDay,
  validateInvoiceSettings,
  type InvoiceSettingsForm,
} from '@/features/admin/payments/settings'
import { REMINDER_CHANNELS, type InvoiceSettings, type ReminderSettings } from '@/features/admin/payments/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { cn } from '@/lib/cn'

/**
 * Super Admin: billing settings (Phase 17 D11, D12) — business and tax details printed on invoices and the renewal
 * reminder schedule and channels. `billing.view` to read, `billing.edit` to save (the password is asked for again).
 */
export function BillingSettingsAdminPage() {
  const { t } = useTranslation()
  const invoices = useInvoiceSettings()
  const reminders = useReminderSettings()
  return (
    <div className="flex flex-col gap-6" data-testid="billing-settings">
      <PageHeader title={t('adminPayments.settings.title')} description={t('adminPayments.settings.description')} />
      {invoices.data ? (
        <InvoiceSettingsCard key={`invoices-${invoices.data.updated_at ?? 'new'}`} settings={invoices.data} />
      ) : (
        <QueryStates skeleton="form" isPending={invoices.isPending} isError={invoices.isError} error={invoices.error} onRetry={() => void invoices.refetch()} />
      )}
      {reminders.data ? (
        <ReminderSettingsCard key={`reminders-${reminders.data.updated_at ?? 'new'}`} settings={reminders.data} />
      ) : invoices.data ? (
        <QueryStates skeleton="form" isPending={reminders.isPending} isError={reminders.isError} error={reminders.error} onRetry={() => void reminders.refetch()} />
      ) : null}
    </div>
  )
}

function InvoiceSettingsCard({ settings }: { settings: InvoiceSettings }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const save = useSaveInvoiceSettings()
  const editable = can('billing.edit')
  const [form, setForm] = useState<InvoiceSettingsForm>(() => invoiceSettingsForm(settings))
  const [checked, setChecked] = useState(false)
  const local = validateInvoiceSettings(form)
  const server = fieldErrors(save.error)
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const set = <K extends keyof InvoiceSettingsForm>(key: K, value: InvoiceSettingsForm[K]) => setForm((current) => ({ ...current, [key]: value }))
  const error = (field: keyof InvoiceSettingsForm) => (checked && local[field] ? t(`adminPayments.settings.errors.${local[field]}`) : undefined) ?? server[field]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (Object.keys(local).length > 0) return
    save.mutate(invoiceSettingsPayload(form), { onSuccess: (result) => toast.show({ title: result.message ?? t('adminPayments.saved'), tone: 'success' }) })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="invoice-settings-form">
      {failure && Object.keys(server).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {!editable ? <Alert tone="info">{t('adminPayments.settings.readOnly')}</Alert> : null}
      <FormSection id="billing-business" title={t('adminPayments.settings.businessTitle')} description={t('adminPayments.settings.businessHelp')}>
        <Input label={t('adminPayments.settings.sellerName')} value={form.seller_name} maxLength={160} disabled={!editable} onChange={(e) => set('seller_name', e.target.value)} error={error('seller_name')} />
        <Input label={t('adminPayments.settings.sellerState')} value={form.seller_state} maxLength={80} disabled={!editable} onChange={(e) => set('seller_state', e.target.value)} error={error('seller_state')} />
        <Textarea
          label={t('adminPayments.settings.sellerAddress')}
          value={form.seller_address}
          maxLength={500}
          rows={3}
          disabled={!editable}
          onChange={(e) => set('seller_address', e.target.value)}
          error={error('seller_address')}
          className="sm:col-span-2"
        />
        <Input
          label={t('adminPayments.settings.gstin')}
          value={form.seller_gstin}
          maxLength={15}
          disabled={!editable}
          onChange={(e) => set('seller_gstin', e.target.value.toUpperCase())}
          hint={t('adminPayments.settings.gstinHint')}
          error={error('seller_gstin')}
        />
        <Input
          label={t('adminPayments.settings.invoicePrefix')}
          value={form.invoice_prefix}
          maxLength={20}
          disabled={!editable}
          onChange={(e) => set('invoice_prefix', e.target.value)}
          hint={t('adminPayments.settings.invoicePrefixHint')}
          error={error('invoice_prefix')}
        />
      </FormSection>
      <FormSection id="billing-tax" title={t('adminPayments.settings.taxTitle')} description={t('adminPayments.settings.taxHelp')}>
        <Input label={t('adminPayments.settings.taxLabel')} value={form.tax_label} maxLength={40} disabled={!editable} onChange={(e) => set('tax_label', e.target.value)} hint={t('adminPayments.settings.taxLabelHint')} error={error('tax_label')} />
        <Input
          label={t('adminPayments.settings.taxPercent')}
          inputMode="decimal"
          value={form.tax_percent}
          disabled={!editable}
          onChange={(e) => set('tax_percent', e.target.value)}
          hint={t('adminPayments.settings.taxPercentHint')}
          error={error('tax_percent')}
        />
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Alert tone="warning" title={t('adminPayments.settings.taxReadyWarningTitle')}>
            <span data-testid="tax-ready-warning">{t('adminPayments.settings.taxReadyWarning')}</span>
          </Alert>
          <Checkbox label={t('adminPayments.settings.taxInvoiceReady')} checked={form.tax_invoice_ready} disabled={!editable} onChange={(e) => set('tax_invoice_ready', e.target.checked)} />
          {error('tax_invoice_ready') ? <p className="text-xs text-danger-strong">{error('tax_invoice_ready')}</p> : null}
        </div>
      </FormSection>
      {editable ? (
        <FormActions>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('adminPayments.settings.saveBusiness')}
          </Button>
        </FormActions>
      ) : null}
    </form>
  )
}

function DayChips({
  label,
  days,
  presets,
  min,
  max,
  order,
  disabled,
  dayLabel,
  onChange,
  testId,
}: {
  label: string
  days: number[]
  presets: readonly number[]
  min: number
  max: number
  order: 'asc' | 'desc'
  disabled: boolean
  dayLabel: (day: number) => string
  onChange: (days: number[]) => void
  testId: string
}) {
  const { t } = useTranslation()
  const [extra, setExtra] = useState('')
  const [invalid, setInvalid] = useState(false)
  const shown = [...new Set([...presets, ...days])].sort((a, b) => (order === 'desc' ? b - a : a - b))
  const add = () => {
    const day = parseDay(extra, min, max)
    if (day === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setExtra('')
    if (!days.includes(day)) onChange(toggleDay(days, day, order))
  }
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 sm:col-span-2" data-testid={testId}>
      <legend className="mb-1 text-sm font-medium text-foreground">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {shown.map((day) => {
          const on = days.includes(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onChange(toggleDay(days, day, order))}
              className={cn(
                'rounded-control border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-foreground hover:bg-surface-muted',
              )}
            >
              {dayLabel(day)}
            </button>
          )
        })}
      </div>
      {disabled ? null : (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-end gap-2">
            <Input label={t('adminPayments.settings.addDay')} inputMode="numeric" value={extra} onChange={(e) => setExtra(e.target.value)} className="w-40" />
            <Button type="button" variant="secondary" icon={Plus} onClick={add}>
              {t('adminPayments.settings.add')}
            </Button>
          </div>
          <p className={cn('text-xs', invalid ? 'font-medium text-danger-strong' : 'text-muted')}>
            {t(invalid ? 'adminPayments.settings.addDayError' : 'adminPayments.settings.addDayHint', { min, max })}
          </p>
        </div>
      )}
    </fieldset>
  )
}

function ReminderSettingsCard({ settings }: { settings: ReminderSettings }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const save = useSaveReminderSettings()
  const editable = can('billing.edit')
  const [before, setBefore] = useState<number[]>(settings.reminder_days)
  const [after, setAfter] = useState<number[]>(settings.after_expiry_days)
  const [channels, setChannels] = useState<string[]>(settings.reminder_channels.filter((channel) => channel !== 'in_app'))
  const server = fieldErrors(save.error)
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const firstError = (prefix: string) => Object.entries(server).find(([field]) => field === prefix || field.startsWith(`${prefix}.`))?.[1]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      { reminder_days: before, after_expiry_days: after, reminder_channels: channels },
      { onSuccess: (result) => toast.show({ title: result.message ?? t('adminPayments.saved'), tone: 'success' }) },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="reminder-settings-form">
      {failure && Object.keys(server).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {!settings.enforcement_enabled ? <Alert tone="info">{t('adminPayments.settings.remindersOff')}</Alert> : null}
      <FormSection id="billing-reminders" title={t('adminPayments.settings.remindersTitle')} description={t('adminPayments.settings.remindersHelp')}>
        <DayChips
          testId="reminder-days"
          label={t('adminPayments.settings.beforeDays')}
          days={before}
          presets={REMINDER_DAY_PRESETS}
          min={0}
          max={90}
          order="desc"
          disabled={!editable}
          dayLabel={(day) => (day === 0 ? t('adminPayments.settings.expiryDay') : t('adminPayments.settings.daysBefore', { count: day }))}
          onChange={setBefore}
        />
        {firstError('reminder_days') ? <p className="text-xs text-danger-strong sm:col-span-2">{firstError('reminder_days')}</p> : null}
        <DayChips
          testId="after-expiry-days"
          label={t('adminPayments.settings.afterDays')}
          days={after}
          presets={AFTER_EXPIRY_PRESETS}
          min={1}
          max={90}
          order="asc"
          disabled={!editable}
          dayLabel={(day) => t('adminPayments.settings.daysAfter', { count: day })}
          onChange={setAfter}
        />
        {firstError('after_expiry_days') ? <p className="text-xs text-danger-strong sm:col-span-2">{firstError('after_expiry_days')}</p> : null}
        <p className="text-xs text-muted sm:col-span-2">{t('adminPayments.settings.afterDaysHelp')}</p>
      </FormSection>
      <FormSection id="billing-channels" title={t('adminPayments.settings.channelsTitle')} description={t('adminPayments.settings.channelsHelp')} columns={1}>
        <ul className="flex flex-col divide-y divide-border" data-testid="reminder-channels">
          {REMINDER_CHANNELS.map((channel) => (
            <li key={channel} className="flex flex-col gap-1 py-2">
              <Checkbox
                label={t(`adminPayments.channels.${channel}`)}
                checked={channel === 'in_app' || channels.includes(channel)}
                disabled={!editable || channel === 'in_app'}
                onChange={(e) => setChannels((current) => (e.target.checked ? [...current, channel] : current.filter((value) => value !== channel)))}
              />
              <p className="ps-7 text-xs text-muted">{t(`adminPayments.channelNotes.${channel}`)}</p>
            </li>
          ))}
        </ul>
        {firstError('reminder_channels') ? <p className="text-xs text-danger-strong">{firstError('reminder_channels')}</p> : null}
      </FormSection>
      {editable ? (
        <FormActions>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('adminPayments.settings.saveReminders')}
          </Button>
        </FormActions>
      ) : null}
    </form>
  )
}
