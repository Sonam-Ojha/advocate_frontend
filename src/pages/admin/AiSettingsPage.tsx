import { ArrowDown, ArrowUp, ChevronRight, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, FormActions, IconButton, Input, PageHeader, Select, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { ComplimentaryLimitsCard } from '@/features/admin/platform/AiExtra'
import { fieldErrors } from '@/features/auth/formErrors'
import { inputNumber, numberInput } from '@/features/ai/adminForm'
import { useAdminAiProviders, useAdminAiSettings, useSaveAdminAiSettings } from '@/features/ai/adminQueries'
import { AI_LIMIT_FIELDS, type AdminAiProvider, type AdminAiSettings, type AiLimitField } from '@/features/ai/adminTypes'
import { formatDateTime } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'

/**
 * Super Admin: platform AI settings (Phase 09) — default provider (provider
 * switching), ordered fallback providers, fallback on / off, default per-user
 * limits (empty = no limit, 0 = blocked) and the answer length.
 * Phase 16: AI limits for complimentary access; changes need `ai.edit` (read-only with `ai.view`).
 */
export function AiSettingsPage() {
  const { t } = useTranslation()
  const settings = useAdminAiSettings()
  const providers = useAdminAiProviders()
  const ready = settings.data && providers.data

  return (
    <div className="flex flex-col gap-6" data-testid="admin-ai-settings">
      <PageHeader title={t('adminAi.settings.title')} description={t('adminAi.settings.description')} />
      {!ready ? (
        <QueryState
          skeleton="form"
          isPending={settings.isPending || providers.isPending}
          isError={settings.isError || providers.isError}
          error={settings.error ?? providers.error}
          onRetry={() => {
            void settings.refetch()
            void providers.refetch()
          }}
        />
      ) : (
        <SettingsForm settings={settings.data} providers={providers.data.providers} />
      )}
      <ComplimentaryLimitsCard />
    </div>
  )
}

/** Fallback candidates: the saved order first, then the other providers. */
function initialOrder(settings: AdminAiSettings, providers: AdminAiProvider[]): string[] {
  const keys = providers.map((provider) => provider.key)
  return [...settings.fallback_providers.filter((key) => keys.includes(key)), ...keys.filter((key) => !settings.fallback_providers.includes(key))]
}

function SettingsForm({ settings, providers }: { settings: AdminAiSettings; providers: AdminAiProvider[] }) {
  const { t, i18n } = useTranslation()
  const save = useSaveAdminAiSettings()
  const editable = useAdminAccess().can('ai.edit')
  const [defaultProvider, setDefaultProvider] = useState(settings.default_provider ?? '')
  const [order, setOrder] = useState(() => initialOrder(settings, providers))
  const [included, setIncluded] = useState<string[]>(settings.fallback_providers)
  const [fallbackEnabled, setFallbackEnabled] = useState(settings.fallback_enabled)
  const [limits, setLimits] = useState<Record<AiLimitField, string>>(
    () => Object.fromEntries(AI_LIMIT_FIELDS.map((field) => [field, numberInput(settings[field])])) as Record<AiLimitField, string>,
  )
  const [maxOutput, setMaxOutput] = useState(String(settings.max_output_tokens))
  const toast = useToast()
  const errors = fieldErrors(save.error)
  const message = requestError(save.error, t)
  const labelOf = (key: string) => providers.find((provider) => provider.key === key)?.label ?? key
  const candidates = order.filter((key) => key !== defaultProvider)

  const move = (key: string, step: -1 | 1) =>
    setOrder((current) => {
      const list = current.filter((item) => item !== defaultProvider)
      const index = list.indexOf(key)
      const target = index + step
      if (index < 0 || target < 0 || target >= list.length) return current
      ;[list[index], list[target]] = [list[target], list[index]]
      return defaultProvider && current.includes(defaultProvider) ? [...list, defaultProvider] : list
    })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        default_provider: defaultProvider || null,
        fallback_providers: candidates.filter((key) => included.includes(key)),
        fallback_enabled: fallbackEnabled,
        daily_request_limit: inputNumber(limits.daily_request_limit),
        monthly_request_limit: inputNumber(limits.monthly_request_limit),
        daily_token_limit: inputNumber(limits.daily_token_limit),
        monthly_token_limit: inputNumber(limits.monthly_token_limit),
        max_output_tokens: Number(maxOutput),
      },
      { onSuccess: () => void toast.show({ title: t('adminAi.settings.saved'), tone: 'success' }) },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      {editable ? null : (
        <Alert tone="info">
          <span data-testid="ai-read-only">{t('adminAiExtra.readOnly')}</span>
        </Alert>
      )}
      {!settings.feature_enabled ? (
        <Alert tone="warning" title={t('adminAi.settings.featureOffTitle')}>
          {t('adminAi.settings.featureOff')}
        </Alert>
      ) : null}
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      <Card role="region" aria-labelledby="ai-chain-heading">
        <CardHeader id="ai-chain-heading" title={t('adminAi.settings.chainTitle')} description={t('adminAi.settings.chainDescription')} />
        <CardBody className="flex flex-col gap-3">
          {settings.chain.length === 0 ? (
            <Alert tone="warning" role="status">
              {t('adminAi.settings.chainEmpty')}
            </Alert>
          ) : (
            <ol className="flex flex-wrap items-center gap-2" data-testid="ai-chain" aria-label={t('adminAi.settings.chainTitle')}>
              {settings.chain.map((key, index) => (
                <li key={key} className="flex items-center gap-2">
                  {index > 0 ? <ChevronRight size={14} aria-hidden className="text-muted" /> : null}
                  <Badge tone={index === 0 ? 'primary' : 'neutral'}>{labelOf(key)}</Badge>
                </li>
              ))}
            </ol>
          )}
          <p className="text-xs text-muted">
            {[
              t('adminAi.settings.timezone', { timezone: settings.timezone }),
              settings.updated_at ? t('adminAi.settings.updated', { time: formatDateTime(settings.updated_at, i18n.resolvedLanguage) }) : t('adminAi.settings.notSaved'),
            ].join(' · ')}
          </p>
        </CardBody>
      </Card>

      <fieldset role="none" disabled={!editable} className="m-0 grid min-w-0 grid-cols-1 items-start gap-6 border-0 p-0 xl:grid-cols-2">
        <Card role="region" aria-labelledby="ai-providers-heading">
          <CardHeader id="ai-providers-heading" title={t('adminAi.settings.providersTitle')} description={t('adminAi.settings.providersDescription')} />
          <CardBody className="flex flex-col gap-4">
            <Select label={t('adminAi.settings.defaultProvider')} value={defaultProvider} onChange={(e) => setDefaultProvider(e.target.value)} error={errors.default_provider}>
              <option value="">{t('adminAi.settings.noDefault')}</option>
              {providers.map((provider) => (
                <option key={provider.key} value={provider.key}>
                  {provider.usable ? provider.label : t('adminAi.settings.notUsableOption', { provider: provider.label })}
                </option>
              ))}
            </Select>
            <Checkbox label={t('adminAi.settings.fallbackEnabled')} checked={fallbackEnabled} onChange={(e) => setFallbackEnabled(e.target.checked)} />
            <fieldset className="flex flex-col gap-2" disabled={!fallbackEnabled}>
              <legend className="mb-1 text-sm font-medium text-foreground">{t('adminAi.settings.fallbackOrder')}</legend>
              <ol className="flex flex-col divide-y divide-border rounded-control border border-border" data-testid="fallback-list">
                {candidates.map((key, index) => (
                  <li key={key} className="flex items-center gap-2 px-3 py-1.5">
                    <Checkbox
                      className="min-w-0 flex-1"
                      label={labelOf(key)}
                      checked={included.includes(key)}
                      onChange={(e) => setIncluded((current) => (e.target.checked ? [...current, key] : current.filter((item) => item !== key)))}
                    />
                    <IconButton icon={ArrowUp} label={t('adminAi.settings.moveUp', { provider: labelOf(key) })} disabled={index === 0} onClick={() => move(key, -1)} className="size-9 disabled:opacity-40" />
                    <IconButton
                      icon={ArrowDown}
                      label={t('adminAi.settings.moveDown', { provider: labelOf(key) })}
                      disabled={index === candidates.length - 1}
                      onClick={() => move(key, 1)}
                      className="size-9 disabled:opacity-40"
                    />
                  </li>
                ))}
              </ol>
              {errors.fallback_providers ? <p className="text-xs font-medium text-danger-strong">{errors.fallback_providers}</p> : null}
              <p className="text-xs text-muted">{t('adminAi.settings.fallbackHint')}</p>
            </fieldset>
          </CardBody>
        </Card>

        <Card role="region" aria-labelledby="ai-limits-heading">
          <CardHeader id="ai-limits-heading" title={t('adminAi.settings.limitsTitle')} description={t('adminAi.settings.limitsDescription')} />
          <CardBody className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {AI_LIMIT_FIELDS.map((field) => (
                <Input
                  key={field}
                  label={t(`adminAi.limits.${field}`)}
                  type="number"
                  min={0}
                  value={limits[field]}
                  placeholder={t('adminAi.limits.noLimit')}
                  onChange={(e) => setLimits((current) => ({ ...current, [field]: e.target.value }))}
                  error={errors[field]}
                />
              ))}
            </div>
            <p className="text-xs text-muted">{t('adminAi.limits.hint')}</p>
            <Input
              label={t('adminAi.settings.maxOutputTokens')}
              type="number"
              min={64}
              max={64000}
              value={maxOutput}
              onChange={(e) => setMaxOutput(e.target.value)}
              hint={t('adminAi.settings.maxOutputHint')}
              error={errors.max_output_tokens}
            />
          </CardBody>
        </Card>
      </fieldset>

      {editable ? (
        <FormActions sticky>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('adminAi.settings.save')}
          </Button>
        </FormActions>
      ) : null}
    </form>
  )
}
