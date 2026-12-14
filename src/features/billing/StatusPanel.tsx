import { CalendarClock, Check, Download, Gift, Minus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, ConfirmDialog, useToast } from '@/components/ui'
import { DetailList } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { ACCESS_TONES, accessLabelKey, formatDay, limitValue, orderedLimits } from './format'
import { useCancelScheduledChange, useCancelSubscription, useExportData, useStartTrial, useUndoCancel } from './queries'
import { PLAN_FEATURES, type PlansResponse, type SubscriptionAccess, type SubscriptionResponse } from './types'

/** Status badge shared by the advocate pages and the Super Admin lists. */
export function AccessBadge({ access }: { access: Pick<SubscriptionAccess, 'status' | 'complimentary'> }) {
  const { t } = useTranslation()
  return <Badge tone={ACCESS_TONES[access.status] ?? 'neutral'}>{t(`billing.status.${accessLabelKey(access)}`)}</Badge>
}

/** What the current state means for the advocate, in plain words (no countdowns). */
function useStatusText(access: SubscriptionAccess | null): string {
  const { t, i18n } = useTranslation()
  if (!access) return ''
  const language = i18n.resolvedLanguage
  const date = formatDay(access.ends_at, language)
  if (access.status === 'free_launch') {
    const start = access.free_launch?.paid_mode_starts_at
    return [t('billing.overview.freeLaunch'), start ? t('billing.overview.freeLaunchEnds', { date: formatDay(start, language) }) : null].filter(Boolean).join(' ')
  }
  if (!access.enforced) return t('billing.overview.notEnforced')
  switch (access.status) {
    case 'complimentary': {
      const plan = access.complimentary?.plan?.name
      if (access.complimentary?.type === 'lifetime') {
        return plan ? t('billing.overview.complimentaryLifetimePlan', { plan }) : t('billing.overview.complimentaryLifetime')
      }
      const until = formatDay(access.complimentary?.expires_at, language)
      return plan ? t('billing.overview.complimentaryTemporaryPlan', { plan, date: until }) : t('billing.overview.complimentaryTemporary', { date: until })
    }
    case 'trial':
      return access.cancel_at_period_end ? t('billing.overview.trialCancelling', { date }) : t('billing.overview.trial', { date })
    case 'active':
      return access.cancel_at_period_end ? t('billing.overview.cancelling', { date }) : `${t('billing.overview.active', { date })} ${t('billing.overview.renewalManual', { date })}`
    case 'grace':
      return t('billing.overview.grace', { date, until: formatDay(access.grace_ends_at, language) })
    case 'expired':
      return t('billing.overview.expired', { date })
    case 'cancelled':
      return t('billing.overview.cancelled', { date })
    case 'suspended':
      return t('billing.overview.suspended')
    case 'refunded':
      return t('billing.overview.refunded')
    case 'pending_payment':
      return t('billing.overview.pendingPayment')
    default:
      return t('billing.overview.none')
  }
}

interface StatusPanelProps {
  data: SubscriptionResponse
  /** The plans answer, when loaded: trial days and whether purchases are open. */
  plans?: PlansResponse
}

/**
 * Current subscription (Phase 11, Phase 17): status in plain words, plan, dates, a scheduled plan change or
 * cancellation with undo, cancelling, the free trial, what is included, and the data export.
 */
