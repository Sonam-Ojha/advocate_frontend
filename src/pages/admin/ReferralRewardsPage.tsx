import { Ban, Gift } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, FilterBar, PageHeader, Pagination, QueryStates, Select, Table, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AdminActionDialog } from '@/features/admin/people/components'
import { useAdminRewards } from '@/features/admin/referrals/queries'
import type { AdminReward } from '@/features/admin/referrals/types'
import { formatDay } from '@/features/billing/format'
import { REWARD_STATUS_TONES, rewardText } from '@/features/referrals/format'
import { REWARD_STATUSES, REWARD_TYPES } from '@/features/referrals/types'

/**
 * Super Admin: referral rewards (Phase 17 group C). Values are never edited; a pending or granted reward can be revoked with
 * a reason (`referrals.edit` + a fresh password). Revoking takes back what it can (AI requests, feature access, an unused
 * coupon); extra subscription days already added are kept and the list says so.
 */
export function ReferralRewardsPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [revoking, setRevoking] = useState<AdminReward | null>(null)
  const list = useAdminRewards({ status, type, page })
  const editable = can('referrals.edit')

  return (
    <div className="flex flex-col gap-6" data-testid="referral-rewards">
      <PageHeader title={t('platformReferrals.rewards.title')} description={t('platformReferrals.rewards.description')} />
      <FilterBar label={t('adminBusiness.filters.label')}>
        <Select
          label={t('platformReferrals.invite.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('platformReferrals.allStatuses')}</option>
          {REWARD_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`platformReferrals.rewardStatuses.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t('platformReferrals.rewards.type')}
          value={type}
          onChange={(e) => {
            setType(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('platformReferrals.rewards.allTypes')}</option>
          {REWARD_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`platformReferrals.rewardTypes.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>

      {list.data ? (
        <RewardTable
          rows={list.data.items}
          editable={editable}
          onRevoke={setRevoking}
          footer={
            <Pagination page={list.data.pagination.page} lastPage={list.data.pagination.last_page} total={list.data.pagination.total} perPage={list.data.pagination.per_page} onChange={setPage} />
          }
        />
      ) : (
        <QueryStates skeleton="table" isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
      )}

      {revoking ? (
        <AdminActionDialog
          title={t('platformReferrals.rewards.revokeTitle')}
          description={t('platformReferrals.rewards.revokeHint', { reward: rewardText(t, revoking, i18n.resolvedLanguage), name: revoking.user?.name ?? '—' })}
          notice={
            revoking.status === 'granted' && revoking.type === 'extra_days' ? (
              <Alert tone="warning">{t('platformReferrals.rewards.daysKept')}</Alert>
            ) : revoking.status === 'granted' ? (
              <Alert tone="info">{t('platformReferrals.rewards.takenBack')}</Alert>
            ) : (
              <Alert tone="info">{t('platformReferrals.rewards.pendingRevoke')}</Alert>
            )
          }
          path={`/admin/referrals/rewards/${revoking.uuid}/revoke`}
          fields={[{ name: 'reason', label: t('adminConsole.reason'), type: 'textarea', required: true, minLength: 3, maxLength: 1000 }]}
          confirmLabel={t('platformReferrals.rewards.revoke')}
          danger
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </div>
  )
}

function RewardTable({ rows, editable, onRevoke, footer }: { rows: AdminReward[]; editable: boolean; onRevoke: (reward: AdminReward) => void; footer: ReactNode }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const columns: TableColumn<AdminReward>[] = [
    {
      key: 'person',
      header: t('platformReferrals.rewards.person'),
      cell: (row) => (
        <span className="flex flex-col">
          <span className="text-foreground">{row.user?.name ?? '—'}</span>
          <span className="text-xs text-muted">{t(`platformReferrals.beneficiary.${row.beneficiary}`)}</span>
        </span>
      ),
    },
    {
      key: 'reward',
      header: t('platformReferrals.rewards.reward'),
      cell: (row) => (
        <div className="flex max-w-xs min-w-32 flex-col gap-1">
          <span className="font-medium break-words text-foreground">{rewardText(t, row, lang)}</span>
          {row.status === 'pending' && row.pending_reason ? (
            <span className="text-xs text-warning-strong">{t(`platformReferrals.pendingReasons.${row.pending_reason}`, { defaultValue: t('platformReferrals.pendingReasons.other') })}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: t('platformReferrals.invite.status'),
      cell: (row) => (
        <div className="flex min-w-28 flex-col items-start gap-1">
          <Badge tone={REWARD_STATUS_TONES[row.status]}>{t(`platformReferrals.rewardStatuses.${row.status}`)}</Badge>
          {row.status === 'revoked' && row.benefit_reversed === false ? (
            <Badge tone="warning" data-testid={`benefit-kept-${row.uuid}`}>
              {t('platformReferrals.rewards.benefitKept')}
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: 'dates',
      header: t('platformReferrals.rewards.dates'),
      hideBelow: 'md',
      cell: (row) => (
        <div className="flex flex-col text-xs text-muted-strong">
          {row.granted_at ? <span>{t('platformReferrals.invite.grantedOn', { date: formatDay(row.granted_at, lang) })}</span> : null}
          {row.expires_at ? <span>{t('platformReferrals.rewards.expires', { date: formatDay(row.expires_at, lang) })}</span> : null}
          {row.revoked_at ? <span>{t('platformReferrals.invite.revokedOn', { date: formatDay(row.revoked_at, lang) })}</span> : null}
        </div>
      ),
    },
    {
      key: 'revoke',
      header: t('platformReferrals.rewards.revokeReason'),
      hideBelow: 'lg',
      cell: (row) => <span className="block max-w-xs text-xs break-words text-muted-strong">{row.revoke_reason ?? '—'}</span>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminBusiness.actions')}</span>,
      align: 'right',
      cell: (row) =>
        editable && (row.status === 'pending' || row.status === 'granted') ? (
          <Button size="sm" variant="ghost" icon={Ban} aria-label={t('platformReferrals.rewards.revokeFor', { name: row.user?.name ?? '—' })} onClick={() => onRevoke(row)}>
            {t('platformReferrals.rewards.revoke')}
          </Button>
        ) : null,
    },
  ]
  return (
    <Table<AdminReward>
      caption={t('platformReferrals.rewards.title')}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.uuid}
      empty={{ icon: Gift, title: t('platformReferrals.rewards.empty'), description: t('platformReferrals.rewards.emptyHint') }}
      footer={footer}
    />
  )
}
