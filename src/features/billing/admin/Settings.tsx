import { Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, FormActions, Input, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { useAdminBillingSettings, useSaveAdminBillingSettings } from '../adminQueries'
import type { AdminBillingSettings } from '../adminTypes'

/** Super Admin: subscription enforcement, free trial, grace period and reminder days. */
export function BillingSettings() {
  const settings = useAdminBillingSettings()
  if (!settings.data) return <QueryState skeleton="form" isPending={settings.isPending} isError={settings.isError} error={settings.error} onRetry={() => void settings.refetch()} />
  return <SettingsForm settings={settings.data} />
}

/** "7, 3, 1" → [7, 3, 1]; anything that is not a whole number stays NaN so the server rejects it. */
function parseDays(value: string): number[] {
  return value
    .split(/[\s,]+/)
    .filter((part) => part !== '')
    .map((part) => (/^\d+$/.test(part) ? Number(part) : NaN))
}

function SettingsForm({ settings }: { settings: AdminBillingSettings }) {
  const { t, i18n } = useTranslation()
  const save = useSaveAdminBillingSettings()
  const [enforcement, setEnforcement] = useState(settings.enforcement_enabled)
  const [trial, setTrial] = useState(settings.trial_enabled)
  const [trialDays, setTrialDays] = useState(String(settings.trial_days))
  const [graceDays, setGraceDays] = useState(String(settings.grace_days))
  const [reminders, setReminders] = useState(settings.reminder_days.join(', '))
  const toast = useToast()
  const errors = fieldErrors(save.error)
  const message = requestError(save.error, t)
  const reminderError = Object.entries(errors).find(([field]) => field.startsWith('reminder_days'))?.[1]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        enforcement_enabled: enforcement,
        trial_enabled: trial,
        trial_days: Number(trialDays),
        grace_days: Number(graceDays),
        reminder_days: parseDays(reminders),
      },
      { onSuccess: (result) => void toast.show({ title: result.message ?? t('adminBilling.settings.saved'), tone: 'success' }) },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="billing-settings">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="billing-enforcement-heading">
          <CardHeader id="billing-enforcement-heading" title={t('adminBilling.settings.enforcementTitle')} description={t('adminBilling.settings.enforcementDescription')} />
          <CardBody className="flex flex-col gap-4">
            <Checkbox label={t('adminBilling.settings.enforcement')} checked={enforcement} onChange={(e) => setEnforcement(e.target.checked)} />
            <Alert tone={enforcement ? 'warning' : 'info'}>{enforcement ? t('adminBilling.settings.enforcementOn') : t('adminBilling.settings.enforcementOff')}</Alert>
            <p className="text-xs text-muted">
              {[
                t('adminBilling.settings.timezone', { timezone: settings.timezone }),
                t('adminBilling.settings.currency', { currency: settings.currency }),
                t('adminBilling.settings.tax', { percent: settings.tax_percent }),
                settings.updated_at ? t('adminBilling.settings.updated', { time: formatDateTime(settings.updated_at, i18n.resolvedLanguage) }) : t('adminBilling.settings.notSaved'),
              ].join(' · ')}
            </p>
          </CardBody>
        </Card>

        <Card role="region" aria-labelledby="billing-periods-heading">
          <CardHeader id="billing-periods-heading" title={t('adminBilling.settings.periodsTitle')} description={t('adminBilling.settings.periodsDescription')} />
          <CardBody className="flex flex-col gap-4">
            <Checkbox label={t('adminBilling.settings.trialEnabled')} checked={trial} onChange={(e) => setTrial(e.target.checked)} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('adminBilling.settings.trialDays')}
                type="number"
                min={0}
                max={365}
                value={trialDays}
                disabled={!trial}
                onChange={(e) => setTrialDays(e.target.value)}
                error={errors.trial_days}
              />
              <Input
                label={t('adminBilling.settings.graceDays')}
                type="number"
                min={0}
                max={60}
                value={graceDays}
                onChange={(e) => setGraceDays(e.target.value)}
                hint={t('adminBilling.settings.graceHint')}
                error={errors.grace_days}
              />
            </div>
            <Input
              label={t('adminBilling.settings.reminderDays')}
              value={reminders}
              inputMode="numeric"
              onChange={(e) => setReminders(e.target.value)}
              hint={t('adminBilling.settings.reminderHint')}
              error={reminderError}
            />
          </CardBody>
        </Card>
      </div>
      <FormActions sticky>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {t('adminBilling.settings.save')}
        </Button>
      </FormActions>
    </form>
  )
}
