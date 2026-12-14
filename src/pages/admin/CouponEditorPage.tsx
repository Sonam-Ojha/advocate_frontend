import { Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Button, ButtonLink, Checkbox, FormActions, FormSection, Input, PageHeader, PermissionDenied, QueryStates, SegmentedControl, Select, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { couponFormFrom, couponPayload, emptyCouponForm, validateCouponForm, type CouponField, type CouponForm } from '@/features/admin/coupons/couponForm'
import { useCoupon, useCouponPlans, useSaveCoupon } from '@/features/admin/coupons/queries'
import { PURCHASE_TYPES, type AdminCoupon, type CouponType, type PurchaseType } from '@/features/admin/coupons/types'
import { AccountPicker } from '@/features/admin/platform/AccountPicker'
import type { PickedAccount } from '@/features/admin/platform/types'
import { useSubscriptionSettings } from '@/features/admin/subscriptions/queries'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { planName } from '@/features/billing/admin/names'
import { paths } from '@/routes/paths'

/** Super Admin coupon form (Phase 17 D10): `/admin/coupons/new` and `/admin/coupons/:uuid/edit`. `coupons.edit`. */
export function CouponEditorPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const coupon = useCoupon(uuid)
  const plans = useCouponPlans()
  const settings = useSubscriptionSettings(can('billing.view'))

  if (!can('coupons.edit')) return <PermissionDenied backTo={paths.admin.coupons} backLabel={t('adminPayments.coupons.back')} />
  if (!plans.ready || (can('billing.view') && settings.isPending)) return <QueryStates skeleton="form" isPending isError={false} />
  if (uuid === '') return <CouponBuilder coupon={null} timeZone={settings.data?.timezone} />
  if (!coupon.data) {
    return <QueryStates skeleton="form" isPending={coupon.isPending} isError={coupon.isError} error={coupon.error} onRetry={() => void coupon.refetch()} backTo={paths.admin.coupons} />
  }
  return <CouponBuilder key={coupon.data.uuid} coupon={coupon.data} timeZone={settings.data?.timezone} />
}

/** API field names → form fields (server messages under the right input). */
const SERVER_FIELDS: Record<string, CouponField> = {
  min_amount_minor: 'min_amount',
  max_discount_minor: 'max_discount',
  starts_at: 'starts_on',
  ends_at: 'ends_on',
}

