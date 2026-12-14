import type { TFunction } from 'i18next'
import { CalendarClock, Check, Minus, Star, Tag } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, EmptyState, Select, useToast } from '@/components/ui'
import { requestError } from '@/features/tasks/errors'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { PlanDialog } from './Checkout'
import { comparedFeatures, comparedLimits, formatDay, formatMoney, limitValue, plansByCycle } from './format'
import { usePlanChangePreview, useStartTrial } from './queries'
import type { BillingPlan, PlanChangePreview, PlanInvitation, PlansResponse, SubscriptionAccess } from './types'

interface PlanComparisonProps {
  data: PlansResponse
  access: SubscriptionAccess | null
  /** Invitation-only plans offered to this advocate (`billing/plan-invitations`). */
  invitations?: PlanInvitation[]
}

/**
 * Plans side by side (Phase 11, Phase 17): a comparison table from 1280 px (four plan columns do not fit beside the
 * sidebar below that), cards below it, two per row from 768 px. Rows come from the features and limits the plans
 * have. Choosing a plan asks the server what it would do (preview) and opens the matching step: checkout with the
 * price breakdown and coupon, a scheduled downgrade, or a free plan. During free launch, or while purchases are
 * closed, nothing can be bought and the page says so instead of showing purchase buttons.
 */
