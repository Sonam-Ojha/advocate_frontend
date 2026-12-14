import { CalendarRange, Gift, PencilLine, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, CardBody, CardHeader, PageHeader, QueryStates, Table, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { FigureList } from '@/features/admin/business/components'
import { formatCount } from '@/features/admin/business/format'
import { CampaignDialog } from '@/features/admin/referrals/CampaignDialog'
import { useReferralCampaigns, useReferralSettings } from '@/features/admin/referrals/queries'
import { ReferralSettingsForm } from '@/features/admin/referrals/SettingsForm'
import type { ReferralCampaign, ReferralProgramSettings } from '@/features/admin/referrals/types'
import { formatDay } from '@/features/billing/format'
import { rewardText } from '@/features/referrals/format'

/**
 * Super Admin: the platform referral program (Phase 17 group C, docs/REFERRAL_AND_REWARDS.md) — whether it is open, the
 * rewards for both sides, the qualification rule, expiry, limits and dates, and the campaigns. `referrals.view` /
 * `referrals.edit` (saving the settings asks for the password again). Non-cash rewards only.
 */
export function ReferralProgramPage() {
  const { t } = useTranslation()
  const settings = useReferralSettings()
  return (
    <div className="flex flex-col gap-6" data-testid="referral-program">
      <PageHeader title={t('platformReferrals.program.title')} description={t('platformReferrals.program.description')} />
      {!settings.data ? (
        <QueryStates skeleton="form" isPending={settings.isPending} isError={settings.isError} error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <>
          <StatusCard settings={settings.data} />
          <ReferralSettingsForm key={settings.data.updated_at ?? 'new'} settings={settings.data} />
          <CampaignsSection />
        </>
      )}
    </div>
  )
}

function StatusCard({ settings }: { settings: ReferralProgramSettings }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const state = settings.open ? 'open' : settings.enabled ? 'outsideDates' : 'off'
  const reward = (type: ReferralProgramSettings['referrer_reward_type'], value: number) =>
    type
      ? rewardText(t, { type, value, discount_type: settings.coupon_discount_type, feature_key: settings.reward_feature_key }, lang)
      : t('platformReferrals.program.noReward')
  return (
    <Card role="region" aria-labelledby="referral-status-heading" data-testid="referral-status">
      <CardHeader
        id="referral-status-heading"
        title={t('platformReferrals.program.statusTitle')}
        action={
          <Badge tone={state === 'open' ? 'success' : state === 'outsideDates' ? 'warning' : 'neutral'} icon={Gift} data-testid="program-state">
            {t(`platformReferrals.program.states.${state}`)}
          </Badge>
        }
      />
      <CardBody>
        <FigureList
          items={[
            [t('platformReferrals.program.referrerGets'), reward(settings.referrer_reward_type, settings.referrer_reward_value)],
            [t('platformReferrals.program.refereeGets'), reward(settings.referee_reward_type, settings.referee_reward_value)],
            [t('platformReferrals.program.rule'), t(`platformReferrals.rules.${settings.qualification_rule}`)],
            [
              t('platformReferrals.program.dates'),
              settings.starts_at || settings.ends_at
                ? t('platformReferrals.program.dateRange', {
                    from: settings.starts_at ? formatDay(settings.starts_at, lang) : '—',
                    to: settings.ends_at ? formatDay(settings.ends_at, lang) : t('platformReferrals.program.noEnd'),
                  })
                : t('platformReferrals.program.noDates'),
            ],
            [t('platformReferrals.program.updated'), settings.updated_at ? formatDay(settings.updated_at, lang) : '—'],
          ]}
        />
      </CardBody>
    </Card>
  )
}

function CampaignsSection() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const { can } = useAdminAccess()
  const editable = can('referrals.edit')
  const campaigns = useReferralCampaigns()
  const [dialog, setDialog] = useState<{ campaign?: ReferralCampaign } | null>(null)
  const columns: TableColumn<ReferralCampaign>[] = [
    {
      key: 'name',
      header: t('platformReferrals.campaigns.name'),
      cell: (row) => (
        <div className="flex min-w-32 flex-col items-start gap-1">
          <span className="font-medium break-words text-foreground">{row.name}</span>
          <Badge tone={row.running ? 'success' : row.is_active ? 'warning' : 'neutral'}>
            {t(`platformReferrals.campaigns.states.${row.running ? 'running' : row.is_active ? 'scheduled' : 'inactive'}`)}
          </Badge>
        </div>
      ),
    },
    {
      key: 'dates',
      header: t('platformReferrals.program.dates'),
      hideBelow: 'sm',
      cell: (row) => (
        <span className="text-muted-strong">
          {t('platformReferrals.program.dateRange', { from: formatDay(row.starts_at, lang), to: row.ends_at ? formatDay(row.ends_at, lang) : t('platformReferrals.program.noEnd') })}
        </span>
      ),
    },
    {
      key: 'limit',
      header: t('platformReferrals.campaigns.limit'),
      align: 'right',
      hideBelow: 'md',
      cell: (row) => (row.max_rewarded_referrals === null ? t('platformReferrals.campaigns.noLimit') : formatCount(row.max_rewarded_referrals, lang)),
    },
    {
      key: 'registrations',
      header: t('platformReferrals.analytics.registrations'),
      align: 'right',
      cell: (row) => formatCount(row.counts?.registrations ?? 0, lang),
    },
    {
      key: 'qualified',
      header: t('platformReferrals.analytics.qualified'),
      align: 'right',
      hideBelow: 'sm',
      cell: (row) => formatCount(row.counts?.qualified ?? 0, lang),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminBusiness.actions')}</span>,
      align: 'right',
      cell: (row) =>
        editable ? (
          <Button size="sm" variant="ghost" icon={PencilLine} aria-label={t('platformReferrals.campaigns.editFor', { name: row.name })} onClick={() => setDialog({ campaign: row })}>
            {t('platformReferrals.campaigns.edit')}
          </Button>
        ) : null,
    },
  ]
  return (
    <section aria-labelledby="referral-campaigns-heading" className="flex min-w-0 flex-col gap-3" data-testid="referral-campaigns">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
          <h2 id="referral-campaigns-heading" className="text-lg font-semibold text-foreground">
            {t('platformReferrals.campaigns.title')}
          </h2>
          <p className="text-sm text-muted-strong">{t('platformReferrals.campaigns.description')}</p>
        </div>
        {editable ? (
          <Button icon={Plus} onClick={() => setDialog({})} data-testid="new-campaign">
            {t('platformReferrals.campaigns.new')}
          </Button>
        ) : null}
      </div>
      {campaigns.data ? (
        <Table<ReferralCampaign>
          caption={t('platformReferrals.campaigns.title')}
          columns={columns}
          rows={campaigns.data.items}
          rowKey={(row) => row.uuid}
          empty={{ icon: CalendarRange, title: t('platformReferrals.campaigns.empty'), description: t('platformReferrals.campaigns.emptyHint') }}
        />
      ) : (
        <QueryStates skeleton="table" isPending={campaigns.isPending} isError={campaigns.isError} error={campaigns.error} onRetry={() => void campaigns.refetch()} />
      )}
      {dialog ? <CampaignDialog campaign={dialog.campaign} onClose={() => setDialog(null)} /> : null}
    </section>
  )
}