function CouponBuilder({ coupon, timeZone }: { coupon: AdminCoupon | null; timeZone?: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const { plans, available: plansAvailable } = useCouponPlans()
  const codeToUuid = Object.fromEntries(plans.map((plan) => [plan.code, plan.uuid]))
  const [initial] = useState<CouponForm | null>(() => (coupon ? couponFormFrom(coupon, codeToUuid, timeZone) : null))
  const [form, setForm] = useState<CouponForm>(() => initial ?? emptyCouponForm())
  const [account, setAccount] = useState<PickedAccount | null>(() =>
    coupon?.user ? { uuid: coupon.user.uuid, name: coupon.user.name, type: 'advocate', subtitle: [coupon.user.email, coupon.user.phone].filter(Boolean).join(' · ') || null } : null,
  )
  const [checked, setChecked] = useState(false)
  const save = useSaveCoupon(coupon?.uuid)
  const creating = coupon === null
  const local = validateCouponForm(form, creating)
  const server = Object.fromEntries(Object.entries(fieldErrors(save.error)).map(([field, message]) => [SERVER_FIELDS[field] ?? field.replace(/\..*$/, ''), message]))
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const set = <K extends keyof CouponForm>(key: K, value: CouponForm[K]) => setForm((current) => ({ ...current, [key]: value }))
  const error = (field: CouponField) => (checked && local[field] ? t(`adminPayments.coupons.errors.${local[field]}`) : undefined) ?? server[field]
  // A coupon's plans can be changed only when the plan list can be read (otherwise they are left as they are).
  const visiblePlans = plans.filter((plan) => plan.status !== 'archived' || form.plans.includes(plan.uuid))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (Object.keys(local).length > 0) return
    save.mutate(couponPayload({ ...form, user: account?.uuid ?? null }, initial, { plans: plansAvailable }), {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminPayments.saved'), tone: 'success' })
        navigate(paths.admin.coupon(result.data.uuid))
      },
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="coupon-form">
      <PageHeader
        title={creating ? t('adminPayments.coupons.newTitle') : t('adminPayments.coupons.editTitle', { code: coupon.code })}
        description={t('adminPayments.coupons.formHelp')}
        breadcrumbs={[{ label: t('adminPayments.coupons.title'), to: paths.admin.coupons }]}
      />
      {failure && Object.keys(server).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <FormSection id="coupon-basics" title={t('adminPayments.coupons.basics')}>
        <Input
          label={t('adminPayments.coupons.code')}
          value={form.code}
          maxLength={40}
          disabled={!creating}
          onChange={(e) => set('code', e.target.value.toUpperCase())}
          hint={creating ? t('adminPayments.coupons.codeHint') : t('adminPayments.coupons.codeLocked')}
          error={error('code')}
          required
        />
        <Input label={t('adminPayments.coupons.name')} value={form.name} maxLength={120} onChange={(e) => set('name', e.target.value)} hint={t('adminPayments.coupons.nameHint')} error={error('name')} required />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">{t('adminPayments.coupons.type')}</span>
          <SegmentedControl<CouponType>
            label={t('adminPayments.coupons.type')}
            value={form.type}
            onChange={(type) => set('type', type)}
            options={[
              { value: 'percent', label: t('adminPayments.coupons.types.percent') },
              { value: 'fixed', label: t('adminPayments.coupons.types.fixed') },
            ]}
          />
        </div>
        <Input
          label={form.type === 'percent' ? t('adminPayments.coupons.percentValue') : t('adminPayments.coupons.amountValue')}
          inputMode={form.type === 'percent' ? 'numeric' : 'decimal'}
          value={form.value}
          onChange={(e) => set('value', e.target.value)}
          hint={form.type === 'percent' ? t('adminPayments.coupons.percentHint') : t('adminPayments.coupons.amountHint')}
          error={error('value')}
          required
        />
        {creating ? <Checkbox label={t('adminPayments.coupons.activeNow')} checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} /> : null}
      </FormSection>

      <FormSection id="coupon-who" title={t('adminPayments.coupons.whoTitle')} description={t('adminPayments.coupons.whoHelp')}>
        <Select
          label={t('adminPayments.coupons.purchaseType')}
          value={form.purchase_type}
          onChange={(e) => set('purchase_type', e.target.value as PurchaseType)}
          hint={t(`adminPayments.coupons.purchaseHints.${form.purchase_type}`)}
          error={error('purchase_type')}
        >
          {PURCHASE_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`adminPayments.coupons.purchaseTypes.${value}`)}
            </option>
          ))}
        </Select>
        <AccountPicker label={t('adminPayments.coupons.user')} value={account} onChange={setAccount} only="advocate" error={error('user')} testId="coupon-user" />
        <fieldset className="flex min-w-0 flex-col gap-2 sm:col-span-2" data-testid="coupon-plans">
          <legend className="mb-1 text-sm font-medium text-foreground">{t('adminPayments.coupons.plans')}</legend>
          {!plansAvailable ? (
            <p className="text-sm text-muted">{t('adminPayments.coupons.plansUnavailable')}</p>
          ) : visiblePlans.length === 0 ? (
            <p className="text-sm text-muted">{t('adminPayments.coupons.noPlans')}</p>
          ) : (
            <>
              <p className="text-xs text-muted">{t('adminPayments.coupons.plansHint')}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {visiblePlans.map((plan) => (
                  <Checkbox
                    key={plan.uuid}
                    label={planName(plan, i18n.resolvedLanguage)}
                    checked={form.plans.includes(plan.uuid)}
                    onChange={(e) => set('plans', e.target.checked ? [...form.plans, plan.uuid] : form.plans.filter((value) => value !== plan.uuid))}
                  />
                ))}
              </div>
            </>
          )}
          {error('plans') ? <p className="text-xs text-danger-strong">{error('plans')}</p> : null}
        </fieldset>
      </FormSection>

      <FormSection id="coupon-limits" title={t('adminPayments.coupons.limitsTitle')} description={t('adminPayments.coupons.limitsHelp')}>
        <Input label={t('adminPayments.coupons.minAmount')} inputMode="decimal" value={form.min_amount} onChange={(e) => set('min_amount', e.target.value)} hint={t('adminPayments.coupons.optionalRupees')} error={error('min_amount')} />
        <Input
          label={t('adminPayments.coupons.maxDiscount')}
          inputMode="decimal"
          value={form.max_discount}
          onChange={(e) => set('max_discount', e.target.value)}
          hint={t('adminPayments.coupons.maxDiscountHint')}
          error={error('max_discount')}
        />
        <Input label={t('adminPayments.coupons.maxRedemptions')} inputMode="numeric" value={form.max_redemptions} onChange={(e) => set('max_redemptions', e.target.value)} hint={t('adminPayments.coupons.limitHint')} error={error('max_redemptions')} />
        <Input label={t('adminPayments.coupons.maxPerUser')} inputMode="numeric" value={form.max_per_user} onChange={(e) => set('max_per_user', e.target.value)} hint={t('adminPayments.coupons.limitHint')} error={error('max_per_user')} />
        <Input label={t('adminPayments.coupons.startsOn')} type="date" value={form.starts_on} max={form.ends_on || undefined} onChange={(e) => set('starts_on', e.target.value)} hint={t('adminPayments.coupons.startsHint')} error={error('starts_on')} />
        <Input label={t('adminPayments.coupons.endsOn')} type="date" value={form.ends_on} min={form.starts_on || undefined} onChange={(e) => set('ends_on', e.target.value)} hint={t('adminPayments.coupons.endsHint')} error={error('ends_on')} />
      </FormSection>

      <FormActions sticky>
        <ButtonLink to={coupon ? paths.admin.coupon(coupon.uuid) : paths.admin.coupons} variant="secondary">
          {t('ui.cancel')}
        </ButtonLink>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {creating ? t('adminPayments.coupons.create') : t('adminPayments.coupons.save')}
        </Button>
      </FormActions>
    </form>
  )
}
