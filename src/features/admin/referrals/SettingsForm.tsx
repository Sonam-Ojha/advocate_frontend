import { Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Checkbox, FormActions, FormSection, Input, Select, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { FEATURE_KEYS } from '@/features/auth/featureAccess'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { REWARD_TYPES } from '@/features/referrals/types'
import { COUPON_CURRENCY } from '@/features/referrals/format'
import { dayOf, isMoneyValue, parseRewardValue, valueInput, wholeNumber } from './form'
import { useSaveReferralSettings } from './queries'
import { QUALIFICATION_RULES, REFEREE_ROLES, type CouponDiscountType, type QualificationRule, type RefereeRole, type ReferralProgramSettings, type ReferralSettingsInput, type RewardType } from './types'

type Side = 'referrer' | 'referee'

/**
 * The referral program settings (`PUT /admin/referrals/settings`, `referrals.edit` + a fresh password, asked for by the API
 * client). Values are typed as whole days / requests / percent, or rupees for a fixed coupon (sent in paise). Rewards are
 * non-cash only.
 */
export function ReferralSettingsForm({ settings }: { settings: ReferralProgramSettings }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const save = useSaveReferralSettings()
  const editable = can('referrals.edit')
  const options = settings.options
  const rewardTypes = options?.reward_types ?? [...REWARD_TYPES]
  const rules = options?.qualification_rules ?? QUALIFICATION_RULES
  const roles = options?.roles ?? [...REFEREE_ROLES]

  const [enabled, setEnabled] = useState(settings.enabled)
  const [discount, setDiscount] = useState<CouponDiscountType>(settings.coupon_discount_type)
  const [types, setTypes] = useState<Record<Side, RewardType | ''>>({ referrer: settings.referrer_reward_type ?? '', referee: settings.referee_reward_type ?? '' })
  const [values, setValues] = useState<Record<Side, string>>({
    referrer: valueInput(settings.referrer_reward_type, settings.referrer_reward_value, settings.coupon_discount_type),
    referee: valueInput(settings.referee_reward_type, settings.referee_reward_value, settings.coupon_discount_type),
  })
  const [featureKey, setFeatureKey] = useState(settings.reward_feature_key ?? '')
  const [rule, setRule] = useState<QualificationRule>(settings.qualification_rule)
  const [minCases, setMinCases] = useState(String(settings.qualification_min_cases))
  const [eligible, setEligible] = useState<RefereeRole[]>(settings.eligible_referee_roles)
  const [expiry, setExpiry] = useState(String(settings.reward_expiry_days))
  const [maxRewards, setMaxRewards] = useState(settings.max_rewards_per_referrer === null ? '' : String(settings.max_rewards_per_referrer))
  const [startsAt, setStartsAt] = useState(dayOf(settings.starts_at))
  const [endsAt, setEndsAt] = useState(dayOf(settings.ends_at))
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)

  const usesCoupon = types.referrer === 'discount_coupon' || types.referee === 'discount_coupon'
  const usesFeature = types.referrer === 'feature_access' || types.referee === 'feature_access'
  const parsed = { referrer: parseRewardValue(types.referrer, values.referrer, discount), referee: parseRewardValue(types.referee, values.referee, discount) }
  const minCasesValue = rule === 'verified_phone_and_cases' ? wholeNumber(minCases, 0, 1000) : 0
  const expiryValue = wholeNumber(expiry, 1, 3650)
  const maxValue = maxRewards.trim() === '' ? null : wholeNumber(maxRewards, 1, 100000)
  const local: Record<string, string | undefined> = {
    referrer_reward_value: parsed.referrer.error ? t(`platformReferrals.program.errors.${parsed.referrer.error}`) : undefined,
    referee_reward_value: parsed.referee.error ? t(`platformReferrals.program.errors.${parsed.referee.error}`) : undefined,
    reward_feature_key: usesFeature && !featureKey ? t('platformReferrals.program.errors.featureRequired') : undefined,
    qualification_min_cases: minCasesValue === null ? t('platformReferrals.program.errors.minCases') : undefined,
    eligible_referee_roles: eligible.length === 0 ? t('platformReferrals.program.errors.roles') : undefined,
    reward_expiry_days: expiryValue === null ? t('platformReferrals.program.errors.expiry') : undefined,
    max_rewards_per_referrer: maxRewards.trim() !== '' && maxValue === null ? t('platformReferrals.program.errors.maxRewards') : undefined,
    ends_at: startsAt && endsAt && endsAt <= startsAt ? t('platformReferrals.program.errors.dates') : undefined,
  }
  const localErrors = Object.fromEntries(Object.entries(local).filter(([, message]) => message !== undefined)) as Record<string, string>
  const server = fieldErrors(save.error)
  const errors: Record<string, string | undefined> = { ...server, ...(checked ? localErrors : {}) }
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))

  const setType = (side: Side, value: string) => setTypes((current) => ({ ...current, [side]: value as RewardType | '' }))
  const setValue = (side: Side, value: string) => setValues((current) => ({ ...current, [side]: value }))
  const toggleRole = (role: RefereeRole, on: boolean) => setEligible((current) => (on ? [...new Set([...current, role])] : current.filter((r) => r !== role)))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (Object.keys(localErrors).length > 0 || expiryValue === null || minCasesValue === null) return
    const input: ReferralSettingsInput = {
      enabled,
      referrer_reward_type: types.referrer || null,
      referrer_reward_value: types.referrer ? parsed.referrer.value : null,
      referee_reward_type: types.referee || null,
      referee_reward_value: types.referee ? parsed.referee.value : null,
      reward_feature_key: usesFeature ? featureKey : null,
      coupon_discount_type: discount,
      qualification_rule: rule,
      qualification_min_cases: minCasesValue,
      eligible_referee_roles: eligible,
      reward_expiry_days: expiryValue,
      max_rewards_per_referrer: maxValue,
      starts_at: startsAt || null,
      ends_at: endsAt || null,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    }
    save.mutate(input, {
      onSuccess: (result) => {
        setReason('')
        setChecked(false)
        toast.show({ title: result.message ?? t('adminConsole.saved'), tone: 'success' })
      },
    })
  }

  const valueLabel = (side: Side) => {
    const type = types[side]
    if (!type) return t('platformReferrals.program.value')
    if (isMoneyValue(type, discount)) return t('platformReferrals.program.valueUnits.fixed', { currency: COUPON_CURRENCY })
    return t(`platformReferrals.program.valueUnits.${type === 'discount_coupon' ? 'percent' : type}`)
  }

  const rewardFields = (side: Side) => (
    <>
      <Select label={t(`platformReferrals.program.${side}Type`)} value={types[side]} disabled={!editable} onChange={(e) => setType(side, e.target.value)} error={errors[`${side}_reward_type`]}>
        <option value="">{t('platformReferrals.program.noReward')}</option>
        {rewardTypes.map((type) => (
          <option key={type} value={type}>
            {t(`platformReferrals.rewardTypes.${type}`)}
          </option>
        ))}
      </Select>
      <Input
        label={valueLabel(side)}
        inputMode={isMoneyValue(types[side], discount) ? 'decimal' : 'numeric'}
        value={values[side]}
        disabled={!editable || !types[side]}
        onChange={(e) => setValue(side, e.target.value)}
        error={errors[`${side}_reward_value`]}
        data-testid={`${side}-value`}
      />
    </>
  )

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="referral-settings-form">
      {failure && Object.keys(server).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {!editable ? <Alert tone="info">{t('platformReferrals.program.readOnly')}</Alert> : null}

      <FormSection id="referral-program-availability" title={t('platformReferrals.program.availabilityTitle')} description={t('platformReferrals.program.availabilityHelp')}>
        <div className="sm:col-span-2">
          <Checkbox label={t('platformReferrals.program.enabled')} checked={enabled} disabled={!editable} onChange={(e) => setEnabled(e.target.checked)} />
        </div>
        <Input label={t('platformReferrals.program.startsAt')} type="date" value={startsAt} disabled={!editable} max={endsAt || undefined} onChange={(e) => setStartsAt(e.target.value)} error={errors.starts_at} hint={t('platformReferrals.program.datesHint')} />
        <Input label={t('platformReferrals.program.endsAt')} type="date" value={endsAt} disabled={!editable} min={startsAt || undefined} onChange={(e) => setEndsAt(e.target.value)} error={errors.ends_at} />
      </FormSection>

      <FormSection id="referral-program-rewards" title={t('platformReferrals.program.rewardsTitle')} description={t('platformReferrals.program.rewardsHelp')}>
        {rewardFields('referrer')}
        {rewardFields('referee')}
        {usesCoupon ? (
          <Select label={t('platformReferrals.program.discountType')} value={discount} disabled={!editable} onChange={(e) => setDiscount(e.target.value as CouponDiscountType)} error={errors.coupon_discount_type}>
            {(options?.coupon_discount_types ?? ['percent', 'fixed']).map((value) => (
              <option key={value} value={value}>
                {t(`platformReferrals.program.discountTypes.${value}`)}
              </option>
            ))}
          </Select>
        ) : null}
        {usesFeature ? (
          <Select label={t('platformReferrals.program.featureKey')} value={featureKey} disabled={!editable} onChange={(e) => setFeatureKey(e.target.value)} error={errors.reward_feature_key}>
            <option value="">{t('platformReferrals.program.chooseFeature')}</option>
            {FEATURE_KEYS.map((key) => (
              <option key={key} value={key}>
                {t(`featureAccess.features.${key}`)}
              </option>
            ))}
          </Select>
        ) : null}
        <Input
          label={t('platformReferrals.program.expiryDays')}
          inputMode="numeric"
          value={expiry}
          disabled={!editable}
          onChange={(e) => setExpiry(e.target.value)}
          error={errors.reward_expiry_days}
          hint={t('platformReferrals.program.expiryHint')}
        />
        <Input
          label={t('platformReferrals.program.maxRewards')}
          inputMode="numeric"
          value={maxRewards}
          disabled={!editable}
          onChange={(e) => setMaxRewards(e.target.value)}
          error={errors.max_rewards_per_referrer}
          hint={t('platformReferrals.program.maxRewardsHint')}
        />
        <div className="sm:col-span-2" data-testid="no-cash-rewards">
          <Alert tone="info">
            {t('platformReferrals.program.noCash')}
          </Alert>
        </div>
      </FormSection>

      <FormSection id="referral-program-qualification" title={t('platformReferrals.program.qualificationTitle')} description={t('platformReferrals.program.qualificationHelp')}>
        <Select
          label={t('platformReferrals.program.rule')}
          value={rule}
          disabled={!editable}
          onChange={(e) => setRule(e.target.value as QualificationRule)}
          error={errors.qualification_rule}
          hint={t(`platformReferrals.program.ruleHints.${rule}`)}
        >
          {rules.map((value) => (
            <option key={value} value={value}>
              {t(`platformReferrals.rules.${value}`)}
            </option>
          ))}
        </Select>
        {rule === 'verified_phone_and_cases' ? (
          <Input
            label={t('platformReferrals.program.minCases')}
            inputMode="numeric"
            value={minCases}
            disabled={!editable}
            onChange={(e) => setMinCases(e.target.value)}
            error={errors.qualification_min_cases}
            hint={t('platformReferrals.program.minCasesHint')}
          />
        ) : null}
        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <legend className="mb-1 text-sm font-medium text-foreground">{t('platformReferrals.program.eligibleRoles')}</legend>
          <div className="flex flex-wrap gap-4">
            {roles.map((role) => (
              <Checkbox key={role} label={t(`platformReferrals.roles.${role}`)} checked={eligible.includes(role)} disabled={!editable} onChange={(e) => toggleRole(role, e.target.checked)} />
            ))}
          </div>
          {errors.eligible_referee_roles ? <p className="text-xs font-medium text-danger-strong">{errors.eligible_referee_roles}</p> : null}
        </fieldset>
      </FormSection>

      {editable ? (
        <>
          <Textarea label={t('platformReferrals.program.reason')} value={reason} maxLength={1000} rows={2} onChange={(e) => setReason(e.target.value)} error={errors.reason} hint={t('platformReferrals.program.reasonHint')} />
          <FormActions note={t('platformReferrals.program.reauthNote')}>
            <Button type="submit" icon={Save} loading={save.isPending} data-testid="save-referral-settings">
              {t('platformReferrals.program.save')}
            </Button>
          </FormActions>
        </>
      ) : null}
    </form>
  )
}
