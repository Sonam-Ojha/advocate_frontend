import { Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Button, ButtonLink, Checkbox, FormActions, FormSection, Input, PageHeader, PermissionDenied, QueryStates, Select, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { EntitlementsEditor } from '@/features/admin/subscriptions/components'
import { useSubscriptionLabel } from '@/features/admin/subscriptions/format'
import {
  DURATION_CHOICES,
  discountTotal,
  emptyPlanForm,
  planFormFrom,
  planPayload,
  validatePlanForm,
  withDuration,
  wholeNumber,
  type DurationChoice,
  type PlanFormState,
} from '@/features/admin/subscriptions/planForm'
import { usePlanDetail, useSavePlan, useSubscriptionSettings } from '@/features/admin/subscriptions/queries'
import { PLAN_VISIBILITIES, SUBSCRIPTION_FEATURES, SUBSCRIPTION_LIMITS, type AdminSubscriptionPlan, type PlanVisibility } from '@/features/admin/subscriptions/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { planName } from '@/features/billing/admin/names'
import { formatMoney } from '@/features/billing/format'
import { parseMoney } from '@/features/finance/calc'
import { paths } from '@/routes/paths'

/** Super Admin plan builder (Phase 17 D2): `/admin/plans/new` and `/admin/plans/:uuid/edit`. `plans.edit`. */
export function PlanEditorPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const detail = usePlanDetail(uuid)
  const creating = uuid === ''

  if (!can('plans.edit')) return <PermissionDenied backTo={paths.admin.plans} backLabel={t('adminSubscriptions.plans.back')} />
  if (creating) return <PlanBuilder plan={null} />
  if (!detail.data) {
    return <QueryStates skeleton="form" isPending={detail.isPending} isError={detail.isError} error={detail.error} onRetry={() => void detail.refetch()} backTo={paths.admin.plans} />
  }
  if (detail.data.plan.status === 'archived') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={planName(detail.data.plan, i18n.resolvedLanguage)} breadcrumbs={[{ label: t('adminSubscriptions.plans.title'), to: paths.admin.plans }]} />
        <Alert tone="warning">{t('adminSubscriptions.plan.archivedNotice')}</Alert>
      </div>
    )
  }
  return <PlanBuilder key={detail.data.plan.uuid} plan={detail.data.plan} />
}

/** Maps the API's field names to the form's (server validation messages are shown under the right field). */
function serverErrors(error: unknown): Record<string, string> {
  const rename: Record<string, string> = { price_minor: 'price', discount_minor: 'discount_fixed', duration_days: 'days', billing_cycle: 'duration', duration_months: 'duration' }
  return Object.fromEntries(
    Object.entries(fieldErrors(error)).map(([field, message]) => [field.startsWith('limits.') ? `limit.${field.slice(7)}` : (rename[field] ?? field), message]),
  )
}

