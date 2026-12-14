import { KeyRound, PlugZap, Save, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, Input, PageHeader } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { ProviderHealthCard } from '@/features/admin/platform/AiHealth'
import { fieldErrors } from '@/features/auth/formErrors'
import { inputNumber, inputText, numberInput } from '@/features/ai/adminForm'
import { useAdminAiProviders, useSaveAdminAiProvider, useTestAdminAiProvider } from '@/features/ai/adminQueries'
import type { AdminAiProvider, AdminAiProviderInput, AdminAiTestResult } from '@/features/ai/adminTypes'
import { aiErrorMessage, formatNumber } from '@/features/ai/format'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { cn } from '@/lib/cn'

/**
 * Super Admin: AI providers (Phase 09) — enable / disable, model, base URL,
 * write-only API key, timeout, prices for cost estimates and a connection
 * test that spends no tokens. Keys are never shown or prefilled.
 * Phase 16: provider health from the recorded requests; changes need `ai.edit` (read-only with `ai.view`).
 */
export function AiProvidersPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const query = useAdminAiProviders()

  return (
    <div className="flex flex-col gap-6" data-testid="admin-ai-providers">
      <PageHeader title={t('adminAi.providers.title')} description={t('adminAi.providers.description')} />
      <Alert tone="info" title={t('adminAi.providers.keysTitle')}>
        {t('adminAi.providers.keysBody')}
      </Alert>
      {can('ai.edit') ? null : (
        <Alert tone="info">
          <span data-testid="ai-read-only">{t('adminAiExtra.readOnly')}</span>
        </Alert>
      )}
      <ProviderHealthCard />
      {!query.data ? (
        <QueryState skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          {query.data.providers.map((provider) => (
            <ProviderCard key={provider.key} provider={provider} />
          ))}
        </div>
      )}
    </div>
  )
}

/** On / off switch (role="switch"). */
function Toggle({ checked, label, disabled, onChange }: { checked: boolean; label: string; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-pill transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-border-strong',
      )}
    >
      <span className={cn('inline-block size-5 rounded-pill bg-surface shadow-card transition-transform', checked ? 'translate-x-5' : 'translate-x-0.5')} />
    </button>
  )
}

interface ProviderForm {
  model: string
  base_url: string
  api_key: string
  timeout_seconds: string
  input_price_per_million: string
  output_price_per_million: string
}

const formFrom = (provider: AdminAiProvider): ProviderForm => ({
  model: provider.model ?? '',
  base_url: provider.base_url ?? '',
  api_key: '',
  timeout_seconds: numberInput(provider.timeout_seconds),
  input_price_per_million: numberInput(provider.input_price_per_million),
  output_price_per_million: numberInput(provider.output_price_per_million),
})

