import { ChevronRight, Gauge, Info, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, Checkbox, Dialog, IconTile } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { cn } from '@/lib/cn'
import { formatNumber, usagePercent } from './format'
import { useAiConsent } from './queries'
import type { AiConversationKind, AiStatus, AiUsagePeriod } from './types'

/** Honest notice when the assistant cannot answer (feature off, no provider); shown under the greeting. */
export function AiAvailabilityNotice({ status, className, id }: { status: AiStatus; className?: string; id?: string }) {
  const { t } = useTranslation()
  if (status.available || status.reason === null || status.reason === 'consent_required') return null
  return (
    <Alert tone="warning" role="status" title={t('ai.unavailableTitle')} className={cn('w-full max-w-xl', className)}>
      <span id={id} data-testid="ai-unavailable">
        {t(`ai.reason.${status.reason}.body`)}
      </span>
    </Alert>
  )
}

/** Names of the external providers in use (for the consent texts). */
function externalProviders(status: AiStatus): string {
  const external = status.providers.filter((provider) => provider.external).map((provider) => provider.label)
  return (external.length > 0 ? external : status.providers.map((provider) => provider.label)).join(', ')
}

/** Shown while external providers are in the chain and the user has not confirmed yet. */
export function AiConsentCard({ status, onAccepted, className }: { status: AiStatus; onAccepted?: () => void; className?: string }) {
  const { t } = useTranslation()
  const consent = useAiConsent()
  const [checked, setChecked] = useState(false)
  if (!status.uses_external_provider || status.external_consent_at) return null
  const message = requestError(consent.error, t)

  return (
    <Card role="region" aria-labelledby="ai-consent-heading" className={cn('flex w-full max-w-xl flex-col gap-3 border-warning/40 p-4', className)} data-testid="ai-consent">
      <div className="flex items-center gap-3">
        <IconTile icon={ShieldAlert} tone="warning" size="sm" />
        <h3 id="ai-consent-heading" className="text-sm font-semibold text-foreground">
          {t('ai.consent.title')}
        </h3>
      </div>
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <p className="text-sm text-foreground">{t('ai.consent.external', { providers: externalProviders(status) })}</p>
      <p className="text-sm text-foreground">{t('ai.consent.noCaseData')}</p>
      <p className="text-sm text-warning-strong">{t('ai.consent.noConfidential')}</p>
      <Checkbox label={t('ai.consent.checkbox')} checked={checked} onChange={(event) => setChecked(event.target.checked)} />
      <Button icon={ShieldCheck} className="self-start" disabled={!checked} loading={consent.isPending} onClick={() => consent.mutate(true, { onSuccess: () => onAccepted?.() })}>
        {t('ai.consent.accept')}
      </Button>
    </Card>
  )
}

/** A 4 px usage bar: primary, warning from 70 %, danger from 90 %. */
function UsageBar({ label, used, limit, className }: { label: string; used: number; limit: number; className?: string }) {
  const percent = usagePercent(used, limit)
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={Math.min(used, limit)}
      className={cn('h-1 overflow-hidden rounded-pill bg-surface-muted', className)}
    >
      <div className={cn('h-full rounded-pill', percent >= 90 ? 'bg-danger' : percent >= 70 ? 'bg-warning' : 'bg-primary')} style={{ width: `${percent}%` }} />
    </div>
  )
}

/** Questions left in this window and any extra questions the platform team added (from the server; nothing is computed here). */
function Remaining({ period }: { period: AiUsagePeriod }) {
  const { t } = useTranslation()
  const left = typeof period.remaining_requests === 'number' ? period.remaining_requests : null
  const extra = period.extra_requests ?? 0
  if (left === null && extra <= 0) return null
  return (
    <div className="flex flex-col gap-0.5 text-xs" data-testid="ai-remaining">
      {left !== null ? <p className="font-medium text-foreground">{t('ai.usage.left', { count: left })}</p> : null}
      {extra > 0 ? <p className="text-accent-strong">{t('ai.usage.extra', { count: extra })}</p> : null}
    </div>
  )
}

