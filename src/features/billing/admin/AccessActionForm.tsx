import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, FormActions, Input, SegmentedControl, Select, Textarea } from '@/components/ui'
import { useEntitlementPlans } from '@/features/admin/subscriptions/queries'
import { fieldErrors } from '@/features/auth/formErrors'
import { useAdminPlans, type SubscriberAction } from '@/features/billing/adminQueries'
import { planName } from '@/features/billing/admin/names'
import type { AdminComplimentary } from '@/features/billing/adminTypes'
import { formatDay } from '@/features/billing/format'
import { requestError } from '@/features/tasks/errors'

/** Phase 17 D5: the entitlement choice of complimentary access: '' = default (grant: every feature; change / reactivate: keep). */
const ALL_FEATURES = '__all'

/** The six access changes of one advocate (Phase 11). */
export type AccessPanel = 'activate' | 'extend' | 'grant' | 'changeComplimentary' | 'revoke' | 'reactivate'

/** The fields of a complimentary access row the form reads (a subscriber's history item or a Phase 16 list row). */
export type ComplimentaryRef = Pick<AdminComplimentary, 'uuid' | 'type' | 'expires_at'>

interface ActionFormProps {
  panel: AccessPanel
  /** The access the advocate has now (for a change of its expiry). */
  current: ComplimentaryRef | null
  /** The revoked access being given back. */
  revoked: ComplimentaryRef | null
  error: unknown
  pending: boolean
  onCancel: () => void
  onSubmit: (action: SubscriberAction) => void
}

/**
 * One form for the six access changes; a reason is always required. Used by the subscriber page and (Phase 16) the
 * complimentary access list.
 */
export function AccessActionForm({ panel, current, revoked, error, pending, onCancel, onSubmit }: ActionFormProps) {
  const { t, i18n } = useTranslation()
  const plans = useAdminPlans(panel === 'activate')
  const language = i18n.resolvedLanguage
  const [plan, setPlan] = useState('')
  const [date, setDate] = useState('')
  const [type, setType] = useState<'lifetime' | 'temporary'>(
    panel === 'changeComplimentary' ? 'temporary' : panel === 'reactivate' ? (revoked?.type ?? 'lifetime') : 'lifetime',
  )
  const [reason, setReason] = useState('')
  const [entitlement, setEntitlement] = useState('')
  const errors = fieldErrors(error)
  const message = requestError(error, t)
  const complimentary = panel === 'grant' || panel === 'changeComplimentary' || panel === 'reactivate'
  const entitlementPlans = useEntitlementPlans(complimentary)
  // Grant: "every feature" is the default (no `plan` sent). Change / reactivate: no `plan` keeps what the access has.
  const planField: { plan?: string | null } = entitlement === '' ? {} : { plan: entitlement === ALL_FEATURES ? null : entitlement }
  // Lifetime access can only be given an end date here: "lifetime" again would change nothing.
  const chooseType = complimentary && !(panel === 'changeComplimentary' && current?.type === 'lifetime')
  const needsDate = panel === 'extend' || (complimentary && type === 'temporary')
  const today = new Date().toISOString().slice(0, 10)
  // Temporary access that was revoked before its date comes back with that date unless another is chosen.
  const keepsDate = panel === 'reactivate' && revoked?.type === 'temporary' && revoked.expires_at !== null && new Date(revoked.expires_at) > new Date()
  const dateHint =
    panel === 'activate'
      ? t('adminBilling.actions.endsHint')
      : keepsDate
        ? t('adminBilling.actions.keepDateHint', { date: formatDay(revoked?.expires_at, language) })
        : panel === 'changeComplimentary' && current?.expires_at
          ? t('adminBilling.actions.currentDateHint', { date: formatDay(current.expires_at, language) })
          : t('adminBilling.actions.dateHint')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const text = reason.trim()
    if (panel === 'activate') onSubmit({ kind: 'activate', plan, ...(date ? { ends_at: date } : {}), reason: text })
    else if (panel === 'extend') onSubmit({ kind: 'extend', ends_at: date, reason: text })
    else if (panel === 'revoke') onSubmit({ kind: 'revoke', reason: text })
    else if (panel === 'reactivate') onSubmit({ kind: 'reactivate', access: revoked?.uuid ?? '', type, ...(type === 'temporary' && date ? { expires_at: date } : {}), reason: text, ...planField })
    else onSubmit({ kind: panel, type, ...(type === 'temporary' ? { expires_at: date } : {}), reason: text, ...planField })
  }

  return (
    <Card role="region" aria-labelledby="subscriber-action-heading">
      <CardHeader id="subscriber-action-heading" title={t(`adminBilling.actions.${panel}.title`)} description={t(`adminBilling.actions.${panel}.description`)} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-4" data-testid={`subscriber-action-${panel}`}>
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          {panel === 'activate' ? (
            <Select label={t('billing.overview.plan')} value={plan} onChange={(e) => setPlan(e.target.value)} error={errors.plan}>
              <option value="">{t('adminBilling.actions.choosePlan')}</option>
              {(plans.data?.plans ?? []).map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {planName(item, language)} · {t(`billing.cycles.${item.billing_cycle}`)}
                  {item.is_active ? '' : ` (${t('adminBilling.plans.inactive')})`}
                </option>
              ))}
            </Select>
          ) : null}
          {chooseType ? (
            <SegmentedControl
              label={t('adminBilling.complimentary.type')}
              value={type}
              onChange={setType}
              options={[
                { value: 'lifetime', label: t('adminBilling.complimentary.lifetime') },
                { value: 'temporary', label: t('adminBilling.complimentary.temporary') },
              ]}
              // Short labels and never wider than the card: the long ones stuck out of it on a phone.
              className="max-w-full self-start"
            />
          ) : null}
          {panel === 'activate' || needsDate ? (
            <Input
              label={panel === 'activate' ? t('adminBilling.actions.endsOptional') : complimentary ? t('adminBilling.complimentary.expires') : t('adminBilling.actions.newEnd')}
              type="date"
              min={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              hint={dateHint}
              error={errors.ends_at ?? errors.expires_at}
              className="sm:max-w-xs"
            />
          ) : null}
          {complimentary ? (
            <Select
              label={t('adminSubscriptions.complimentary.entitlements')}
              value={entitlement}
              onChange={(e) => setEntitlement(e.target.value)}
              hint={t(entitlementPlans.available ? 'adminSubscriptions.complimentary.hint' : 'adminSubscriptions.complimentary.noPlans')}
              error={errors.plan}
              className="sm:max-w-md"
            >
              <option value="">{t(panel === 'grant' ? 'adminSubscriptions.complimentary.allFeatures' : 'adminSubscriptions.complimentary.keep')}</option>
              {panel === 'grant' ? null : <option value={ALL_FEATURES}>{t('adminSubscriptions.complimentary.allFeatures')}</option>}
              {entitlementPlans.plans.map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {t('adminSubscriptions.complimentary.planOption', { plan: planName(item, language) })}
                </option>
              ))}
            </Select>
          ) : null}
          <Textarea label={t('adminBilling.actions.reason')} value={reason} rows={3} onChange={(e) => setReason(e.target.value)} hint={t('adminBilling.actions.reasonHint')} error={errors.reason} />
          <FormActions>
            <Button type="button" variant="ghost" onClick={onCancel}>
              {t('practice.cancel')}
            </Button>
            <Button type="submit" variant={panel === 'revoke' ? 'danger' : 'primary'} loading={pending}>
              {t(`adminBilling.actions.${panel}.submit`)}
            </Button>
          </FormActions>
        </form>
      </CardBody>
    </Card>
  )
}