function ProviderCard({ provider }: { provider: AdminAiProvider }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const save = useSaveAdminAiProvider(provider.key)
  const toggle = useSaveAdminAiProvider(provider.key)
  const clearKey = useSaveAdminAiProvider(provider.key)
  const test = useTestAdminAiProvider(provider.key)
  const editable = useAdminAccess().can('ai.edit')
  const [form, setForm] = useState<ProviderForm>(() => formFrom(provider))
  const [saved, setSaved] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<AdminAiTestResult | null>(null)
  const hasBaseUrl = provider.key !== 'mock'
  const headingId = `ai-provider-${provider.key}`
  const errors = fieldErrors(save.error)
  const message = requestError(save.error ?? toggle.error ?? clearKey.error ?? test.error, t)

  const set = (field: keyof ProviderForm) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [field]: event.target.value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    const input: AdminAiProviderInput = {
      model: inputText(form.model),
      timeout_seconds: inputNumber(form.timeout_seconds),
    }
    if (hasBaseUrl) input.base_url = inputText(form.base_url)
    if (provider.needs_api_key) {
      input.input_price_per_million = inputNumber(form.input_price_per_million)
      input.output_price_per_million = inputNumber(form.output_price_per_million)
      if (form.api_key.trim() !== '') input.api_key = form.api_key.trim()
    }
    save.mutate(input, {
      onSuccess: (updated) => {
        setForm(formFrom(updated))
        setSaved(t('adminAi.providers.saved'))
        setTestResult(null)
      },
      // The key never stays in the page after a failed save either.
      onError: () => setForm((current) => ({ ...current, api_key: '' })),
    })
  }

  const keyStatus = !provider.needs_api_key
    ? null
    : provider.api_key_source === 'database'
      ? t('adminAi.providers.keySaved')
      : provider.api_key_source === 'environment'
        ? t('adminAi.providers.keyEnvironment')
        : t('adminAi.providers.keyMissing')

  return (
    <Card role="region" aria-labelledby={headingId} data-testid={`provider-${provider.key}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            {provider.label}
          </h2>
          <p className="mt-1 text-xs break-all text-muted">
            {[
              provider.effective_model ? t('adminAi.providers.modelInUse', { model: provider.effective_model }) : null,
              hasBaseUrl && provider.effective_base_url ? provider.effective_base_url : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Toggle
            checked={provider.enabled}
            label={t('adminAi.providers.enabledLabel', { provider: provider.label })}
            disabled={toggle.isPending || !editable}
            onChange={(enabled) => toggle.mutate({ enabled })}
          />
          {provider.enabled ? t('adminAi.providers.enabled') : t('adminAi.providers.disabled')}
        </label>
      </div>

      <CardBody className="flex flex-col gap-4">
        <ul className="flex flex-wrap gap-2" aria-label={t('adminAi.providers.statusLabel')}>
          <li>
            <Badge tone={provider.configured ? 'success' : 'neutral'}>{provider.configured ? t('adminAi.providers.configured') : t('adminAi.providers.notConfigured')}</Badge>
          </li>
          <li>
            <Badge tone={provider.usable ? 'success' : 'neutral'}>{provider.usable ? t('adminAi.providers.usable') : t('adminAi.providers.notUsable')}</Badge>
          </li>
          <li>
            <Badge tone={provider.external ? 'warning' : 'success'}>{provider.external ? t('ai.external') : t('ai.local')}</Badge>
          </li>
          <li>
            {provider.last_test_status === null ? (
              <Badge>{t('adminAi.providers.notTested')}</Badge>
            ) : (
              <Badge tone={provider.last_test_status === 'ok' ? 'success' : 'danger'} data-testid="last-test">
                {provider.last_test_status === 'ok'
                  ? t('adminAi.providers.lastTestOk', { time: formatDateTime(provider.last_tested_at, lang) })
                  : t('adminAi.providers.lastTestFailed', { error: aiErrorMessage(provider.last_test_error, t), time: formatDateTime(provider.last_tested_at, lang) })}
              </Badge>
            )}
          </li>
        </ul>

        {saved ? (
          <Alert tone="success" role="status">
            {saved}
          </Alert>
        ) : null}
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}

        <form onSubmit={submit} className="flex flex-col gap-4" noValidate autoComplete="off">
          <fieldset role="none" disabled={!editable} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('adminAi.providers.model')}
                value={form.model}
                onChange={set('model')}
                placeholder={provider.default_model ?? ''}
                hint={provider.default_model ? t('adminAi.providers.defaultHint', { value: provider.default_model }) : undefined}
                error={errors.model}
                maxLength={120}
              />
              <Input
                label={t('adminAi.providers.timeout')}
                type="number"
                min={5}
                max={600}
                value={form.timeout_seconds}
                onChange={set('timeout_seconds')}
                placeholder={String(provider.effective_timeout_seconds)}
                hint={t('adminAi.providers.timeoutHint')}
                error={errors.timeout_seconds}
              />
              {hasBaseUrl ? (
                <Input
                  label={t('adminAi.providers.baseUrl')}
                  type="url"
                  value={form.base_url}
                  onChange={set('base_url')}
                  placeholder={provider.default_base_url ?? ''}
                  hint={provider.default_base_url ? t('adminAi.providers.defaultHint', { value: provider.default_base_url }) : undefined}
                  error={errors.base_url}
                  className="sm:col-span-2"
                />
              ) : null}
            </div>

            {provider.needs_api_key ? (
              <div className="flex flex-col gap-3 rounded-control border border-border bg-background p-4">
                <p className="flex items-start gap-2 text-sm font-medium text-foreground" data-testid="api-key-status">
                  <KeyRound size={16} aria-hidden className="mt-0.5 shrink-0 text-muted" />
                  {keyStatus}
                </p>
                <Input
                  label={provider.has_api_key ? t('adminAi.providers.replaceKey') : t('adminAi.providers.apiKey')}
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={form.api_key}
                  onChange={set('api_key')}
                  hint={t('adminAi.providers.keyHint')}
                  error={errors.api_key}
                />
                {provider.api_key_source === 'database' && editable ? (
                  <ConfirmAction
                    label={t('adminAi.providers.removeKey')}
                    question={t('adminAi.providers.removeKeyConfirm')}
                    confirmLabel={t('adminAi.providers.removeKey')}
                    icon={Trash2}
                    variant="danger"
                    pending={clearKey.isPending}
                    onConfirm={() => clearKey.mutate({ clear_api_key: true }, { onSuccess: () => setSaved(t('adminAi.providers.keyRemoved')) })}
                  />
                ) : null}
              </div>
            ) : null}

            {provider.needs_api_key ? (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label={t('adminAi.providers.inputPrice')}
                    type="number"
                    min={0}
                    step="any"
                    value={form.input_price_per_million}
                    onChange={set('input_price_per_million')}
                    error={errors.input_price_per_million}
                  />
                  <Input
                    label={t('adminAi.providers.outputPrice')}
                    type="number"
                    min={0}
                    step="any"
                    value={form.output_price_per_million}
                    onChange={set('output_price_per_million')}
                    error={errors.output_price_per_million}
                  />
                </div>
                <p className="text-xs text-muted">{t('adminAi.providers.priceNote')}</p>
              </div>
            ) : (
              <p className="text-xs text-muted">{t(`adminAi.costTracking.${provider.cost_tracking}`)}</p>
            )}
          </fieldset>
          {editable ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" icon={Save} loading={save.isPending}>
                  {t('adminAi.providers.save')}
                </Button>
                <Button
                  variant="secondary"
                  icon={PlugZap}
                  loading={test.isPending}
                  onClick={() => {
                    setTestResult(null)
                    test.mutate(undefined, { onSuccess: setTestResult })
                  }}
                >
                  {t('adminAi.providers.test')}
                </Button>
              </div>
              <p className="text-xs text-muted">{t('adminAi.providers.testNote')}</p>
            </>
          ) : null}
          {testResult ? (
            <Alert tone={testResult.ok ? 'success' : 'danger'} role="status">
              <span data-testid="test-result">
                {testResult.ok
                  ? t('adminAi.providers.testOk', { latency: formatNumber(testResult.latency_ms, lang), model: testResult.model ?? '—' })
                  : t('adminAi.providers.testFailed', { error: aiErrorMessage(testResult.error_code, t), latency: formatNumber(testResult.latency_ms, lang) })}
              </span>
            </Alert>
          ) : null}
        </form>
      </CardBody>
    </Card>
  )
}