function Period({ title, period }: { title: string; period: AiUsagePeriod }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-sm text-foreground">
          {period.request_limit === null
            ? t('ai.usage.questionsNoLimit', { count: period.requests })
            : t('ai.usage.questionsOf', { count: formatNumber(period.requests, lang), limit: formatNumber(period.request_limit, lang) } as Record<string, string>)}
        </p>
      </div>
      {period.request_limit !== null ? <UsageBar label={t('ai.usage.requests')} used={period.requests} limit={period.request_limit} /> : null}
      {period.token_limit !== null ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted">{t('ai.usage.tokensOf', { used: formatNumber(period.tokens, lang), limit: formatNumber(period.token_limit, lang) })}</p>
          <UsageBar label={t('ai.usage.tokens')} used={period.tokens} limit={period.token_limit} />
        </div>
      ) : null}
      <Remaining period={period} />
      <p className="text-xs text-muted">{t('ai.usage.resets', { time: formatDateTime(period.resets_at, lang) })}</p>
    </div>
  )
}

/** Usage against the limits today and this month, and the external-provider confirmation (with withdraw). */
export function AiUsagePanel({ status, onWithdrawn }: { status: AiStatus; onWithdrawn?: () => void }) {
  const { t, i18n } = useTranslation()
  const consent = useAiConsent()
  const message = requestError(consent.error, t)

  return (
    <div className="flex flex-col gap-4" data-testid="ai-usage">
      <Period title={t('ai.usage.today')} period={status.usage.daily} />
      <div className="border-t border-border" />
      <Period title={t('ai.usage.month')} period={status.usage.monthly} />

      {status.external_consent_at ? (
        <div className="flex flex-col gap-2 border-t border-border pt-4" data-testid="ai-consent-given">
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          <p className="flex items-start gap-2 text-sm text-foreground">
            <ShieldCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-success-strong" />
            {t('ai.consent.given', { date: formatDateTime(status.external_consent_at, i18n.resolvedLanguage), providers: externalProviders(status) })}
          </p>
          <ConfirmAction
            label={t('ai.consent.withdrawAction')}
            question={t('ai.consent.withdrawConfirm')}
            confirmLabel={t('ai.consent.withdrawButton')}
            icon={ShieldOff}
            variant="danger"
            pending={consent.isPending}
            onConfirm={() => consent.mutate(false, { onSuccess: () => onWithdrawn?.() })}
          />
        </div>
      ) : null}
    </div>
  )
}

/** The history's footer: "Today: 3 of 50 questions" with a bar; opens "Usage and privacy". */
export function AiUsageSummary({ status }: { status: AiStatus }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [open, setOpen] = useState(false)
  const daily = status.usage.daily
  const limit = daily.request_limit

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-control px-3 py-2 text-left transition-colors hover:bg-console"
        data-testid="ai-usage-summary"
      >
        <Gauge size={16} aria-hidden className="shrink-0 text-muted" />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="truncate text-sm text-foreground">
            {limit === null
              ? t('ai.usage.summaryNoLimit', { count: daily.requests })
              : t('ai.usage.summary', { count: formatNumber(daily.requests, lang), limit: formatNumber(limit, lang) } as Record<string, string>)}
          </span>
          {limit !== null ? <UsageBar label={t('ai.usage.requests')} used={daily.requests} limit={limit} /> : null}
        </span>
        <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('ai.usage.title')} closeLabel={t('ui.close')} size="sm">
        {/* Withdrawing removes the block that had the focus: close, so the focus returns to this footer. */}
        <AiUsagePanel status={status} onWithdrawn={() => setOpen(false)} />
      </Dialog>
    </>
  )
}

/** One line under the box: answers can be wrong and are not legal advice (case data stays on the local model). */
export function AiDisclaimer({ className, kind = 'general' }: { className?: string; kind?: AiConversationKind }) {
  const { t } = useTranslation()
  return (
    <p className={cn('flex items-start justify-center gap-1.5 text-center text-xs text-muted', className)} data-testid="ai-disclaimer">
      <Info size={12} aria-hidden className="mt-0.5 shrink-0" />
      <span>{kind === 'general' ? t('ai.disclaimer') : t('ai.disclaimerCase')}</span>
    </p>
  )
}
