import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Checkbox, Dialog, Input, useToast } from '@/components/ui'
import { isoDate } from '@/features/admin/business/format'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { dayOf, wholeNumber } from './form'
import { useSaveCampaign } from './queries'
import type { ReferralCampaign } from './types'

/**
 * Creates a referral campaign or changes one (name, dates, limit of rewarded referrals, active). Campaigns are never
 * deleted: one that should stop is ended or made inactive.
 */
export function CampaignDialog({ campaign, onClose }: { campaign?: ReferralCampaign; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const save = useSaveCampaign(campaign?.uuid)
  const [name, setName] = useState(campaign?.name ?? '')
  const [startsAt, setStartsAt] = useState(campaign ? dayOf(campaign.starts_at) : isoDate(new Date()))
  const [endsAt, setEndsAt] = useState(dayOf(campaign?.ends_at))
  const [max, setMax] = useState(campaign?.max_rewarded_referrals ? String(campaign.max_rewarded_referrals) : '')
  const [active, setActive] = useState(campaign?.is_active ?? true)
  const [checked, setChecked] = useState(false)
  const maxValue = max.trim() === '' ? null : wholeNumber(max, 1, 10_000_000)
  const local: Record<string, string | undefined> = {
    name: name.trim().length < 2 ? t('platformReferrals.campaigns.errors.name') : undefined,
    starts_at: !startsAt ? t('platformReferrals.campaigns.errors.start') : undefined,
    ends_at: endsAt && startsAt && endsAt <= startsAt ? t('platformReferrals.program.errors.dates') : undefined,
    max_rewarded_referrals: max.trim() !== '' && maxValue === null ? t('platformReferrals.program.errors.maxRewards') : undefined,
  }
  const invalid = Object.values(local).some(Boolean)
  const server = fieldErrors(save.error)
  const errors: Record<string, string | undefined> = { ...server, ...(checked ? Object.fromEntries(Object.entries(local).filter(([, v]) => v)) : {}) }
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (invalid) return
    save.mutate(
      { name: name.trim(), starts_at: startsAt, ends_at: endsAt || null, max_rewarded_referrals: maxValue, is_active: active },
      {
        onSuccess: (result) => {
          toast.show({ title: result.message ?? t('adminConsole.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <Dialog
      open
      title={campaign ? t('platformReferrals.campaigns.editTitle') : t('platformReferrals.campaigns.newTitle')}
      description={t('platformReferrals.campaigns.dialogHint')}
      closeLabel={t('ui.close')}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="campaign-form">
        {failure && Object.keys(server).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Input label={t('platformReferrals.campaigns.name')} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} error={errors.name} required />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('platformReferrals.campaigns.startsAt')} type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} error={errors.starts_at} required />
          <Input label={t('platformReferrals.campaigns.endsAt')} type="date" value={endsAt} min={startsAt || undefined} onChange={(e) => setEndsAt(e.target.value)} error={errors.ends_at} />
        </div>
        <Input
          label={t('platformReferrals.campaigns.max')}
          inputMode="numeric"
          value={max}
          onChange={(e) => setMax(e.target.value)}
          error={errors.max_rewarded_referrals}
          hint={t('platformReferrals.campaigns.maxHint')}
        />
        <Checkbox label={t('platformReferrals.campaigns.active')} checked={active} onChange={(e) => setActive(e.target.checked)} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {t('platformReferrals.campaigns.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
