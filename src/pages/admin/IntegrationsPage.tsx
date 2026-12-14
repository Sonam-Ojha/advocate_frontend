import { ChevronDown, ChevronUp, KeyRound, ShieldCheck, Stethoscope } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, FormActions, Input, PageHeader, QueryStates, Select, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite, useIntegrations } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import type { Integration, IntegrationProvider } from '@/features/admin/control/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'

/**
 * Super Admin: integrations (Phase 18, D12–D13, docs/INTEGRATIONS.md). Per category (payments, push, email, SMS, WhatsApp): the channel
 * switch, the provider (only providers with a driver can be selected), the provider's credentials (write-only: the console sees only
 * whether a value is set and its last four characters) and settings, and a configuration check that never calls the provider.
 * `integrations.view`; changes need `integrations.edit` and the password again.
 */
export function IntegrationsPage() {
  const { t } = useTranslation()
  const query = useIntegrations()
  return (
    <div className="flex flex-col gap-6" data-testid="integrations">
      <PageHeader title={t('adminControl.integrations.title')} description={t('adminControl.integrations.description')} />
      <Alert tone="info">
        <span className="flex items-start gap-2">
          <KeyRound size={16} aria-hidden className="mt-0.5 shrink-0" />
          {t('adminControl.integrations.notice')}
        </span>
      </Alert>
      {query.data ? (
        <div className="flex flex-col gap-6">
          {query.data.items.map((item) => (
            <IntegrationCard key={`${item.category}-${item.updated_at ?? ''}-${item.provider}`} item={item} />
          ))}
        </div>
      ) : (
        <QueryStates skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}

function useProviderName() {
  const { t } = useTranslation()
  return (key: string) => t(`adminControl.integrations.providers.${key}`, { defaultValue: key })
}

function IntegrationCard({ item }: { item: Integration }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const providerName = useProviderName()
  const i = 'adminControl.integrations'
  const editable = can('integrations.edit')
  const categoryName = t(`${i}.categories.${item.category}`)
  const [enabled, setEnabled] = useState<'env' | 'on' | 'off'>(item.enabled_source === 'console' ? (item.enabled ? 'on' : 'off') : 'env')
  const [provider, setProvider] = useState(item.provider)
  const [confirming, setConfirming] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [check, setCheck] = useState<{ result: string; message: string; missing: string[] } | null>(null)
  const save = useControlWrite((vars: { enabled?: boolean | null; provider?: string; reason: string }) => ({ path: `/admin/integrations/${item.category}`, method: 'PUT', body: vars }))
  const runCheck = useControlWrite<void, { result: string; message: string; missing: string[] }>(() => ({ path: `/admin/integrations/${item.category}/check`, method: 'POST' }))

  const initialEnabled = item.enabled_source === 'console' ? (item.enabled ? 'on' : 'off') : 'env'
  const changes: { enabled?: boolean | null; provider?: string } = {}
  if (item.has_switch && enabled !== initialEnabled) changes.enabled = enabled === 'env' ? null : enabled === 'on'
  if (provider !== item.provider) changes.provider = provider
  const changed = Object.keys(changes).length > 0
  const headingId = `integration-${item.category}`
  const checkTone = (result: string | null) => (result === 'ok' ? 'success' : result === 'disabled' || result === 'development_only' ? 'neutral' : 'warning')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (changed) setConfirming(true)
  }

  return (
    <Card role="region" aria-labelledby={headingId} data-testid={`integration-${item.category}`}>
      <CardHeader
        id={headingId}
        title={categoryName}
        description={t(`${i}.about.${item.category}`)}
        action={
          item.channel_active === null ? undefined : (
            <Badge tone={!item.channel_active ? 'neutral' : item.development_only ? 'warning' : 'success'} data-testid="channel-state">
              {!item.channel_active ? t(`${i}.state.inactive`) : item.development_only ? t(`${i}.state.development`) : t(`${i}.state.active`)}
            </Badge>
          )
        }
      />
      <CardBody className="flex flex-col gap-5">
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset disabled={!editable} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {item.has_switch ? (
              <Select label={t(`${i}.switch.enabled`)} value={enabled} onChange={(event) => setEnabled(event.target.value as 'env' | 'on' | 'off')}>
                <option value="env">{t(`${i}.switch.followEnv`)}</option>
                <option value="on">{t(`${i}.switch.on`)}</option>
                <option value="off">{t(`${i}.switch.off`)}</option>
              </Select>
            ) : null}
            <Select label={t(`${i}.switch.provider`)} value={provider} onChange={(event) => setProvider(event.target.value)}>
              {item.providers.map((option) => (
                <option key={option.key} value={option.key} disabled={!option.implemented}>
                  {option.implemented ? providerName(option.key) : t(`${i}.switch.providerNoDriver`, { name: providerName(option.key) })}
                </option>
              ))}
            </Select>
          </fieldset>
          <p className="text-xs text-muted">
            {[
              item.has_switch ? `${t(`${i}.state.enabled`)}: ${item.enabled ? t('adminControl.common.on') : t('adminControl.common.off')} (${t(`adminControl.common.sources.${item.enabled_source}`)})` : null,
              `${t(`${i}.state.provider`)}: ${providerName(item.provider)} (${t(`adminControl.common.sources.${item.provider_source}`)})`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {editable ? (
            <FormActions>
              <Button type="submit" size="sm" disabled={!changed}>
                {t(`${i}.switch.save`)}
              </Button>
            </FormActions>
          ) : null}
        </form>

        <div className="flex flex-col gap-3">
          {item.providers
            .filter((option) => option.credentials.length > 0 || option.settings.length > 0 || (option.selected && item.common.length > 0))
            .map((option) => (
              <div key={option.key} className="rounded-control border border-border">
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left text-sm font-medium text-foreground"
                  aria-expanded={open === option.key}
                  onClick={() => setOpen(open === option.key ? null : option.key)}
                >
                  <span className="min-w-0 basis-full sm:flex-1">{providerName(option.key)}</span>
                  {option.selected ? <Badge tone="primary">{t(`${i}.state.selected`)}</Badge> : null}
                  {!option.implemented ? <Badge tone="warning">{t(`${i}.state.noDriver`)}</Badge> : null}
                  {open === option.key ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
                  <span className="sr-only">{open === option.key ? t(`${i}.hideConfigure`, { name: providerName(option.key) }) : t(`${i}.configure`, { name: providerName(option.key) })}</span>
                </button>
                {open === option.key ? (
                  <div className="border-t border-border p-4">
                    <ProviderForm category={item.category} provider={option} common={option.selected ? item.common : []} editable={editable} />
                  </div>
                ) : null}
              </div>
            ))}
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-3">
            {editable ? (
              <Button
                size="sm"
                variant="secondary"
                icon={Stethoscope}
                loading={runCheck.isPending}
                onClick={() => runCheck.mutate(undefined, { onSuccess: ({ data }) => setCheck(data) })}
              >
                {t(`${i}.check`)}
              </Button>
            ) : null}
            <p className="text-xs text-muted">{t(`${i}.checkHelp`)}</p>
          </div>
          {check ? (
            <Alert tone={check.result === 'ok' ? 'success' : 'warning'} role="status">
              <span data-testid="check-result">
                {check.message}
                {check.missing.length > 0 ? ` ${t(`${i}.missing`, { fields: check.missing.map((field) => t(`${i}.fields.${field}`, { defaultValue: field })).join(', ') })}` : ''}
              </span>
            </Alert>
          ) : item.last_checked_at && item.last_check_result ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <ShieldCheck size={14} aria-hidden />
              {t(`${i}.state.lastCheck`, { date: formatDateTime(item.last_checked_at, i18n.resolvedLanguage), result: '' })}
              <Badge tone={checkTone(item.last_check_result)}>{t(`${i}.checks.${item.last_check_result}`, { defaultValue: item.last_check_result })}</Badge>
            </p>
          ) : null}
        </div>
      </CardBody>
      <ReasonDialog
        open={confirming}
        title={t(`${i}.switch.confirmTitle`, { name: categoryName })}
        description={t(`${i}.switch.confirmHelp`)}
        confirmLabel={t(`${i}.switch.save`)}
        loading={save.isPending}
        error={save.error}
        onCancel={() => {
          setConfirming(false)
          save.reset()
        }}
        onConfirm={(reason) =>
          save.mutate(
            { ...changes, reason },
            {
              onSuccess: ({ message }) => {
                setConfirming(false)
                toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
              },
            },
          )
        }
      />
    </Card>
  )
}

interface ProviderFormProps {
  category: string
  provider: IntegrationProvider
  common: Integration['common']
  editable: boolean
}

/** Credentials are write-only: an empty field keeps the current value; "remove" clears the value set in the console. */
function ProviderForm({ category, provider, common, editable }: ProviderFormProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const providerName = useProviderName()(provider.key)
  const i = 'adminControl.integrations'
  const [secrets, setSecrets] = useState<Record<string, string>>({})
  const [removals, setRemovals] = useState<Record<string, boolean>>({})
  const initialSettings = Object.fromEntries([...provider.settings, ...common].map((field) => [field.key, field.value === null ? '' : String(field.value)]))
  const [settings, setSettings] = useState<Record<string, string>>(initialSettings)
  const [confirming, setConfirming] = useState(false)
  const save = useControlWrite((vars: { credentials: Record<string, string | null>; settings: Record<string, string | number | null>; reason: string }) => ({
    path: `/admin/integrations/${category}/${provider.key}`,
    method: 'PUT',
    body: vars,
  }))
  const errors = fieldErrors(save.error)

  const credentials: Record<string, string | null> = {}
  for (const field of provider.credentials) {
    if (removals[field.key]) credentials[field.key] = null
    else if ((secrets[field.key] ?? '').trim() !== '') credentials[field.key] = secrets[field.key].trim()
  }
  const changedSettings: Record<string, string | number | null> = {}
  for (const [key, value] of Object.entries(settings)) {
    if (value === initialSettings[key]) continue
    changedSettings[key] = value.trim() === '' ? null : key === 'port' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value.trim()
  }
  const changed = Object.keys(credentials).length > 0 || Object.keys(changedSettings).length > 0
  const label = (key: string) => t(`${i}.fields.${key}`, { defaultValue: key }) + (provider.required.includes(key) ? ` (${t(`${i}.required`)})` : '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (changed) setConfirming(true)
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid={`provider-form-${provider.key}`} autoComplete="off">
      <fieldset disabled={!editable} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {provider.credentials.map((field) => {
          const state = field.set
            ? field.hint
              ? t(`${i}.credentialSet`, { hint: field.hint, source: t(`adminControl.common.sources.${field.source}`) })
              : t(`${i}.credentialSetNoHint`, { source: t(`adminControl.common.sources.${field.source}`) })
            : t('adminControl.common.notSet')
          const control =
            field.key === 'service_account_json' ? (
              <Textarea
                label={label(field.key)}
                hint={state}
                rows={3}
                value={secrets[field.key] ?? ''}
                placeholder={t(`${i}.credentialPlaceholder`)}
                disabled={removals[field.key]}
                onChange={(event) => setSecrets((current) => ({ ...current, [field.key]: event.target.value }))}
                error={errors[`credentials.${field.key}`]}
                spellCheck={false}
              />
            ) : (
              <Input
                label={label(field.key)}
                hint={state}
                type="password"
                autoComplete="new-password"
                value={secrets[field.key] ?? ''}
                placeholder={t(`${i}.credentialPlaceholder`)}
                disabled={removals[field.key]}
                onChange={(event) => setSecrets((current) => ({ ...current, [field.key]: event.target.value }))}
                error={errors[`credentials.${field.key}`]}
              />
            )
          return (
            <div key={field.key} className="flex flex-col gap-2" data-testid={`credential-${field.key}`}>
              {control}
              {field.set && field.source === 'console' ? (
                <Checkbox label={t(`${i}.credentialRemove`)} checked={removals[field.key] === true} onChange={(event) => setRemovals((current) => ({ ...current, [field.key]: event.target.checked }))} />
              ) : null}
            </div>
          )
        })}
        {provider.settings.map((field) => (
          <Input
            key={field.key}
            label={label(field.key)}
            hint={t(`adminControl.common.sources.${field.source}`)}
            inputMode={field.key === 'port' ? 'numeric' : undefined}
            value={settings[field.key] ?? ''}
            onChange={(event) => setSettings((current) => ({ ...current, [field.key]: event.target.value }))}
            error={errors[`settings.${field.key}`]}
          />
        ))}
      </fieldset>
      {common.length > 0 ? (
        <fieldset disabled={!editable} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-foreground">{t(`${i}.commonTitle`)}</legend>
          {common.map((field) => (
            <Input
              key={field.key}
              label={label(field.key)}
              hint={t(`adminControl.common.sources.${field.source}`)}
              type={field.key === 'from_address' ? 'email' : 'text'}
              value={settings[field.key] ?? ''}
              onChange={(event) => setSettings((current) => ({ ...current, [field.key]: event.target.value }))}
              error={errors[`settings.${field.key}`]}
            />
          ))}
        </fieldset>
      ) : null}
      {editable ? (
        <FormActions>
          <Button type="submit" size="sm" disabled={!changed}>
            {t(`${i}.saveProvider`, { name: providerName })}
          </Button>
        </FormActions>
      ) : null}
      <ReasonDialog
        open={confirming}
        title={t(`${i}.confirmProviderTitle`, { name: providerName })}
        description={t(`${i}.confirmProviderHelp`)}
        confirmLabel={t('adminControl.common.save')}
        loading={save.isPending}
        error={save.error}
        onCancel={() => {
          setConfirming(false)
          save.reset()
        }}
        onConfirm={(reason) =>
          save.mutate(
            { credentials, settings: changedSettings, reason },
            {
              onSuccess: ({ message }) => {
                setConfirming(false)
                setSecrets({})
                setRemovals({})
                toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
              },
            },
          )
        }
      />
    </form>
  )
}
