import { Plus, RotateCcw, Save, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, Input, SkeletonRows } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { useCurrentPractice } from '@/features/chambers/practice'
import { ConfirmAction } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { formatTime } from './format'
import { useReminderSettings, useReminderSettingsMutations } from './queries'
import type { ReminderSettingsData } from './types'

/** Settings (advocates): when hearing reminders go out, for advocates and for clients. */
export function ReminderSettingsCard() {
  const { t } = useTranslation()
  const query = useReminderSettings()
  const mutations = useReminderSettingsMutations()
  // Phase 08: the API's can_edit plus the reminders.settings permission in the selected practice.
  const { can } = useCurrentPractice()
  return (
    <Card role="region" aria-labelledby="reminder-settings-heading" data-testid="reminder-settings">
      <CardHeader
        id="reminder-settings-heading"
        title={t('reminderSettings.title')}
        description={t('reminderSettings.description')}
        action={
          query.data ? (
            <Badge tone={query.data.settings.customized ? 'primary' : 'neutral'}>
              {query.data.settings.customized ? t('reminderSettings.customized') : t('reminderSettings.usingDefaults')}
            </Badge>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        {query.isPending ? (
          <SkeletonRows rows={3} avatar={false} label={t('practice.loading')} className="-mx-4" />
        ) : null}
        {query.isError ? <Alert tone="danger">{t('reminderSettings.loadError')}</Alert> : null}
        {mutations.save.isSuccess ? (
          <Alert tone="success" role="status">
            {t('reminderSettings.saved')}
          </Alert>
        ) : null}
        {mutations.reset.isSuccess ? (
          <Alert tone="success" role="status">
            {t('reminderSettings.resetDone')}
          </Alert>
        ) : null}
        {query.data ? (
          query.data.can_edit && can('reminders.settings') ? (
            <ReminderSettingsForm key={JSON.stringify(query.data.settings)} data={query.data} mutations={mutations} />
          ) : (
            <ReadOnlySettings data={query.data} />
          )
        ) : null}
      </CardBody>
    </Card>
  )
}

function daysText(days: number[], t: ReturnType<typeof useTranslation>['t']): string {
  if (days.length === 0) return t('reminderSettings.off')
  return [...days].sort((a, b) => b - a).map((d) => t('reminderSettings.dayChip', { count: d })).join(', ')
}

function ReadOnlySettings({ data }: { data: ReminderSettingsData }) {
  const { t, i18n } = useTranslation()
  const s = data.settings
  return (
    <>
      <Alert tone="info">{t('reminderSettings.readOnly')}</Alert>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-muted">{t('reminderSettings.advocates')}</dt>
          <dd className="text-foreground">{daysText(s.advocate_days, t)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted">{t('reminderSettings.clients')}</dt>
          <dd className="text-foreground">{s.client_reminders ? daysText(s.client_days, t) : t('reminderSettings.off')}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted">{t('reminderSettings.sendTime')}</dt>
          <dd className="text-foreground">{formatTime(s.send_time, i18n.resolvedLanguage)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted">{t('reminderSettings.timezoneLabel')}</dt>
          <dd className="text-foreground">{s.timezone}</dd>
        </div>
      </dl>
    </>
  )
}

/** First server message for a list field (`advocate_days` or `advocate_days.1`). */
function listError(errors: Record<string, string>, key: string): string | undefined {
  return errors[key] ?? Object.entries(errors).find(([field]) => field.startsWith(`${key}.`))?.[1]
}

function ReminderSettingsForm({ data, mutations }: { data: ReminderSettingsData; mutations: ReturnType<typeof useReminderSettingsMutations> }) {
  const { t } = useTranslation()
  const { save, reset } = mutations
  const [advocateDays, setAdvocateDays] = useState(data.settings.advocate_days)
  const [clientDays, setClientDays] = useState(data.settings.client_days)
  const [sendTime, setSendTime] = useState(data.settings.send_time)
  const [clientReminders, setClientReminders] = useState(data.settings.client_reminders)
  const [timeError, setTimeError] = useState<string | null>(null)
  const errors = fieldErrors(save.error)
  const message = requestError(save.error ?? reset.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{2}:\d{2}$/.test(sendTime)) {
      setTimeError(t('reminderSettings.timeRequired'))
      return
    }
    setTimeError(null)
    reset.reset()
    save.mutate({ advocate_days: advocateDays, client_days: clientDays, send_time: sendTime, client_reminders: clientReminders })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <DaysEditor
        id="advocate-days"
        label={t('reminderSettings.advocates')}
        hint={t('reminderSettings.advocatesHint')}
        days={advocateDays}
        onChange={setAdvocateDays}
        limits={data.limits}
        error={listError(errors, 'advocate_days')}
      />
      <Checkbox label={t('reminderSettings.clientReminders')} checked={clientReminders} onChange={(e) => setClientReminders(e.target.checked)} />
      {clientReminders ? (
        <DaysEditor
          id="client-days"
          label={t('reminderSettings.clients')}
          hint={t('reminderSettings.clientsHint')}
          days={clientDays}
          onChange={setClientDays}
          limits={data.limits}
          error={listError(errors, 'client_days')}
        />
      ) : (
        <p className="text-xs text-muted">{t('reminderSettings.clientRemindersOff')}</p>
      )}
      <Input
        label={t('reminderSettings.sendTime')}
        type="time"
        value={sendTime}
        onChange={(e) => setSendTime(e.target.value)}
        hint={t('reminderSettings.timezone', { timezone: data.settings.timezone })}
        error={timeError ?? errors.send_time}
        className="sm:max-w-60"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" icon={Save} loading={save.isPending}>
          {t('account.save')}
        </Button>
        {data.settings.customized ? (
          <ConfirmAction
            label={t('reminderSettings.reset')}
            question={t('reminderSettings.resetConfirm')}
            confirmLabel={t('reminderSettings.reset')}
            icon={RotateCcw}
            variant="ghost"
            pending={reset.isPending}
            onConfirm={() => {
              save.reset()
              reset.mutate()
            }}
          />
        ) : null}
      </div>
      <p className="text-xs text-muted">{t('reminderSettings.replanNote')}</p>
    </form>
  )
}

/** Editable list of "days before" chips (1–max, distinct, at most max_offsets). */
function DaysEditor({
  id,
  label,
  hint,
  days,
  onChange,
  limits,
  error,
}: {
  id: string
  label: string
  hint: string
  days: number[]
  onChange: (days: number[]) => void
  limits: ReminderSettingsData['limits']
  error?: string
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const full = days.length >= limits.max_offsets

  const add = () => {
    const value = Number(draft)
    if (!Number.isInteger(value) || value < 1 || value > limits.max_days_before) {
      setProblem(t('reminderSettings.dayRange', { max: limits.max_days_before }))
      return
    }
    if (days.includes(value)) {
      setProblem(t('reminderSettings.dayDuplicate'))
      return
    }
    setProblem(null)
    setDraft('')
    onChange([...days, value].sort((a, b) => b - a))
  }

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={`${id}-hint`}>
      <legend className="text-sm font-medium text-foreground">{label}</legend>
      <p id={`${id}-hint`} className="text-xs text-muted">
        {hint}
      </p>
      {days.length === 0 ? (
        <p className="text-sm text-muted">{t('reminderSettings.none')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label={label}>
          {days.map((day) => (
            <li key={day}>
              <Badge tone="primary" className="gap-1.5 py-1 pr-1 text-sm">
                {t('reminderSettings.dayChip', { count: day })}
                <button
                  type="button"
                  aria-label={t('reminderSettings.removeDay', { count: day })}
                  className="inline-flex size-6 items-center justify-center rounded-sm hover:bg-primary/10"
                  onClick={() => onChange(days.filter((d) => d !== day))}
                >
                  <X size={14} aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="text-xs text-muted">{t('reminderSettings.maxReached', { count: limits.max_offsets })}</p>
      ) : (
        <div className="flex items-end gap-2">
          <Input
            label={t('reminderSettings.addDayLabel', { list: label })}
            type="number"
            inputMode="numeric"
            min={1}
            max={limits.max_days_before}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
            className="w-40"
          />
          <Button variant="secondary" icon={Plus} onClick={add}>
            {t('reminderSettings.addDay')}
          </Button>
        </div>
      )}
      {problem || error ? <p className="text-xs font-medium text-danger-strong">{problem ?? error}</p> : null}
    </fieldset>
  )
}
