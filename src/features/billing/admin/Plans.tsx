import { Pencil, Plus, Save, Tag } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, FormActions, Input, SectionHeader, Select, Textarea, useToast } from '@/components/ui'
import { inputNumber, inputText, numberInput } from '@/features/ai/adminForm'
import { fieldErrors } from '@/features/auth/formErrors'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { useAdminPlans, useSaveAdminPlan, useSetAdminPlanActive } from '../adminQueries'
import type { AdminBillingPlan, AdminPlanOptions } from '../adminTypes'
import { formatMoney } from '../format'
import { planName } from './names'
import type { BillingCycle, PlanFeature, PlanLimit } from '../types'

/** Super Admin: subscription plans — create, edit, activate and deactivate. Nothing is pre-filled by the product. */
export function AdminPlans() {
  const { t, i18n } = useTranslation()
  const plans = useAdminPlans()
  const setActive = useSetAdminPlanActive()
  const [editing, setEditing] = useState<AdminBillingPlan | 'new' | null>(null)
  const toast = useToast()
  const setNotice = (message: string | null) => {
    if (message) toast.show({ title: message, tone: 'success' })
  }
  const language = i18n.resolvedLanguage
  const error = requestError(setActive.error, t)

  if (!plans.data) return <QueryState skeleton="cards" isPending={plans.isPending} isError={plans.isError} error={plans.error} onRetry={() => void plans.refetch()} />
  const { options } = plans.data

  if (editing) {
    return (
      <PlanForm
        key={editing === 'new' ? 'new' : editing.uuid}
        plan={editing === 'new' ? null : editing}
        options={options}
        onClose={(message) => {
          setEditing(null)
          setNotice(message ?? null)
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4" data-testid="billing-plans">
      <SectionHeader
        title={t('adminBilling.tabs.plans')}
        description={t('adminBilling.plans.description')}
        action={
          <Button icon={Plus} onClick={() => setEditing('new')}>
            {t('adminBilling.plans.add')}
          </Button>
        }
      />
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      {plans.data.plans.length === 0 ? (
        <Card>
          <EmptyState icon={Tag} title={t('adminBilling.plans.emptyTitle')} description={t('adminBilling.plans.empty')} />
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2" data-testid="admin-plan-list">
          {plans.data.plans.map((plan) => (
            <li key={plan.uuid}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{planName(plan, language)}</p>
                    <p className="text-xs text-muted">
                      {plan.code} · {t(`billing.cycles.${plan.billing_cycle}`)} · {t('billing.plans.months', { count: plan.duration_months })}
                    </p>
                  </div>
                  <Badge tone={plan.is_active ? 'success' : 'neutral'}>{plan.is_active ? t('adminBilling.plans.active') : t('adminBilling.plans.inactive')}</Badge>
                </div>
                <p className="text-sm text-foreground">
                  <span className="text-lg font-semibold">{formatMoney(plan.payable_minor, plan.currency, language)}</span>
                  {plan.discount_percent > 0 ? (
                    <span className="text-muted">
                      {' '}
                      · {t('adminBilling.plans.listPrice', { amount: formatMoney(plan.price_minor, plan.currency, language) })} · {t('billing.plans.discount', { percent: plan.discount_percent })}
                    </span>
                  ) : null}
                </p>
                <p className="text-sm text-muted">
                  {plan.features.length > 0 ? plan.features.map((feature) => t(`billing.features.${feature}`)).join(', ') : t('adminBilling.plans.noFeatures')}
                </p>
                <p className="text-xs text-muted">
                  {options.limits
                    .map((limit) => `${t(`billing.limits.${limit}`)}: ${plan.limits[limit] ?? t('billing.limits.unlimited')}`)
                    .join(' · ')}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  <span className="mr-auto text-xs text-muted">{t('adminBilling.plans.subscribers', { count: plan.subscribers })}</span>
                  <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(plan)} aria-label={t('adminBilling.plans.editNamed', { plan: planName(plan, language) })}>
                    {t('adminBilling.plans.edit')}
                  </Button>
                  {plan.is_active ? (
                    <ConfirmAction
                      label={t('adminBilling.plans.deactivate')}
                      question={t('adminBilling.plans.deactivateQuestion', { plan: planName(plan, language) })}
                      confirmLabel={t('adminBilling.plans.deactivate')}
                      pending={setActive.isPending}
                      onConfirm={() => setActive.mutate({ uuid: plan.uuid, active: false }, { onSuccess: (result) => setNotice(result.message ?? null) })}
                    />
                  ) : (
                    <Button
                      size="sm"
                      loading={setActive.isPending && setActive.variables?.uuid === plan.uuid}
                      onClick={() => setActive.mutate({ uuid: plan.uuid, active: true }, { onSuccess: (result) => setNotice(result.message ?? null) })}
                    >
                      {t('adminBilling.plans.activate')}
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Rupees typed by the admin ↔ minor units sent to the API. */
const toMinor = (value: string): number => Math.round(Number(value.trim() === '' ? NaN : value) * 100)

function PlanForm({ plan, options, onClose }: { plan: AdminBillingPlan | null; options: AdminPlanOptions; onClose: (message?: string) => void }) {
  const { t } = useTranslation()
  const save = useSaveAdminPlan(plan?.uuid)
  const [code, setCode] = useState(plan?.code ?? '')
  const [name, setName] = useState(plan?.name ?? '')
  const [nameHi, setNameHi] = useState(plan?.name_hi ?? '')
  const [description, setDescription] = useState(plan?.description ?? '')
  const [descriptionHi, setDescriptionHi] = useState(plan?.description_hi ?? '')
  const [cycle, setCycle] = useState<BillingCycle>(plan?.billing_cycle ?? 'monthly')
  const [months, setMonths] = useState(numberInput(plan?.duration_months))
  const [price, setPrice] = useState(plan ? String(plan.price_minor / 100) : '')
  const [discount, setDiscount] = useState(String(plan?.discount_percent ?? 0))
  const [features, setFeatures] = useState<PlanFeature[]>(plan?.features ?? [])
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(options.limits.map((limit) => [limit, numberInput(plan?.limits[limit])])))
  const [sortOrder, setSortOrder] = useState(String(plan?.sort_order ?? 0))
  const errors = fieldErrors(save.error)
  const message = requestError(save.error, t)
  const cycleMonths = options.billing_cycles.find((item) => item.key === cycle)?.months

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        ...(plan ? {} : { code: code.trim() }),
        name: name.trim(),
        name_hi: inputText(nameHi),
        description: inputText(description),
        description_hi: inputText(descriptionHi),
        billing_cycle: cycle,
        duration_months: inputNumber(months),
        price_minor: toMinor(price),
        discount_percent: Number(discount || 0),
        features,
        limits: Object.fromEntries(options.limits.map((limit) => [limit, inputNumber(limits[limit] ?? '')])) as Record<PlanLimit, number | null>,
        sort_order: Number(sortOrder || 0),
      },
      { onSuccess: (result) => onClose(result.message ?? undefined) },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="plan-form">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="plan-basics-heading">
          <CardHeader id="plan-basics-heading" title={plan ? t('adminBilling.plans.editTitle', { plan: plan.name }) : t('adminBilling.plans.addTitle')} />
          <CardBody className="flex flex-col gap-4">
            <Input
              label={t('adminBilling.plans.code')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={plan !== null}
              hint={plan ? t('adminBilling.plans.codeFixed') : t('adminBilling.plans.codeHint')}
              error={errors.code}
              autoCapitalize="none"
              spellCheck={false}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label={t('adminBilling.plans.name')} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
              <Input label={t('adminBilling.plans.nameHi')} value={nameHi} onChange={(e) => setNameHi(e.target.value)} error={errors.name_hi} lang="hi" />
            </div>
            <Textarea label={t('adminBilling.plans.descriptionField')} value={description} rows={2} onChange={(e) => setDescription(e.target.value)} error={errors.description} />
            <Textarea
              label={t('adminBilling.plans.descriptionHi')}
              value={descriptionHi}
              rows={2}
              onChange={(e) => setDescriptionHi(e.target.value)}
              error={errors.description_hi}
              lang="hi"
            />
          </CardBody>
        </Card>

        <div className="flex flex-col gap-6">
          <Card role="region" aria-labelledby="plan-price-heading">
            <CardHeader id="plan-price-heading" title={t('adminBilling.plans.pricing')} />
            <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select label={t('adminBilling.plans.cycle')} value={cycle} onChange={(e) => setCycle(e.target.value as BillingCycle)} error={errors.billing_cycle}>
                {options.billing_cycles.map((item) => (
                  <option key={item.key} value={item.key}>
                    {t(`billing.cycles.${item.key}`)}
                  </option>
                ))}
              </Select>
              <Input
                label={t('adminBilling.plans.duration')}
                type="number"
                min={1}
                max={60}
                value={months}
                placeholder={cycleMonths ? String(cycleMonths) : undefined}
                onChange={(e) => setMonths(e.target.value)}
                hint={t('adminBilling.plans.durationHint')}
                error={errors.duration_months}
              />
              <Input
                label={t('adminBilling.plans.price', { currency: options.currency })}
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                error={errors.price_minor}
              />
              <Input
                label={t('adminBilling.plans.discountField')}
                type="number"
                min={0}
                max={99}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                error={errors.discount_percent}
              />
              <Input
                label={t('adminBilling.plans.sortOrder')}
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                hint={t('adminBilling.plans.sortHint')}
                error={errors.sort_order}
              />
            </CardBody>
          </Card>

          <Card role="region" aria-labelledby="plan-features-heading">
            <CardHeader id="plan-features-heading" title={t('adminBilling.plans.featuresTitle')} description={t('adminBilling.plans.featuresDescription')} />
            <CardBody className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">{t('adminBilling.plans.featuresTitle')}</legend>
                {options.features.map((feature) => (
                  <Checkbox
                    key={feature}
                    label={t(`billing.features.${feature}`)}
                    checked={features.includes(feature)}
                    onChange={(e) => setFeatures((current) => (e.target.checked ? [...current, feature] : current.filter((item) => item !== feature)))}
                  />
                ))}
                {errors.features ? <p className="text-xs font-medium text-danger-strong">{errors.features}</p> : null}
              </fieldset>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {options.limits.map((limit) => (
                  <Input
                    key={limit}
                    label={t(`billing.limits.${limit}`)}
                    type="number"
                    min={0}
                    value={limits[limit] ?? ''}
                    placeholder={t('billing.limits.unlimited')}
                    onChange={(e) => setLimits((current) => ({ ...current, [limit]: e.target.value }))}
                    error={errors[`limits.${limit}`] ?? undefined}
                  />
                ))}
              </div>
              <p className="text-xs text-muted">{t('adminBilling.plans.limitsHint')}</p>
            </CardBody>
          </Card>
        </div>
      </div>
      <FormActions sticky>
        <Button type="button" variant="ghost" onClick={() => onClose()}>
          {t('practice.cancel')}
        </Button>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {t('adminBilling.plans.save')}
        </Button>
      </FormActions>
    </form>
  )
}