export function StatusPanel({ data, plans }: StatusPanelProps) {
  const { t, i18n } = useTranslation()
  const access = data.access
  const text = useStatusText(access)
  if (!access) return null
  const language = i18n.resolvedLanguage
  const complimentaryPlan = access.complimentary?.plan?.name

  const dates =
    access.status === 'complimentary'
      ? [{ label: t('billing.overview.validUntil'), value: access.complimentary?.expires_at ? formatDay(access.complimentary.expires_at, language) : t('billing.overview.forever') }]
      : access.status === 'free_launch'
        ? access.free_launch?.paid_mode_starts_at
          ? [{ label: t('billing.overview.paidModeStarts'), value: formatDay(access.free_launch.paid_mode_starts_at, language) }]
          : []
        : [
            ...(access.ends_at ? [{ label: access.status === 'trial' ? t('billing.overview.trialEnds') : t('billing.overview.endsOn'), value: formatDay(access.ends_at, language) }] : []),
            ...(access.grace_ends_at ? [{ label: t('billing.overview.graceEnds'), value: formatDay(access.grace_ends_at, language) }] : []),
          ]

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3" data-testid="subscription-status">
      <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
        <Card role="region" aria-labelledby="subscription-status-heading">
          <CardHeader id="subscription-status-heading" title={t('billing.overview.title')} action={<AccessBadge access={access} />} />
          <CardBody className="flex flex-col gap-5">
            <p className="text-sm text-foreground" data-testid="subscription-status-text">
              {text}
            </p>
            {access.mode === 'read_only' ? (
              <Alert tone="danger" title={access.status === 'suspended' ? t('billing.suspended.title') : t('billing.readOnly.title')}>
                {access.status === 'suspended' ? t('billing.suspended.body') : t('billing.readOnly.body')}
              </Alert>
            ) : null}
            <ScheduledNotices access={access} />
            <DetailList
              items={[
                {
                  label: t('billing.overview.plan'),
                  value: access.plan
                    ? `${access.plan.name} · ${t(`billing.cycles.${access.plan.billing_cycle}`)}`
                    : access.status === 'free_launch'
                      ? t('billing.status.free_launch')
                      : t('billing.overview.noPlan'),
                },
                ...(complimentaryPlan && access.status === 'complimentary' ? [{ label: t('billing.overview.entitlement'), value: complimentaryPlan }] : []),
                { label: t('billing.overview.mode'), value: t(`billing.mode.${access.mode}`) },
                ...dates,
              ]}
            />
            <StatusActions access={access} plans={plans} />
          </CardBody>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <IncludedCard access={access} />
        <ExportCard />
        <Card role="region" aria-labelledby="subscription-invite-heading">
          <CardHeader id="subscription-invite-heading" title={t('billing.invite.title')} description={t('billing.invite.description')} />
          <CardBody>
            <ButtonLink to={paths.advocate.invite} variant="secondary" icon={Gift}>
              {t('billing.invite.action')}
            </ButtonLink>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

/** A downgrade waiting for the period end, or a cancellation, each with its undo. */
function ScheduledNotices({ access }: { access: SubscriptionAccess }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const keep = useCancelScheduledChange()
  const undo = useUndoCancel()
  const language = i18n.resolvedLanguage
  const change = access.scheduled_change
  const error = requestError(keep.error ?? undo.error, t)

  return (
    <>
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      {change ? (
        <Alert tone="info" title={t('billing.scheduled.title')}>
          <p data-testid="scheduled-change">
            {t('billing.scheduled.body', { plan: change.plan?.name ?? t('billing.overview.noPlan'), date: formatDay(change.at, language) })}
          </p>
          <Button
            size="sm"
            variant="secondary"
            icon={RotateCcw}
            className="mt-2"
            loading={keep.isPending}
            onClick={() => keep.mutate(undefined, { onSuccess: () => toast.show({ title: t('billing.scheduled.kept'), tone: 'success' }) })}
          >
            {t('billing.scheduled.keep')}
          </Button>
        </Alert>
      ) : null}
      {access.cancel_at_period_end && (access.status === 'active' || access.status === 'trial') ? (
        <Alert tone="warning" title={t('billing.cancel.scheduledTitle')}>
          <p data-testid="cancel-scheduled">{t('billing.cancel.scheduled', { date: formatDay(access.ends_at, language) })}</p>
          <Button
            size="sm"
            variant="secondary"
            icon={RotateCcw}
            className="mt-2"
            loading={undo.isPending}
            onClick={() => undo.mutate(undefined, { onSuccess: () => toast.show({ title: t('billing.cancel.undone'), tone: 'success' }) })}
          >
            {t('billing.cancel.undo')}
          </Button>
        </Alert>
      ) : null}
    </>
  )
}

/** Renew / plans, free trial and cancel. Nothing to buy during lifetime complimentary access or free launch. */
function StatusActions({ access, plans }: { access: SubscriptionAccess; plans?: PlansResponse }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const trial = useStartTrial()
  const cancel = useCancelSubscription()
  const [confirming, setConfirming] = useState(false)
  const language = i18n.resolvedLanguage
  const lifetime = access.status === 'complimentary' && access.complimentary?.type === 'lifetime'
  const freeLaunch = access.status === 'free_launch' || plans?.free_launch === true
  const canCancel = (access.status === 'active' || access.status === 'trial') && !access.cancel_at_period_end && access.enforced
  const canTrial = access.status === 'none' && !freeLaunch && (plans?.trial_days ?? 0) > 0
  const renewal = ['active', 'grace', 'expired', 'cancelled', 'refunded'].includes(access.status)
  const error = requestError(trial.error ?? cancel.error, t)
  if (lifetime) return null

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {access.status !== 'suspended' ? (
          <ButtonLink to={paths.advocate.subscription('plans')} variant={access.renewal_due || access.mode === 'read_only' ? 'primary' : 'secondary'}>
            {renewal && !freeLaunch ? t('billing.actions.renew') : t('billing.actions.viewPlans')}
          </ButtonLink>
        ) : (
          <ButtonLink to={paths.advocate.support} variant="primary">
            {t('billing.suspended.contact')}
          </ButtonLink>
        )}
        {canTrial ? (
          <Button
            variant="secondary"
            icon={CalendarClock}
            loading={trial.isPending}
            onClick={() => trial.mutate(null, { onSuccess: () => toast.show({ title: t('billing.trial.started'), tone: 'success' }) })}
          >
            {t('billing.trial.start', { count: plans?.trial_days ?? 0 })}
          </Button>
        ) : null}
        <ButtonLink to={paths.advocate.subscription('usage')} variant="ghost">
          {t('billing.tabs.usage')}
        </ButtonLink>
        {canCancel ? (
          <Button variant="ghost" onClick={() => setConfirming(true)} className="text-danger-strong">
            {t('billing.cancel.action')}
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('billing.cancel.title')}
        confirmLabel={t('billing.cancel.confirm')}
        cancelLabel={t('billing.cancel.keep')}
        tone="danger"
        loading={cancel.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          cancel.mutate(undefined, {
            onSuccess: () => {
              setConfirming(false)
              toast.show({ title: t('billing.cancel.done'), tone: 'success' })
            },
            onError: () => setConfirming(false),
          })
        }
      >
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-foreground" data-testid="cancel-explanation">
          <li>{t('billing.cancel.until', { date: formatDay(access.ends_at, language) })}</li>
          <li>{t('billing.cancel.noRefund')}</li>
          <li>{t('billing.cancel.noDeletion')}</li>
          <li>{t('billing.cancel.after')}</li>
        </ul>
      </ConfirmDialog>
    </div>
  )
}

/** Features and limits the current access gives (from the server). */
function IncludedCard({ access }: { access: SubscriptionAccess }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const features = [...PLAN_FEATURES.filter((key) => i18n.exists(`billing.features.${key}`))]
  const limits = orderedLimits(Object.keys(access.limits)).filter((key) => i18n.exists(`billing.limits.${key}`))
  const limitsOf = access.limits as Record<string, number | null | undefined>

  return (
    <Card role="region" aria-labelledby="subscription-included-heading">
      <CardHeader id="subscription-included-heading" title={t('billing.overview.included')} />
      <CardBody>
        <ul className="flex flex-col gap-2 text-sm" data-testid="subscription-features">
          {features.map((feature) => {
            const on = access.mode === 'full' && (access.features as string[]).includes(feature)
            return (
              <li key={feature} className="flex items-center gap-2" data-included={on}>
                {on ? <Check size={16} aria-hidden className="shrink-0 text-success-strong" /> : <Minus size={16} aria-hidden className="shrink-0 text-muted" />}
                <span className={on ? 'text-foreground' : 'text-muted'}>{t(`billing.features.${feature}`)}</span>
                <span className="sr-only">{on ? t('billing.plans.included') : t('billing.plans.notIncluded')}</span>
              </li>
            )
          })}
          {limits.map((limit) => (
            <li key={limit} className="flex items-baseline justify-between gap-3 border-t border-border pt-2 first:border-0">
              <span className="min-w-0 text-muted">{t(`billing.limits.${limit}`)}</span>
              <span className="shrink-0 font-medium text-foreground">{limitValue(limit, limitsOf[limit], t, language)}</span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  )
}

/** Download of the advocate's own data; always available, also in read-only mode. */
export function ExportCard() {
  const { t } = useTranslation()
  const exportData = useExportData()
  const error = requestError(exportData.error, t)
  return (
    <Card role="region" aria-labelledby="subscription-export-heading">
      <CardHeader id="subscription-export-heading" title={t('billing.export.title')} description={t('billing.export.description')} />
      <CardBody className="flex flex-col gap-3">
        {error ? (
          <Alert tone="danger" role="alert">
            {error}
          </Alert>
        ) : null}
        {exportData.isSuccess ? (
          <Alert tone="success" role="status">
            {t('billing.export.done')}
          </Alert>
        ) : null}
        <Button variant="secondary" icon={Download} loading={exportData.isPending} onClick={() => exportData.mutate()} className="self-start">
          {t('billing.export.action')}
        </Button>
      </CardBody>
    </Card>
  )
}
