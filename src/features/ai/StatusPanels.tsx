import { Gauge, Info, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { cn } from '@/lib/cn'
import { formatNumber, usageLine, usagePercent } from './format'
import { useAiConsent } from './queries'
import type { AiConversationKind, AiStatus, AiUsagePeriod } from './types'

/** Honest notice when the assistant cannot be used (feature off, no provider). */
export function AiAvailabilityNotice({ status }: { status: AiStatus }) {
  const { t } = useTranslation()
  if (status.available || status.reason === null || status.reason === 'consent_required') return null
  return (
    <Alert tone="warning" role="status" title={t(`ai.reason.${status.reason}.title`)} className="w-full">
      <span data-testid="ai-unavailable">{t(`ai.reason.${status.reason}.body`)}</span>
    </Alert>
  )
}

/** Shown while external providers are in the chain and the user has not confirmed yet. */
export function AiConsentCard({ status }: { status: AiStatus }) {
  const { t } = useTranslation()
  const consent = useAiConsent()
  const [checked, setChecked] = useState(false)
  if (!status.uses_external_provider || status.external_consent_at) return null
  const external = status.providers.filter((provider) => provider.external).map((provider) => provider.label)
  const message = requestError(consent.error, t)

  return (
    <Card role="region" aria-labelledby="ai-consent-heading" className="border-warning/40" data-testid="ai-consent">
      <CardHeader
        id="ai-consent-heading"
        title={t('ai.consent.title')}
        description={status.reason === 'consent_required' ? t('ai.consent.requiredDescription') : t('ai.consent.optionalDescription')}
      />
      <CardBody className="flex flex-col gap-4">
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-foreground">
          <li>{t('ai.consent.external', { providers: external.join(', ') })}</li>
          <li>{t('ai.consent.noCaseData')}</li>
          <li>{t('ai.consent.noConfidential')}</li>
          <li>{t('ai.consent.withdraw')}</li>
        </ul>
        <Checkbox label={t('ai.consent.checkbox')} checked={checked} onChange={(event) => setChecked(event.target.checked)} />
        <Button icon={ShieldCheck} className="self-start" disabled={!checked} loading={consent.isPending} onClick={() => consent.mutate(true)}>
          {t('ai.consent.accept')}
        </Button>
      </CardBody>
    </Card>
  )
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const { t, i18n } = useTranslation()
  const percent = usagePercent(used, limit)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-medium text-foreground">{usageLine(used, limit, i18n.resolvedLanguage, t)}</span>
      </div>
      {limit !== null ? (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          className="h-1.5 overflow-hidden rounded-pill bg-surface-muted"
        >
          <div className={cn('h-full rounded-pill', percent >= 90 ? 'bg-danger' : percent >= 70 ? 'bg-warning' : 'bg-primary')} style={{ width: `${percent}%` }} />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Phase 16: what is left in this window (from the server's `remaining_*`; nothing is computed here) and any extra
 * allowance an administrator added for it. Shown only for the limits that exist.
 */
function Remaining({ period }: { period: AiUsagePeriod }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const parts: string[] = []
  if (typeof period.remaining_requests === 'number') parts.push(t('aiUsageExtra.remainingRequests', { value: formatNumber(period.remaining_requests, lang) }))
  if (typeof period.remaining_tokens === 'number') parts.push(t('aiUsageExtra.remainingTokens', { value: formatNumber(period.remaining_tokens, lang) }))
  const extra = (period.extra_requests ?? 0) > 0 || (period.extra_tokens ?? 0) > 0
  if (parts.length === 0 && !extra) return null
  return (
    <div className="flex flex-col gap-0.5 text-xs" data-testid="ai-remaining">
      {parts.length > 0 ? <p className="font-medium text-foreground">{t('aiUsageExtra.left', { items: parts.join(' · ') })}</p> : null}
      {extra ? (
        <p className="text-accent-strong">
          {t('aiUsageExtra.extra', { requests: formatNumber(period.extra_requests ?? 0, lang), tokens: formatNumber(period.extra_tokens ?? 0, lang) })}
        </p>
      ) : null}
    </div>
  )
}

function Period({ title, period }: { title: string; period: AiUsagePeriod }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
      <Meter label={t('ai.usage.requests')} used={period.requests} limit={period.request_limit} />
      <Meter label={t('ai.usage.tokens')} used={period.tokens} limit={period.token_limit} />
      <Remaining period={period} />
      <p className="text-xs text-muted">{t('ai.usage.resets', { time: formatDateTime(period.resets_at, i18n.resolvedLanguage) })}</p>
    </div>
  )
}

/** Usage against limits, providers in use and the external-provider confirmation. */
export function AiUsagePanel({ status }: { status: AiStatus }) {
  const { t, i18n } = useTranslation()
  const consent = useAiConsent()
  const message = requestError(consent.error, t)

  return (
    <Card role="region" aria-labelledby="ai-usage-heading" data-testid="ai-usage">
      <CardHeader id="ai-usage-heading" title={t('ai.usage.title')} description={t('ai.usage.description')} />
      <CardBody className="flex flex-col gap-5">
        <Period title={t('ai.usage.today')} period={status.usage.daily} />
        <Period title={t('ai.usage.month')} period={status.usage.monthly} />

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Gauge size={16} aria-hidden className="text-muted" />
            {t('ai.usage.providers')}
          </p>
          {status.providers.length === 0 ? (
            <p className="text-sm text-muted">{t('ai.usage.noProviders')}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {status.providers.map((provider) => (
                <li key={provider.provider}>
                  <Badge tone={provider.external ? 'warning' : 'success'}>
                    {provider.label} · {provider.external ? t('ai.external') : t('ai.local')}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {status.external_consent_at ? (
          <div className="flex flex-col gap-2 border-t border-border pt-4" data-testid="ai-consent-given">
            {message ? (
              <Alert tone="danger" role="alert">
                {message}
              </Alert>
            ) : null}
            <p className="flex items-start gap-2 text-sm text-foreground">
              <ShieldAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-warning-strong" />
              {t('ai.consent.given', { date: formatDateTime(status.external_consent_at, i18n.resolvedLanguage) })}
            </p>
            <ConfirmAction
              label={t('ai.consent.withdrawAction')}
              question={t('ai.consent.withdrawConfirm')}
              confirmLabel={t('ai.consent.withdrawAction')}
              icon={ShieldOff}
              variant="danger"
              pending={consent.isPending}
              onConfirm={() => consent.mutate(false)}
            />
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}

/**
 * Always visible limitations: answers can be wrong and are not legal advice,
 * check citations against their sources; general questions cannot see
 * practice data, case / document questions stay on the local AI model.
 */
export function AiDisclaimer({ className, kind = 'general' }: { className?: string; kind?: AiConversationKind }) {
  const { t } = useTranslation()
  return (
    <p className={cn('flex items-start gap-2 text-xs text-muted-strong', className)} data-testid="ai-disclaimer">
      <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
      {kind === 'general' ? t('ai.disclaimer') : t('ai.disclaimerCase')}
    </p>
  )
}
