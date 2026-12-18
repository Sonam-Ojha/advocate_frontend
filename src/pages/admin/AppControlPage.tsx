import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, FormActions, Input, PageHeader, QueryStates, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useAppSettings, useControlWrite } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import type { AppSettingField, AppSettingGroup, AppSettingsPayload } from '@/features/admin/control/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'

type Kind = 'bool' | 'text' | 'textarea' | 'datetime' | 'version' | 'url' | 'email' | 'phone'

interface FieldSpec {
  key: string
  label: string
  kind: Kind
  hint?: string
  maxLength?: number
  /** Fields shown side by side share a row on wider screens. */
  half?: boolean
}

type Values = Record<string, string | boolean>

/** ISO time → the value of a `datetime-local` input, in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function initialValues(fields: Record<string, AppSettingField>, specs: FieldSpec[]): Values {
  const out: Values = {}
  for (const spec of specs) {
    const value = fields[spec.key]?.value
    out[spec.key] = spec.kind === 'bool' ? Boolean(value) : spec.kind === 'datetime' ? toLocalInput(typeof value === 'string' ? value : null) : typeof value === 'string' ? value : ''
  }
  return out
}

function wireValue(kind: Kind, value: string | boolean): unknown {
  if (kind === 'bool') return value
  const text = String(value).trim()
  if (text === '') return null
  return kind === 'datetime' ? new Date(text).toISOString() : text
}

/**
 * Super Admin: app control (Phase 18, D3–D6, docs/REMOTE_CONFIGURATION.md). Maintenance mode, registration switches and support
 * contacts; app versions live in Settings (`AppVersionsPage`). Each group saves on its own with a reason; turning maintenance on, raising
 * a minimum version and closing registration ask for the password again (handled by the API client). `app_control.view` / `.edit`.
 */
export function AppControlPage() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6" data-testid="app-control">
      <PageHeader title={t('adminControl.app.title')} description={t('adminControl.app.description')} />
      <AppSettingsGroups only={['maintenance', 'registration', 'support']} />
    </div>
  )
}

/** Settings → App versions: minimum and latest app version per platform. */
export function AppVersionsPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-6" data-testid="app-versions">
      <AppSettingsGroups only={['versions']} />
    </div>
  )
}

