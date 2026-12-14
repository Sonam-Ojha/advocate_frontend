import { PlugZap, Trash2 } from 'lucide-react'
import { useAdminAccess } from '@/features/admin/access'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, Input } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { SourceBadge } from '../components'
import { describeProviderError } from '../format'
import { useCourtProviders, useTestCourtProvider, useUpdateCourtProvider } from './queries'
import type { CourtProvider, CourtProviderInput } from './types'

/**
 * Court data providers. None is switched on by default: court data is then entered by hand.
 * The API key is write-only — it is never shown, prefilled or returned.
 */
export function CourtProviders() {
  const { t } = useTranslation()
  const query = useCourtProviders()
  const data = query.data
  if (!data) return <QueryState skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

  return (
    <div className="flex flex-col gap-6" data-testid="courts-providers">
      <Alert tone="info" title={t('adminCourts.providers.noticeTitle')}>
        {t('adminCourts.providers.notice')}
      </Alert>
      {data.active === null ? <Alert tone="warning">{t('adminCourts.providers.noneActive')}</Alert> : null}
      {data.providers.map((provider) => (
        <ProviderCard key={provider.key} provider={provider} active={data.active === provider.key} />
      ))}
    </div>
  )
}

function ProviderCard({ provider, active }: { provider: CourtProvider; active: boolean }) {
  const canEdit = useAdminAccess().can('courts.edit')
  const { t, i18n } = useTranslation()
  const update = useUpdateCourtProvider(provider.key)
  const clearKey = useUpdateCourtProvider(provider.key)
  const test = useTestCourtProvider(provider.key)
  const [enabled, setEnabled] = useState(provider.enabled)
  const [baseUrl, setBaseUrl] = useState(provider.base_url ?? '')
  const [apiKey, setApiKey] = useState('')
  const [timeout, setTimeoutValue] = useState(provider.timeout_seconds === null ? '' : String(provider.timeout_seconds))
  const [saved, setSaved] = useState<string | null>(null)
  const errors = fieldErrors(update.error)
  const message = requestError(update.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    const input: CourtProviderInput = { enabled, timeout_seconds: timeout.trim() === '' ? null : Number(timeout) }
    if (provider.has_base_url) input.base_url = baseUrl.trim() === '' ? null : baseUrl.trim()
    if (provider.needs_api_key && apiKey.trim() !== '') input.api_key = apiKey.trim()
    update.mutate(input, {
      onSuccess: () => {
        setApiKey('')
        setSaved(t('adminCourts.providers.saved'))
      },
      onError: () => setApiKey(''),
    })
  }

  const keyStatus = !provider.needs_api_key
    ? null
    : provider.api_key_source === 'database'
      ? t('adminCourts.providers.keySaved')
      : provider.api_key_source === 'environment'
        ? t('adminCourts.providers.keyFromEnv')
        : t('adminCourts.providers.keyMissing')

  return (
    <Card data-testid={`provider-${provider.key}`}>
      <CardHeader
        title={provider.label}
        description={t(`adminCourts.providers.about.${provider.key}`, { defaultValue: '' })}
        action={
          <span className="flex flex-wrap items-center gap-2">
            <SourceBadge source={provider.source} />
            {active ? <Badge tone="success">{t('adminCourts.providers.inUse')}</Badge> : null}
            {!provider.configured ? <Badge tone="warning">{t('adminCourts.providers.notConfigured')}</Badge> : null}
          </span>
        }
      />
      <CardBody>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate autoComplete="off">
          {provider.sandbox ? <Alert tone="warning">{t('adminCourts.providers.sandboxNote')}</Alert> : null}
          {message && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          {saved ? (
            <Alert tone="success" role="status">
              {saved}
            </Alert>
          ) : null}
          <Checkbox label={t('adminCourts.providers.enabled')} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {errors.enabled ? <p className="text-xs font-medium text-danger-strong">{errors.enabled}</p> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {provider.has_base_url ? (
              <Input
                label={t('adminCourts.providers.baseUrl')}
                hint={provider.default_base_url ? t('adminCourts.providers.baseUrlDefault', { url: provider.default_base_url }) : t('adminCourts.providers.baseUrlHint')}
                type="url"
                placeholder="https://"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                error={errors.base_url}
              />
            ) : null}
            <Input
              label={t('adminCourts.providers.timeout')}
              hint={t('adminCourts.providers.timeoutHint', { seconds: provider.effective_timeout_seconds })}
              type="number"
              min={3}
              max={60}
              value={timeout}
              onChange={(e) => setTimeoutValue(e.target.value)}
              error={errors.timeout_seconds}
            />
          </div>
          {provider.needs_api_key ? (
            <div className="flex flex-col gap-2">
              <Input
                label={provider.has_api_key ? t('adminCourts.providers.replaceKey') : t('adminCourts.providers.apiKey')}
                type="password"
                autoComplete="new-password"
                hint={keyStatus ?? undefined}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                error={errors.api_key}
              />
              {provider.api_key_source === 'database' ? (
                <div>
                  <ConfirmAction
                    label={t('adminCourts.providers.removeKey')}
                    question={t('adminCourts.providers.removeKeyQuestion')}
                    confirmLabel={t('adminCourts.providers.removeKey')}
                    icon={Trash2}
                    variant="danger"
                    pending={clearKey.isPending}
                    onConfirm={() => clearKey.mutate({ clear_api_key: true }, { onSuccess: () => setSaved(t('adminCourts.providers.keyRemoved')) })}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={update.isPending}>
              {t('adminCourts.save')}
            </Button>
            <Button variant="secondary" icon={PlugZap} loading={test.isPending} disabled={!provider.configured} onClick={() => test.mutate()}>
              {t('adminCourts.providers.test')}
            </Button>
          </div>
          ) : null}
          {test.data ? (
            <Alert tone={test.data.ok ? 'success' : 'danger'} role="status">
              {test.data.ok
                ? t('adminCourts.providers.testOk', { ms: test.data.latency_ms ?? 0 })
                : t('adminCourts.providers.testFailed', { reason: describeProviderError(test.data.error_code, t) })}
            </Alert>
          ) : test.isError ? (
            <Alert tone="danger" role="alert">
              {requestError(test.error, t)}
            </Alert>
          ) : null}
          {provider.last_tested_at ? (
            <p className="text-xs text-muted">
              {t('adminCourts.providers.lastTest', {
                when: formatDateTime(provider.last_tested_at, i18n.resolvedLanguage),
                result:
                  provider.last_test_status === 'ok' ? t('adminCourts.providers.lastTestOk') : describeProviderError(provider.last_test_error ?? 'provider_error', t),
              })}
            </p>
          ) : null}
        </form>
      </CardBody>
    </Card>
  )
}
