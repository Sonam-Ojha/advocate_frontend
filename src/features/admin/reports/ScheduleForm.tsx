import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Checkbox, Dialog, Input, Select, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useAdminWrite } from '@/features/admin/queries'
import { useAuth } from '@/features/auth/context'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { useRecipientCandidates } from './queries'
import { MONTH_DAYS, PLAN_FILTER_TYPES, WEEKDAYS, type ReportFrequency, type ReportSchedule, type ReportScheduleInput, type ReportTypesPayload } from './types'

/** Time zones the browser knows, with the platform default first. */
function timezones(defaultZone: string, current?: string): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }
  let zones: string[]
  try {
    zones = intl.supportedValuesOf ? intl.supportedValuesOf('timeZone') : []
  } catch {
    zones = []
  }
  return Array.from(new Set([defaultZone, ...(current ? [current] : []), 'UTC', ...zones]))
}

interface Candidate {
  uuid: string
  name: string
  detail: string | null
  allowed?: boolean
}

/**
 * Creates (`POST /admin/reports/schedules`) or changes (`PATCH …/{uuid}`) a scheduled report. The type cannot change after
 * creation; unavailable types and types whose module permission the admin does not hold are shown disabled with the reason.
 * Recipients are admin user uuids; the server checks them now and again at delivery (anyone without access is skipped).
 */