function AppSettingsGroups({ only }: { only: AppSettingGroup[] }) {
  const { t } = useTranslation()
  const query = useAppSettings()
  return (
    <>
      <Alert tone="info">{t('adminControl.app.notice')}</Alert>
      {query.data ? (
        <AppControlForms data={query.data} only={only} />
      ) : (
        <QueryStates skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </>
  )
}

function AppControlForms({ data, only }: { data: AppSettingsPayload; only: AppSettingGroup[] }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const editable = can('app_control.edit')
  const a = 'adminControl.app'
  const maintenanceOn = data.public.maintenance.enabled

  const groups: { group: AppSettingGroup; title: string; help: string; specs: FieldSpec[]; badge?: { tone: 'warning' | 'success'; label: string } }[] = [
    {
      group: 'maintenance',
      title: t(`${a}.maintenance.title`),
      help: t(`${a}.maintenance.help`),
      badge: maintenanceOn ? { tone: 'warning', label: t(`${a}.maintenance.statusOn`) } : { tone: 'success', label: t(`${a}.maintenance.statusOff`) },
      specs: [
        { key: 'enabled', label: t(`${a}.maintenance.enabled`), kind: 'bool' },
        { key: 'message_en', label: t(`${a}.maintenance.messageEn`), kind: 'textarea', hint: t(`${a}.maintenance.messageHint`), maxLength: 500 },
        { key: 'message_hi', label: t(`${a}.maintenance.messageHi`), kind: 'textarea', hint: t(`${a}.maintenance.messageHint`), maxLength: 500 },
        { key: 'ends_at', label: t(`${a}.maintenance.endsAt`), kind: 'datetime', hint: t(`${a}.maintenance.endsAtHint`) },
      ],
    },
    {
      group: 'versions',
      title: t(`${a}.versions.title`),
      help: t(`${a}.versions.help`),
      specs: [
        ...(['android', 'ios'] as const).flatMap<FieldSpec>((platform) => [
          { key: `${platform}_minimum`, label: `${t(`${a}.versions.${platform}`)}: ${t(`${a}.versions.minimum`)}`, kind: 'version', hint: t(`${a}.versions.versionHint`), half: true },
          { key: `${platform}_latest`, label: `${t(`${a}.versions.${platform}`)}: ${t(`${a}.versions.latest`)}`, kind: 'version', hint: t(`${a}.versions.versionHint`), half: true },
          { key: `${platform}_store_url`, label: `${t(`${a}.versions.${platform}`)}: ${t(`${a}.versions.storeUrl`)}`, kind: 'url', hint: t(`${a}.versions.storeUrlHint`), maxLength: 500 },
        ]),
        { key: 'message_en', label: t(`${a}.versions.messageEn`), kind: 'textarea', hint: t(`${a}.versions.messageHint`), maxLength: 300 },
        { key: 'message_hi', label: t(`${a}.versions.messageHi`), kind: 'textarea', hint: t(`${a}.versions.messageHint`), maxLength: 300 },
      ],
    },
    {
      group: 'registration',
      title: t(`${a}.registration.title`),
      help: t(`${a}.registration.help`),
      specs: [
        { key: 'advocates', label: t(`${a}.registration.advocates`), kind: 'bool' },
        { key: 'clients', label: t(`${a}.registration.clients`), kind: 'bool', hint: t(`${a}.registration.clientsHint`) },
      ],
    },
    {
      group: 'support',
      title: t(`${a}.support.title`),
      help: t(`${a}.support.help`),
      specs: [
        { key: 'email', label: t(`${a}.support.email`), kind: 'email', maxLength: 190 },
        { key: 'phone', label: t(`${a}.support.phone`), kind: 'phone', hint: t(`${a}.support.phoneHint`), half: true },
        { key: 'whatsapp', label: t(`${a}.support.whatsapp`), kind: 'phone', hint: t(`${a}.support.phoneHint`), half: true },
        { key: 'hours_en', label: t(`${a}.support.hoursEn`), kind: 'text', maxLength: 200, half: true },
        { key: 'hours_hi', label: t(`${a}.support.hoursHi`), kind: 'text', maxLength: 200, half: true },
      ],
    },
  ]

  return (
    <>
      {!editable ? <Alert tone="info">{t('adminControl.common.readOnly')}</Alert> : null}
      <div className={only.length > 1 ? 'grid grid-cols-1 gap-6 xl:grid-cols-2' : 'flex flex-col gap-6'}>
        {groups.filter((entry) => only.includes(entry.group)).map((entry) => (
          <GroupCard key={entry.group} {...entry} fields={data.groups[entry.group]} editable={editable} />
        ))}
      </div>
    </>
  )
}

interface GroupCardProps {
  group: AppSettingGroup
  title: string
  help: string
  specs: FieldSpec[]
  fields: Record<string, AppSettingField>
  editable: boolean
  badge?: { tone: 'warning' | 'success'; label: string }
}

function GroupCard({ group, title, help, specs, fields, editable, badge }: GroupCardProps) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const initial = initialValues(fields, specs)
  const [values, setValues] = useState<Values>(initial)
  const [confirming, setConfirming] = useState(false)
  const save = useControlWrite((vars: { values: Record<string, unknown>; reason: string }) => ({ path: `/admin/app-settings/${group}`, method: 'PUT', body: vars }))
  const errors = fieldErrors(save.error)

  const changed = specs.filter((spec) => values[spec.key] !== initial[spec.key])
  const latest = Object.values(fields)
    .filter((field) => field.updated_at)
    .sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at)))[0]
  const headingId = `app-${group}-heading`
  const turningMaintenanceOn = group === 'maintenance' && values.enabled === true && initial.enabled === false

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (changed.length > 0) setConfirming(true)
  }
  const confirm = (reason: string) => {
    const payload: Record<string, unknown> = {}
    for (const spec of changed) payload[spec.key] = wireValue(spec.kind, values[spec.key])
    save.mutate(
      { values: payload, reason },
      {
        onSuccess: ({ message }) => {
          setConfirming(false)
          toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
        },
      },
    )
  }

  return (
    <Card role="region" aria-labelledby={headingId} data-testid={`app-${group}`}>
      <CardHeader id={headingId} title={title} description={help} action={badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : undefined} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset disabled={!editable} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {specs.map((spec) => {
              const set = (value: string | boolean) => setValues((current) => ({ ...current, [spec.key]: value }))
              const span = spec.half ? '' : 'sm:col-span-2'
              const field = fields[spec.key]
              const customized = field?.customized ? <Badge tone="neutral">{t('adminControl.common.customized')}</Badge> : null
              if (spec.kind === 'bool') {
                return (
                  <div key={spec.key} className={`flex flex-col gap-1 ${span}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Checkbox label={spec.label} checked={values[spec.key] === true} onChange={(event) => set(event.target.checked)} />
                      {customized}
                    </div>
                    {spec.hint ? <p className="text-xs text-muted">{spec.hint}</p> : null}
                    {errors[spec.key] ? <p className="text-xs font-medium text-danger-strong">{errors[spec.key]}</p> : null}
                  </div>
                )
              }
              if (spec.kind === 'textarea') {
                return (
                  <div key={spec.key} className={span}>
                    <Textarea label={spec.label} hint={spec.hint} value={String(values[spec.key])} rows={2} maxLength={spec.maxLength} onChange={(event) => set(event.target.value)} error={errors[spec.key]} />
                  </div>
                )
              }
              const type = spec.kind === 'datetime' ? 'datetime-local' : spec.kind === 'url' ? 'url' : spec.kind === 'email' ? 'email' : spec.kind === 'phone' ? 'tel' : 'text'
              return (
                <div key={spec.key} className={span}>
                  <Input
                    label={spec.label}
                    hint={spec.hint}
                    type={type}
                    inputMode={spec.kind === 'version' ? 'decimal' : undefined}
                    value={String(values[spec.key])}
                    maxLength={spec.maxLength}
                    onChange={(event) => set(event.target.value)}
                    error={errors[spec.key]}
                  />
                </div>
              )
            })}
          </fieldset>
          {latest?.updated_at ? (
            <p className="text-xs text-muted" data-testid="last-change">
              {latest.updated_by
                ? t('adminControl.common.lastChange', { date: formatDateTime(latest.updated_at, i18n.resolvedLanguage), name: latest.updated_by.name })
                : t('adminControl.common.lastChangeNoName', { date: formatDateTime(latest.updated_at, i18n.resolvedLanguage) })}
            </p>
          ) : null}
          {editable ? (
            <FormActions>
              <Button type="button" variant="ghost" size="sm" disabled={changed.length === 0} onClick={() => setValues(initial)}>
                {t('adminControl.common.cancel')}
              </Button>
              <Button type="submit" size="sm" disabled={changed.length === 0}>
                {t('adminControl.common.save')}
              </Button>
            </FormActions>
          ) : null}
        </form>
      </CardBody>
      <ReasonDialog
        open={confirming}
        title={turningMaintenanceOn ? t('adminControl.app.maintenance.confirmOn') : title}
        description={turningMaintenanceOn ? t('adminControl.app.maintenance.confirmOnHelp') : undefined}
        tone={turningMaintenanceOn ? 'danger' : 'primary'}
        confirmLabel={t('adminControl.common.save')}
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