function PlanBuilder({ plan }: { plan: AdminSubscriptionPlan | null }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const label = useSubscriptionLabel()
  const settings = useSubscriptionSettings()
  const timeZone = settings.data?.timezone
  const creating = plan === null
  const [form, setForm] = useState<PlanFormState>(() => (plan ? planFormFrom(plan) : emptyPlanForm()))
  const [checked, setChecked] = useState(false)
  const save = useSavePlan(plan?.uuid)
  const language = i18n.resolvedLanguage
  const currency = plan?.currency ?? 'INR'

  const clientErrors = validatePlanForm(form, creating)
  const shownClient: Record<string, string> = checked
    ? Object.fromEntries(Object.entries(clientErrors).map(([field, key]) => [field, t(`adminSubscriptions.builder.errors.${key}`)]))
    : {}
  const errors: Record<string, string | undefined> = { ...serverErrors(save.error), ...shownClient }
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const set = <K extends keyof PlanFormState>(key: K, value: PlanFormState[K]) => setForm((current) => ({ ...current, [key]: value }))

  const priceMinor = parseMoney(form.price)
  const fixedMinor = form.discount_fixed.trim() === '' ? 0 : parseMoney(form.discount_fixed)
  const percent = wholeNumber(form.discount_percent || '0', 0, 100)
  const net = priceMinor !== null && fixedMinor !== null && percent !== null ? priceMinor - discountTotal(priceMinor, percent, fixedMinor) : null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (Object.keys(clientErrors).length > 0) return
    save.mutate(planPayload(form, creating), {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminSubscriptions.builder.saved'), tone: 'success' })
        navigate(paths.admin.plan(result.data.plan.uuid))
      },
    })
  }

  const title = creating ? t('adminSubscriptions.builder.newTitle') : t('adminSubscriptions.builder.editTitle', { plan: planName(plan, language) })
  const crumbs = [{ label: t('adminSubscriptions.plans.title'), to: paths.admin.plans }, ...(plan ? [{ label: planName(plan, language), to: paths.admin.plan(plan.uuid) }] : [])]

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="plan-builder">
      <PageHeader title={title} description={t('adminSubscriptions.builder.description')} breadcrumbs={crumbs} />
      {failure && Object.keys(serverErrors(save.error)).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {checked && Object.keys(clientErrors).length > 0 ? (
        <Alert tone="danger" role="alert">
          <span data-testid="plan-builder-invalid">{t('adminSubscriptions.builder.fixErrors')}</span>
        </Alert>
      ) : null}
      <Alert tone="info" title={creating ? t('adminSubscriptions.builder.draftTitle') : t('adminSubscriptions.builder.versionTitle')}>
        <span data-testid="plan-version-notice">{creating ? t('adminSubscriptions.builder.draftNotice') : t('adminSubscriptions.builder.versionNotice')}</span>
      </Alert>

      <FormSection id="plan-basics" title={t('adminSubscriptions.builder.basics')} description={t('adminSubscriptions.builder.basicsHelp')}>
        <Input
          label={t('adminSubscriptions.builder.code')}
          value={form.code}
          onChange={(e) => set('code', e.target.value)}
          disabled={!creating}
          hint={creating ? t('adminSubscriptions.builder.codeHint') : t('adminSubscriptions.builder.codeFixed')}
          error={errors.code}
          maxLength={60}
          required={creating}
        />
        <span aria-hidden className="hidden sm:block" />
        <Input label={t('adminSubscriptions.builder.name')} value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={120} required />
        <Input label={t('adminSubscriptions.builder.nameHi')} value={form.name_hi} onChange={(e) => set('name_hi', e.target.value)} error={errors.name_hi} maxLength={120} lang="hi" />
        <Textarea label={t('adminSubscriptions.builder.descriptionEn')} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} rows={3} maxLength={2000} />
        <Textarea
          label={t('adminSubscriptions.builder.descriptionHi')}
          value={form.description_hi}
          onChange={(e) => set('description_hi', e.target.value)}
          error={errors.description_hi}
          rows={3}
          maxLength={2000}
          lang="hi"
        />
      </FormSection>

      <FormSection id="plan-price" title={t('adminSubscriptions.builder.pricing')} description={t('adminSubscriptions.builder.pricingHelp')} columns={3}>
        <Input
          label={t('adminSubscriptions.builder.price', { currency })}
          inputMode="decimal"
          value={form.price}
          onChange={(e) => set('price', e.target.value)}
          hint={t('adminSubscriptions.builder.priceHint')}
          error={errors.price}
          required
        />
        <Input
          label={t('adminSubscriptions.builder.discountPercent')}
          inputMode="numeric"
          value={form.discount_percent}
          onChange={(e) => set('discount_percent', e.target.value)}
          error={errors.discount_percent}
        />
        <Input
          label={t('adminSubscriptions.builder.discountFixed', { currency })}
          inputMode="decimal"
          value={form.discount_fixed}
          onChange={(e) => set('discount_fixed', e.target.value)}
          hint={t('adminSubscriptions.builder.discountFixedHint')}
          error={errors.discount_fixed}
        />
        <Select label={t('adminSubscriptions.builder.duration')} value={form.duration} onChange={(e) => setForm((current) => withDuration(current, e.target.value as DurationChoice))} error={errors.duration}>
          {DURATION_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {t(`adminSubscriptions.builder.durations.${choice}`)}
            </option>
          ))}
        </Select>
        {form.duration === 'days' ? (
          <Input label={t('adminSubscriptions.builder.days')} inputMode="numeric" value={form.days} onChange={(e) => set('days', e.target.value)} hint={t('adminSubscriptions.builder.daysHint')} error={errors.days} required />
        ) : (
          <span aria-hidden className="hidden sm:block" />
        )}
        <div className="flex flex-col justify-end rounded-control bg-surface-muted p-3 text-sm" data-testid="plan-net-price" aria-live="polite">
          <span className="text-xs text-muted">{t('adminSubscriptions.builder.netPrice')}</span>
          <span className="font-semibold text-foreground">{net === null ? '—' : net === 0 ? t('adminSubscriptions.plans.free') : formatMoney(net, currency, language)}</span>
        </div>
      </FormSection>

      <FormSection id="plan-visibility" title={t('adminSubscriptions.builder.visibilityTitle')} description={t('adminSubscriptions.builder.visibilityHelp')}>
        <Select label={t('adminSubscriptions.plans.visibility')} value={form.visibility} onChange={(e) => set('visibility', e.target.value as PlanVisibility)} hint={t(`adminSubscriptions.builder.visibilityHints.${form.visibility}`)} error={errors.visibility}>
          {PLAN_VISIBILITIES.map((value) => (
            <option key={value} value={value}>
              {label('visibilities', value)}
            </option>
          ))}
        </Select>
        <Input
          label={t('adminSubscriptions.builder.sortOrder')}
          inputMode="numeric"
          value={form.sort_order}
          onChange={(e) => set('sort_order', e.target.value)}
          hint={t('adminSubscriptions.builder.sortHint')}
          error={errors.sort_order}
        />
        <Checkbox className="sm:col-span-2" label={t('adminSubscriptions.builder.recommended')} checked={form.is_recommended} onChange={(e) => set('is_recommended', e.target.checked)} />
        <Input
          label={t('adminSubscriptions.builder.promoLabel')}
          value={form.promo_label}
          onChange={(e) => set('promo_label', e.target.value)}
          hint={t('adminSubscriptions.builder.promoHint')}
          error={errors.promo_label}
          maxLength={60}
          className="sm:col-span-2"
        />
        <Input label={t('adminSubscriptions.builder.availableFrom')} type="date" value={form.available_from} onChange={(e) => set('available_from', e.target.value)} error={errors.available_from} />
        <Input
          label={t('adminSubscriptions.builder.availableUntil')}
          type="date"
          value={form.available_until}
          min={form.available_from || undefined}
          onChange={(e) => set('available_until', e.target.value)}
          hint={t('adminSubscriptions.builder.windowHint', { timezone: timeZone ?? '—' })}
          error={errors.available_until}
        />
      </FormSection>

      <FormSection id="plan-trial" title={t('adminSubscriptions.builder.trialTitle')} description={t('adminSubscriptions.builder.trialHelp')}>
        <Checkbox className="sm:col-span-2" label={t('adminSubscriptions.builder.trialEligible')} checked={form.trial_eligible} onChange={(e) => set('trial_eligible', e.target.checked)} />
        <Input
          label={t('adminSubscriptions.builder.trialDays')}
          inputMode="numeric"
          value={form.trial_days}
          disabled={!form.trial_eligible}
          onChange={(e) => set('trial_days', e.target.value)}
          hint={t('adminSubscriptions.builder.platformDefault', { value: settings.data?.trial_days ?? '—' })}
          error={errors.trial_days}
        />
        <Input
          label={t('adminSubscriptions.builder.graceDays')}
          inputMode="numeric"
          value={form.grace_days}
          onChange={(e) => set('grace_days', e.target.value)}
          hint={t('adminSubscriptions.builder.platformDefault', { value: settings.data?.grace_days ?? '—' })}
          error={errors.grace_days}
        />
        <div className="flex flex-col gap-1 sm:col-span-2" data-testid="plan-renewal-mode">
          <span className="text-sm font-medium text-foreground">{t('adminSubscriptions.builder.renewal')}</span>
          <p className="text-sm text-muted">{t('adminSubscriptions.builder.renewalManual')}</p>
        </div>
      </FormSection>

      <FormSection id="plan-entitlements" title={t('adminSubscriptions.builder.entitlements')} description={t('adminSubscriptions.builder.entitlementsHelp')} columns={1}>
        <EntitlementsEditor
          idPrefix="plan"
          features={form.features}
          featureKeys={SUBSCRIPTION_FEATURES}
          limits={form.limits}
          limitKeys={SUBSCRIPTION_LIMITS}
          errors={errors}
          onFeatures={(features) => set('features', features)}
          onLimit={(key, draft) => setForm((current) => ({ ...current, limits: { ...current.limits, [key]: draft } }))}
        />
      </FormSection>

      <FormActions sticky>
        <ButtonLink to={plan ? paths.admin.plan(plan.uuid) : paths.admin.plans} variant="ghost">
          {t('ui.cancel')}
        </ButtonLink>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {creating ? t('adminSubscriptions.builder.create') : t('adminSubscriptions.builder.save')}
        </Button>
      </FormActions>
    </form>
  )
}