export function ScheduleFormDialog({ meta, schedule, onClose }: { meta: ReportTypesPayload; schedule?: ReportSchedule; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { can } = useAdminAccess()
  const { user } = useAuth()
  const editing = Boolean(schedule)
  const typeAllowed = (type: { available: boolean; permission: string }) => type.available && can(type.permission)
  const firstType = meta.types.find(typeAllowed)?.type ?? ''
  const [type, setType] = useState(schedule?.type ?? firstType)
  const typeInfo = meta.types.find((entry) => entry.type === type)
  const [values, setValues] = useState({
    name: schedule?.name ?? '',
    frequency: (schedule?.frequency ?? 'weekly') as ReportFrequency,
    run_time: schedule?.run_time ?? '07:00',
    timezone: schedule?.timezone ?? meta.default_timezone,
    format: schedule?.format ?? meta.formats[0] ?? 'csv',
    channel: schedule?.channel ?? 'in_app',
    plan: schedule?.filters?.plan ?? '',
    days_ahead: schedule?.filters?.days_ahead ? String(schedule.filters.days_ahead) : '',
    active: schedule?.active ?? true,
  })
  const [weekdays, setWeekdays] = useState<number[]>(schedule?.days_of_week?.length ? schedule.days_of_week : [1])
  const [monthDays, setMonthDays] = useState<number[]>(schedule?.days_of_month?.length ? schedule.days_of_month : [1])
  const [metrics, setMetrics] = useState<string[]>(schedule?.metrics ?? typeInfo?.metrics ?? [])
  const [recipients, setRecipients] = useState<string[]>(schedule?.recipients?.map((r) => r.uuid) ?? (user ? [user.uuid] : []))
  const [checked, setChecked] = useState(false)
  const mayListAdmins = can('admins.view')
  const admins = useRecipientCandidates(mayListAdmins)
  const zones = useMemo(() => timezones(meta.default_timezone, schedule?.timezone), [meta.default_timezone, schedule?.timezone])

  const candidates = useMemo(() => {
    const list = new Map<string, Candidate>()
    if (user) list.set(user.uuid, { uuid: user.uuid, name: t('adminRevenue.reports.form.me', { name: user.name }), detail: user.email })
    for (const account of admins.data?.items ?? []) {
      if (account.user.uuid && account.status === 'active' && !list.has(account.user.uuid)) {
        list.set(account.user.uuid, { uuid: account.user.uuid, name: account.user.name ?? '—', detail: account.role?.name ?? null })
      }
    }
    for (const recipient of schedule?.recipients ?? []) {
      const known = list.get(recipient.uuid)
      list.set(recipient.uuid, { uuid: recipient.uuid, name: known?.name ?? recipient.name ?? '—', detail: known?.detail ?? null, allowed: recipient.allowed })
    }
    return Array.from(list.values())
  }, [admins.data, schedule?.recipients, user, t])

  const write = useAdminWrite((body: ReportScheduleInput) => ({
    path: schedule ? `/admin/reports/schedules/${schedule.uuid}` : '/admin/reports/schedules',
    method: schedule ? 'PATCH' : 'POST',
    body,
  }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))

  const allMetrics = typeInfo?.metrics ?? []
  const usesWeekdays = values.frequency === 'weekly' || values.frequency === 'custom'
  const usesMonthDays = values.frequency === 'monthly' || values.frequency === 'custom'
  const local = {
    type: !typeInfo || !typeAllowed(typeInfo) ? (editing ? undefined : t('adminRevenue.reports.form.typeRequired')) : undefined,
    name: values.name.trim().length < 2 ? t('adminRevenue.reports.form.nameRequired') : undefined,
    recipients: recipients.length === 0 ? t('adminRevenue.reports.form.recipientsRequired') : undefined,
    metrics: metrics.length === 0 ? t('adminRevenue.reports.form.metricsRequired') : undefined,
    days: values.frequency === 'custom' && weekdays.length === 0 && monthDays.length === 0 ? t('adminRevenue.reports.form.daysRequired') : undefined,
    weekdays: values.frequency === 'weekly' && weekdays.length === 0 ? t('adminRevenue.reports.form.weekdayRequired') : undefined,
    time: /^\d{2}:\d{2}$/.test(values.run_time) ? undefined : t('adminRevenue.reports.form.timeRequired'),
  }
  const shown = (key: keyof typeof local) => (checked ? local[key] : undefined)
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))
  const toggle = (list: number[], value: number) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value].sort((a, b) => a - b))
  const columnLabel = (key: string) => t(`adminRevenue.columns.${key}`, { defaultValue: key })
  const typeLabel = (key: string) => t(`adminRevenue.reportTypes.${key}`, { defaultValue: key })

  const changeType = (next: string) => {
    setType(next)
    setMetrics(meta.types.find((entry) => entry.type === next)?.metrics ?? [])
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (Object.values(local).some(Boolean)) return
    const daysAhead = Number.parseInt(values.days_ahead, 10)
    const filters: ReportScheduleInput['filters'] = {}
    if (PLAN_FILTER_TYPES.includes(type) && values.plan.trim()) filters.plan = values.plan.trim()
    if (type === 'upcoming_expiries' && Number.isFinite(daysAhead)) filters.days_ahead = daysAhead
    const body: ReportScheduleInput = {
      name: values.name.trim(),
      ...(editing ? { active: values.active } : { type }),
      frequency: values.frequency,
      days_of_week: usesWeekdays ? weekdays : [],
      days_of_month: values.frequency === 'monthly' ? monthDays.slice(0, 1) : values.frequency === 'custom' ? monthDays : [],
      run_time: values.run_time,
      timezone: values.timezone,
      recipients,
      format: values.format,
      metrics: metrics.length === allMetrics.length ? null : allMetrics.filter((key) => metrics.includes(key)),
      filters,
      channel: values.channel,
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
      title={editing ? t('adminRevenue.reports.form.editTitle') : t('adminRevenue.reports.form.createTitle')}
      description={t('adminRevenue.reports.form.description')}
      closeLabel={t('ui.close')}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-5" data-testid="schedule-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('adminRevenue.reports.form.name')} value={values.name} maxLength={120} onChange={set('name')} error={shown('name') ?? errors.name} required />
          <Select
            label={t('adminRevenue.reports.form.type')}
            value={type}
            onChange={(e) => changeType(e.target.value)}
            disabled={editing}
            hint={editing ? t('adminRevenue.reports.form.typeLocked') : undefined}
            error={shown('type') ?? errors.type}
            data-testid="schedule-type"
          >
            {!type ? <option value="">{t('adminRevenue.reports.form.chooseType')}</option> : null}
            {meta.types.map((entry) => {
              const reason = !entry.available
                ? t(`adminRevenue.reasons.${entry.reason ?? 'source_not_built'}`, { defaultValue: entry.reason ?? '' })
                : !can(entry.permission)
                  ? t('adminRevenue.reports.form.noPermission', { permission: entry.permission })
                  : null
              return (
                <option key={entry.type} value={entry.type} disabled={reason !== null && entry.type !== schedule?.type}>
                  {reason ? `${typeLabel(entry.type)} — ${reason}` : typeLabel(entry.type)}
                </option>
              )
            })}
          </Select>
        </div>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-sm font-semibold text-foreground">{t('adminRevenue.reports.form.when')}</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select label={t('adminRevenue.reports.form.frequency')} value={values.frequency} onChange={set('frequency')} error={errors.frequency}>
              {(meta.frequencies.length > 0 ? meta.frequencies : ['daily', 'weekly', 'monthly', 'custom']).map((value) => (
                <option key={value} value={value}>
                  {t(`adminRevenue.frequencies.${value}`, { defaultValue: value })}
                </option>
              ))}
            </Select>
            <Input label={t('adminRevenue.reports.form.time')} type="time" value={values.run_time} onChange={set('run_time')} error={shown('time') ?? errors.run_time} />
            <Select label={t('adminRevenue.reports.form.timezone')} value={values.timezone} onChange={set('timezone')} error={errors.timezone}>
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </Select>
          </div>
          {usesWeekdays ? (
            <div role="group" aria-label={t('adminRevenue.reports.form.weekdays')} className="flex flex-col gap-2" data-testid="schedule-weekdays">
              <span className="text-sm font-medium text-foreground">{t('adminRevenue.reports.form.weekdays')}</span>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {WEEKDAYS.map((day) => (
                  <Checkbox key={day} label={t(`adminRevenue.weekdays.${day}`)} checked={weekdays.includes(day)} onChange={() => setWeekdays((list) => toggle(list, day))} />
                ))}
              </div>
              {shown('weekdays') || errors.days_of_week ? <p className="text-xs font-medium text-danger-strong">{shown('weekdays') ?? errors.days_of_week}</p> : null}
            </div>
          ) : null}
          {values.frequency === 'monthly' ? (
            <Select
              label={t('adminRevenue.reports.form.monthDay')}
              hint={t('adminRevenue.reports.form.monthDayHint')}
              value={String(monthDays[0] ?? 1)}
              onChange={(e) => setMonthDays([Number(e.target.value)])}
              error={errors.days_of_month}
              className="sm:max-w-xs"
            >
              {MONTH_DAYS.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </Select>
          ) : null}
          {values.frequency === 'custom' ? (
            <div role="group" aria-label={t('adminRevenue.reports.form.monthDays')} className="flex flex-col gap-2" data-testid="schedule-month-days">
              <span className="text-sm font-medium text-foreground">{t('adminRevenue.reports.form.monthDays')}</span>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {MONTH_DAYS.map((day) => (
                  <Checkbox key={day} label={String(day)} checked={monthDays.includes(day)} onChange={() => setMonthDays((list) => toggle(list, day))} />
                ))}
              </div>
              <p className="text-xs text-muted">{t('adminRevenue.reports.form.customHint')}</p>
              {shown('days') || errors.days_of_month ? <p className="text-xs font-medium text-danger-strong">{shown('days') ?? errors.days_of_month}</p> : null}
            </div>
          ) : null}
          {!usesMonthDays && !usesWeekdays ? <p className="text-xs text-muted">{t('adminRevenue.reports.form.dailyHint')}</p> : null}
        </fieldset>

        <fieldset className="flex flex-col gap-2" data-testid="schedule-recipients">
          <legend className="mb-2 text-sm font-semibold text-foreground">{t('adminRevenue.reports.form.recipients')}</legend>
          <div className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-control border border-border bg-background p-3">
            {candidates.map((candidate) => (
              <div key={candidate.uuid} className="flex flex-wrap items-center gap-2">
                <Checkbox
                  label={
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span>{candidate.name}</span>
                      {candidate.detail ? <span className="text-xs text-muted">{candidate.detail}</span> : null}
                    </span>
                  }
                  checked={recipients.includes(candidate.uuid)}
                  onChange={() => setRecipients((list) => (list.includes(candidate.uuid) ? list.filter((v) => v !== candidate.uuid) : [...list, candidate.uuid]))}
                />
                {candidate.allowed === false ? <Badge tone="warning">{t('adminRevenue.reports.form.noAccessNow')}</Badge> : null}
              </div>
            ))}
          </div>
          {!mayListAdmins ? <p className="text-xs text-muted">{t('adminRevenue.reports.form.adminsHidden')}</p> : null}
          <p className="text-xs text-muted-strong">{t('adminRevenue.reports.form.recipientsNote')}</p>
          {shown('recipients') || errors.recipients ? <p className="text-xs font-medium text-danger-strong">{shown('recipients') ?? errors.recipients}</p> : null}
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label={t('adminRevenue.reports.form.format')} value={values.format} onChange={set('format')} error={errors.format}>
            {meta.formats.map((value) => (
              <option key={value} value={value}>
                {t(`adminRevenue.formats.${value}`, { defaultValue: value.toUpperCase() })}
              </option>
            ))}
          </Select>
          <Select
            label={t('adminRevenue.reports.form.channel')}
            value={values.channel}
            onChange={set('channel')}
            hint={values.channel === 'email' ? t('adminRevenue.reports.form.emailNote') : t('adminRevenue.reports.form.inAppNote')}
            error={errors.channel}
          >
            {meta.channels.map((value) => (
              <option key={value} value={value}>
                {t(`adminRevenue.channels.${value}`, { defaultValue: value })}
              </option>
            ))}
          </Select>
          {PLAN_FILTER_TYPES.includes(type) ? (
            <Input
              label={t('adminRevenue.reports.form.plan')}
              value={values.plan}
              maxLength={60}
              placeholder={t('adminBusiness.filters.planPlaceholder')}
              onChange={set('plan')}
              error={errors['filters.plan']}
            />
          ) : null}
          {type === 'upcoming_expiries' ? (
            <Input
              label={t('adminRevenue.reports.form.daysAhead')}
              type="number"
              min={1}
              max={366}
              value={values.days_ahead}
              placeholder="30"
              onChange={set('days_ahead')}
              error={errors['filters.days_ahead']}
            />
          ) : null}
        </div>

        {allMetrics.length > 0 ? (
          <fieldset className="flex flex-col gap-2" data-testid="schedule-metrics">
            <legend className="mb-2 text-sm font-semibold text-foreground">{t('adminRevenue.reports.form.metrics')}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {allMetrics.map((key) => (
                <Checkbox
                  key={key}
                  label={columnLabel(key)}
                  checked={metrics.includes(key)}
                  onChange={() => setMetrics((list) => (list.includes(key) ? list.filter((v) => v !== key) : [...list, key]))}
                />
              ))}
            </div>
            {shown('metrics') || errors.metrics ? <p className="text-xs font-medium text-danger-strong">{shown('metrics') ?? errors.metrics}</p> : null}
          </fieldset>
        ) : null}

        {editing ? <Checkbox label={t('adminRevenue.reports.form.active')} checked={values.active} onChange={(e) => setValues((v) => ({ ...v, active: e.target.checked }))} /> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={write.isPending} data-testid="schedule-save">
            {editing ? t('adminRevenue.reports.form.save') : t('adminRevenue.reports.form.create')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
