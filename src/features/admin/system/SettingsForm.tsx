import { RotateCcw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, FormActions, Input, QueryStates, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { settingProblem } from './format'
import { useSystemSettings } from './queries'
import type { SystemSettingField, SystemSettingsGroup, SystemSettingsPayload } from './types'

type Values = Record<string, string | boolean>

const toValue = (field: SystemSettingField | undefined): string | boolean =>
  field?.type === 'bool' ? Boolean(field.value) : field?.value === null || field?.value === undefined ? '' : String(field.value)

const defaultValue = (field: SystemSettingField): string | boolean => (field.type === 'bool' ? Boolean(field.default) : String(field.default ?? ''))

interface SettingsFormProps {
  group: Exclude<SystemSettingsGroup, 'rate_limits'>
  title: string
  help: string
  /** Fields in display order (the server's keys of the group). */
  fields: string[]
  /** Shown after the value of int fields (e.g. "MB"). */
  unit?: string
  testId?: string
}

/**
 * Phase 19 (D5, D6, D8): one group of system settings (uploads, security thresholds, backup schedule). Each field shows its bounds and
 * default, can be reset to the default, and is checked against the bounds before saving; changes are saved with a reason. A critical
 * change makes the server ask for the password again (the API client repeats the request after it).
 */
export function SystemSettingsForm(props: SettingsFormProps) {
  const query = useSystemSettings(props.group)
  if (!query.data) {
    return (
      <Card>
        <CardHeader title={props.title} description={props.help} />
        <CardBody>
          <QueryStates inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        </CardBody>
      </Card>
    )
  }
  // Remount after a save so the form starts from the stored values.
  return <SettingsCard key={JSON.stringify(query.data.fields)} {...props} data={query.data} />
}

function SettingsCard({ group, title, help, fields: keys, unit, testId, data }: SettingsFormProps & { data: SystemSettingsPayload }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const editable = can('system.edit')
  const s = 'adminSystem.settings'
  const fields = data.fields
  const shown = keys.filter((key) => fields[key])
  const initial: Values = Object.fromEntries(shown.map((key) => [key, toValue(fields[key])]))
  const [values, setValues] = useState<Values>(initial)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState(false)
  const save = useControlWrite((vars: { values: Record<string, unknown>; reason: string }) => ({ path: `/admin/system/settings/${group}`, method: 'PUT', body: vars }))
  const serverErrors = fieldErrors(save.error)

  const changed = shown.filter((key) => values[key] !== initial[key])
  const critical = changed.some((key) => fields[key].critical)
  const latest = shown
    .map((key) => fields[key])
    .filter((field) => field.updated_at)
    .sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at)))[0]
  const headingId = `system-${group}-heading`

  const set = (key: string, value: string | boolean) => {
    setValues((current) => ({ ...current, [key]: value }))
    setProblems((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const found: Record<string, string> = {}
    for (const key of changed) {
      const problem = typeof values[key] === 'string' ? settingProblem(t, fields[key], values[key]) : null
      if (problem) found[key] = problem
    }
    setProblems(found)
    if (changed.length > 0 && Object.keys(found).length === 0) setConfirming(true)
  }

  const confirm = (reason: string) => {
    const payload: Record<string, unknown> = {}
    for (const key of changed) payload[key] = fields[key].type === 'bool' ? values[key] : Number(String(values[key]).trim())
    save.mutate(
      { values: payload, reason },
      {
        onSuccess: ({ message }) => {
          setConfirming(false)
          toast.show({ title: message ?? t('adminSystem.common.saved'), tone: 'success' })
        },
      },
    )
  }

  return (
    <Card role="region" aria-labelledby={headingId} data-testid={testId ?? `system-settings-${group}`}>
      <CardHeader id={headingId} title={title} description={help} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {!editable ? <Alert tone="info">{t('adminSystem.common.readOnly')}</Alert> : null}
          <fieldset disabled={!editable} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {shown.map((key) => {
              const field = fields[key]
              const label = t(`${s}.fields.${group}.${key}`, { defaultValue: key })
              const hint = t(`${s}.hints.${group}.${key}`, { defaultValue: '' })
              const atDefault = values[key] === defaultValue(field)
              const badges = (
                <div className="flex flex-wrap items-center gap-2">
                  {field.customized ? <Badge tone="neutral">{t(`${s}.customized`)}</Badge> : null}
                  {field.critical ? <Badge tone="warning">{t(`${s}.critical`)}</Badge> : null}
                  {editable && !atDefault ? (
                    <Button type="button" variant="ghost" size="sm" icon={RotateCcw} onClick={() => set(key, defaultValue(field))} aria-label={`${t(`${s}.reset`)}: ${label}`}>
                      {t(`${s}.reset`)}
                    </Button>
                  ) : null}
                </div>
              )
              if (field.type === 'bool') {
                return (
                  <div key={key} className="flex flex-col gap-1.5" data-testid={`setting-${key}`}>
                    <Checkbox label={label} checked={values[key] === true} onChange={(event) => set(key, event.target.checked)} />
                    {hint ? <p className="text-xs text-muted">{hint}</p> : null}
                    <p className="text-xs text-muted">{t(`${s}.defaultIs`, { value: t(field.default ? `${s}.on` : `${s}.off`) })}</p>
                    {badges}
                    {serverErrors[key] ? <p className="text-xs font-medium text-danger-strong">{serverErrors[key]}</p> : null}
                  </div>
                )
              }
              const bounds = t(`${s}.bounds`, { min: field.min, max: field.max, default: field.default })
              return (
                <div key={key} className="flex flex-col gap-1.5" data-testid={`setting-${key}`}>
                  <Input
                    label={unit ? `${label} (${unit})` : label}
                    hint={hint ? `${hint} ${bounds}` : bounds}
                    type="number"
                    inputMode="numeric"
                    min={field.min}
                    max={field.max}
                    step={1}
                    value={String(values[key])}
                    onChange={(event) => set(key, event.target.value)}
                    error={problems[key] ?? serverErrors[key]}
                  />
                  {badges}
                </div>
              )
            })}
          </fieldset>
          {latest?.updated_at ? (
            <p className="text-xs text-muted">
              {latest.updated_by
                ? t(`${s}.lastChange`, { date: formatDateTime(latest.updated_at, i18n.resolvedLanguage), name: latest.updated_by.name })
                : t(`${s}.lastChangeNoName`, { date: formatDateTime(latest.updated_at, i18n.resolvedLanguage) })}
            </p>
          ) : null}
          {editable ? (
            <FormActions>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={changed.length === 0}
                onClick={() => {
                  setValues(initial)
                  setProblems({})
                }}
              >
                {t(`${s}.cancel`)}
              </Button>
              <Button type="submit" size="sm" disabled={changed.length === 0}>
                {t(`${s}.save`)}
              </Button>
            </FormActions>
          ) : null}
        </form>
      </CardBody>
      <ReasonDialog
        open={confirming}
        title={title}
        description={critical ? t(`${s}.criticalHelp`) : undefined}
        confirmLabel={t(`${s}.save`)}
        loading={save.isPending}
        error={save.error}
        onConfirm={confirm}
        onCancel={() => {
          setConfirming(false)
          save.reset()
        }}
      />
    </Card>
  )
}