export function PlanComparison({ data, access, invitations = [] }: PlanComparisonProps) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const preview = usePlanChangePreview()
  const trial = useStartTrial()
  const wide = useMediaQuery('(min-width: 1280px)')
  const [open, setOpen] = useState<PlanChangePreview | null>(null)
  const [cycle, setCycle] = useState('all')
  const language = i18n.resolvedLanguage

  const invited = useMemo(() => new Map(invitations.map((item) => [item.plan.uuid, item])), [invitations])
  const all = useMemo(() => [...data.plans, ...invitations.map((item) => item.plan).filter((plan) => !data.plans.some((own) => own.uuid === plan.uuid))], [data.plans, invitations])
  const groups = plansByCycle(all)
  const shown = cycle === 'all' ? all : (groups.find((group) => group.cycle === cycle)?.plans ?? all)

  const lifetime = access?.status === 'complimentary' && access.complimentary?.type === 'lifetime'
  const freeLaunch = data.free_launch === true || access?.status === 'free_launch'
  const purchasesOpen = data.purchases_enabled !== false && !freeLaunch
  const suspended = access?.status === 'suspended'
  const showActions = purchasesOpen && !lifetime && !suspended
  const error = requestError(preview.error ?? trial.error, t)

  const choose = (plan: BillingPlan) => preview.mutate(plan.uuid, { onSuccess: (result) => setOpen(result) })
  const canTrial = (plan: BillingPlan) => showActions && access?.status === 'none' && plan.trial_eligible === true && (plan.trial_days ?? 0) > 0

  const notice = lifetime ? (
    <Alert tone="success">{t('billing.plans.lifetime')}</Alert>
  ) : freeLaunch ? (
    <Alert tone="info" title={t('billing.plans.freeLaunchTitle')} role="status">
      {t('billing.plans.freeLaunch')}
      {access?.free_launch?.paid_mode_starts_at ? ` ${t('billing.plans.freeLaunchEnds', { date: formatDay(access.free_launch.paid_mode_starts_at, language) })}` : ''}
    </Alert>
  ) : !purchasesOpen ? (
    <Alert tone="info" title={t('billing.plans.purchasesClosedTitle')} role="status">
      {t('billing.plans.purchasesClosed')}
    </Alert>
  ) : suspended ? (
    <Alert tone="warning">{t('billing.suspended.plans')}</Alert>
  ) : !data.payments.available ? (
    <Alert tone="warning" title={t('billing.plans.paymentsOffTitle')}>
      {t('billing.plans.paymentsOff')}
    </Alert>
  ) : data.payments.sandbox ? (
    <Alert tone="info" title={t('billing.sandbox.title')}>
      {t('billing.sandbox.notice')}
    </Alert>
  ) : null

  if (all.length === 0) {
    return (
      <div className="flex flex-col gap-4" data-testid="plan-comparison">
        {notice}
        {data.plans_visible === false ? null : <EmptyState icon={Tag} title={t('billing.plans.emptyTitle')} description={t('billing.plans.emptyDescription')} />}
      </div>
    )
  }

  const action = (plan: BillingPlan) => {
    if (!showActions) return null
    const current = access?.plan?.uuid === plan.uuid
    const free = plan.is_free === true
    // A paid plan needs the payment provider; a free one does not.
    const disabled = !free && !data.payments.available
    return (
      <div className="flex flex-col gap-2">
        <Button
          size="sm"
          block
          variant={current ? 'secondary' : 'primary'}
          disabled={disabled || preview.isPending}
          loading={preview.isPending && preview.variables === plan.uuid}
          onClick={() => choose(plan)}
        >
          {current ? t('billing.actions.renewPlan', { plan: plan.name }) : free ? t('billing.actions.activatePlan', { plan: plan.name }) : t('billing.actions.choosePlan', { plan: plan.name })}
        </Button>
        {canTrial(plan) ? (
          <Button
            size="sm"
            block
            variant="ghost"
            icon={CalendarClock}
            loading={trial.isPending && trial.variables === plan.uuid}
            disabled={trial.isPending}
            onClick={() => trial.mutate(plan.uuid, { onSuccess: () => toast.show({ title: t('billing.trial.started'), tone: 'success' }) })}
          >
            {t('billing.trial.startPlan', { count: plan.trial_days ?? 0, plan: plan.name })}
          </Button>
        ) : null}
      </div>
    )
  }

  const features = comparedFeatures(shown)
  const limits = comparedLimits(shown)
  const heading = (plan: BillingPlan) => <PlanHeading plan={plan} current={access?.plan?.uuid === plan.uuid} invitation={invited.get(plan.uuid) ?? null} />

  return (
    <div className="flex flex-col gap-4" data-testid="plan-comparison">
      {notice}
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      {(data.trial_days > 0 && !freeLaunch) || data.grace_days > 0 ? (
        <p className="text-sm text-muted-strong">
          {[
            data.trial_days > 0 && !freeLaunch ? t('billing.plans.trialNote', { count: data.trial_days }) : null,
            data.grace_days > 0 ? t('billing.plans.graceNote', { count: data.grace_days }) : null,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      ) : null}
      {groups.length > 1 ? (
        // A select: with several durations a segmented control broke words on phones and in Hindi.
        <Select label={t('billing.plans.duration')} value={cycle} onChange={(event) => setCycle(event.target.value)} className="w-full self-start sm:w-64">
          <option value="all">{t('billing.plans.allDurations')}</option>
          {groups.map((group) => (
            <option key={group.cycle} value={group.cycle}>
              {t(`billing.cycles.${group.cycle}`)}
            </option>
          ))}
        </Select>
      ) : null}

      {wide ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm" data-testid="plan-table">
            <caption className="sr-only">{t('billing.plans.caption')}</caption>
            <thead>
              <tr className="border-b border-border align-top">
                <th scope="col" className="w-44 p-4 text-xs font-medium text-muted">
                  {t('billing.plans.compare')}
                </th>
                {shown.map((plan) => (
                  <th key={plan.uuid} scope="col" className={cn('min-w-44 p-4', plan.is_recommended && 'bg-primary-soft')}>
                    {heading(plan)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {features.map((feature) => (
                <tr key={feature} className="border-b border-border">
                  <th scope="row" className="p-4 font-normal text-muted">
                    {featureLabel(feature, t, i18n.exists)}
                  </th>
                  {shown.map((plan) => (
                    <td key={plan.uuid} className="p-4">
                      <Included on={(plan.features as string[]).includes(feature)} />
                    </td>
                  ))}
                </tr>
              ))}
              {limits.map((limit) => (
                <tr key={limit} className="border-b border-border">
                  <th scope="row" className="p-4 font-normal text-muted">
                    {limitLabel(limit, t, i18n.exists)}
                  </th>
                  {shown.map((plan) => (
                    <td key={plan.uuid} className="p-4 font-medium text-foreground">
                      {limitValue(limit, (plan.limits as Record<string, number | null | undefined>)[limit], t, language)}
                    </td>
                  ))}
                </tr>
              ))}
              {showActions ? (
                <tr>
                  <td className="p-4" />
                  {shown.map((plan) => (
                    <td key={plan.uuid} className="p-4 align-top">
                      {action(plan)}
                    </td>
                  ))}
                </tr>
              ) : null}
            </tbody>
          </table>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="plan-cards">
          {shown.map((plan) => (
            <li key={plan.uuid} className="min-w-0">
              <Card className={cn('flex h-full flex-col gap-4 p-4', plan.is_recommended && 'ring-2 ring-primary')}>
                {heading(plan)}
                <ul className="flex flex-col gap-2 text-sm">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 text-muted">{featureLabel(feature, t, i18n.exists)}</span>
                      <Included on={(plan.features as string[]).includes(feature)} />
                    </li>
                  ))}
                  {limits.map((limit) => (
                    <li key={limit} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 text-muted">{limitLabel(limit, t, i18n.exists)}</span>
                      <span className="shrink-0 font-medium text-foreground">{limitValue(limit, (plan.limits as Record<string, number | null | undefined>)[limit], t, language)}</span>
                    </li>
                  ))}
                </ul>
                {showActions ? <div className="mt-auto">{action(plan)}</div> : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {open ? <PlanDialog preview={open} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}

type Translate = TFunction

/** A feature or limit from a newer server without a translation is shown by its key rather than hidden. */
function featureLabel(key: string, t: Translate, exists: (key: string) => boolean): string {
  return exists(`billing.features.${key}`) ? t(`billing.features.${key}`) : key
}

function limitLabel(key: string, t: Translate, exists: (key: string) => boolean): string {
  return exists(`billing.limits.${key}`) ? t(`billing.limits.${key}`) : key
}

function PlanHeading({ plan, current, invitation }: { plan: BillingPlan; current: boolean; invitation: PlanInvitation | null }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const duration = plan.duration_unit === 'days' && plan.duration_days ? t('billing.plans.days', { count: plan.duration_days }) : t('billing.plans.months', { count: plan.duration_months })
  return (
    <div className="flex flex-col gap-1 text-left">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base font-semibold text-foreground">{plan.name}</span>
        {current ? <Badge tone="primary">{t('billing.plans.current')}</Badge> : null}
        {plan.is_recommended ? (
          <Badge tone="accent">
            <Star size={12} aria-hidden className="mr-1 inline" />
            {t('billing.plans.recommended')}
          </Badge>
        ) : null}
        {invitation || plan.visibility === 'invitation' ? <Badge tone="neutral">{t('billing.plans.invited')}</Badge> : null}
      </div>
      {plan.promo_label ? <span className="text-xs font-medium text-success-strong">{plan.promo_label}</span> : null}
      <span className="text-xs font-normal text-muted">
        {t(`billing.cycles.${plan.billing_cycle}`)} · {duration}
      </span>
      <span className="mt-1 text-xl font-semibold text-foreground" data-testid={`plan-price-${plan.code}`}>
        {plan.is_free ? t('billing.plans.free') : formatMoney(plan.payable_minor, plan.currency, language)}
      </span>
      {plan.discount_minor > 0 ? (
        <span className="text-xs font-normal text-muted">
          <s>{formatMoney(plan.price_minor, plan.currency, language)}</s>{' '}
          <span className="font-medium text-success-strong">
            {plan.discount_percent > 0 ? t('billing.plans.discount', { percent: plan.discount_percent }) : t('billing.plans.saving', { amount: formatMoney(plan.discount_minor, plan.currency, language) })}
          </span>
        </span>
      ) : null}
      {plan.tax_minor > 0 ? <span className="text-xs font-normal text-muted">{t('billing.plans.taxIncluded', { amount: formatMoney(plan.tax_minor, plan.currency, language) })}</span> : null}
      {plan.available_until ? <span className="text-xs font-normal text-muted">{t('billing.plans.availableUntil', { date: formatDay(plan.available_until, language) })}</span> : null}
      {invitation?.expires_at ? <span className="text-xs font-normal text-muted">{t('billing.plans.invitationUntil', { date: formatDay(invitation.expires_at, language) })}</span> : null}
      {plan.description ? <span className="text-xs font-normal text-muted">{plan.description}</span> : null}
    </div>
  )
}

function Included({ on }: { on: boolean }) {
  const { t } = useTranslation()
  return (
    <span className={cn('inline-flex items-center', on ? 'text-success-strong' : 'text-muted')}>
      {on ? <Check size={18} aria-hidden /> : <Minus size={18} aria-hidden />}
      <span className="sr-only">{on ? t('billing.plans.included') : t('billing.plans.notIncluded')}</span>
    </span>
  )
}
