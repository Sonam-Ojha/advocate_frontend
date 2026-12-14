import { CheckCircle2, Copy, Gift, Info, Share2, UserPlus, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  Select,
  StatCard,
  Table,
  Textarea,
  type TableColumn,
} from '@/components/ui'
import { formatDay } from '@/features/billing/format'
import { useBranding } from '@/features/branding/context'
import { paths } from '@/routes/paths'
import { copyText, REFERRAL_STATUS_TONES, REWARD_STATUS_TONES, rewardText } from './format'
import { useMyReferral, useMyReferrals, useMyRewards } from './queries'
import { REFERRAL_STATUSES, REWARD_STATUSES, type MyReferral, type MyReferralSummary, type ReferralPortal, type ReferralRewardItem } from './types'

/**
 * "Invite and earn" (Phase 17 group C): the person's own platform referral code and link, how the program works, the people
 * who registered with the code (masked names) and the person's rewards. Everything shown comes from the server; while the
 * program is closed the page says so and shows no code. Not the advocate-to-advocate case referral (network).
 */
export function InviteAndEarnPage({ portal }: { portal: ReferralPortal }) {
  const { t } = useTranslation()
  const summary = useMyReferral(portal)
  const data = summary.data
  const showHistory = data ? data.enabled || data.counts.invited > 0 || data.counts.rewards_granted > 0 : false

  return (
    <div className="flex flex-col gap-6" data-testid="invite-and-earn">
      <PageHeader
        title={t('platformReferrals.invite.title')}
        description={t('platformReferrals.invite.description')}
        breadcrumbs={[{ label: t('nav.settings'), to: paths[portal].settings }]}
      />
      {!data ? (
        <QueryStates skeleton="detail" isPending={summary.isPending} isError={summary.isError} error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <>
          {data.enabled && data.code && data.link ? <ShareCard code={data.code} link={data.link} /> : <ClosedCard />}
          {data.enabled ? <HowItWorks summary={data} /> : null}
          {showHistory ? (
            <>
              <Counts summary={data} />
              <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
                <HistoryCard portal={portal} />
                <RewardsCard portal={portal} />
              </div>
            </>
          ) : null}
          <p className="flex items-start gap-2 text-xs text-muted-strong" data-testid="no-cash-note">
            <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
            <span>{t('platformReferrals.invite.noCash')}</span>
          </p>
        </>
      )}
    </div>
  )
}

/** The program is off or outside its dates: say so plainly; no code, no figures. */
function ClosedCard() {
  const { t } = useTranslation()
  return (
    <Card data-testid="program-closed">
      <EmptyState icon={Gift} tone="accent" title={t('platformReferrals.invite.closedTitle')} description={t('platformReferrals.invite.closedDescription')} />
    </Card>
  )
}

function CopyButton({ text, label, copiedLabel, testId, variant = 'secondary' }: { text: string; label: string; copiedLabel: string; testId?: string; variant?: 'primary' | 'secondary' | 'ghost' }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const { t } = useTranslation()
  const run = async () => setState((await copyText(text)) ? 'copied' : 'failed')
  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant={variant} icon={state === 'copied' ? CheckCircle2 : Copy} onClick={() => void run()} data-testid={testId}>
        {state === 'copied' ? copiedLabel : label}
      </Button>
      {state === 'failed' ? (
        <p className="text-xs text-danger-strong" role="alert">
          {t('platformReferrals.invite.copyFailed')}
        </p>
      ) : null}
      {state === 'copied' ? (
        <span className="sr-only" role="status">
          {copiedLabel}
        </span>
      ) : null}
    </div>
  )
}

function ShareCard({ code, link }: { code: string; link: string }) {
  const { t } = useTranslation()
  const { appName } = useBranding()
  const message = appName
    ? t('platformReferrals.invite.shareMessage', { app: appName, code, link })
    : t('platformReferrals.invite.shareMessageNoApp', { code, link })
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const share = async () => {
    try {
      await navigator.share({ title: t('platformReferrals.invite.title'), text: message, url: link })
    } catch {
      // The person closed the share sheet: nothing to do.
    }
  }

  return (
    <Card role="region" aria-labelledby="invite-share-heading" data-testid="invite-share">
      <CardHeader id="invite-share-heading" title={t('platformReferrals.invite.shareTitle')} description={t('platformReferrals.invite.shareDescription')} />
      <CardBody className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
            <p className="text-xs font-medium text-muted-strong">{t('platformReferrals.invite.yourCode')}</p>
            <p className="text-2xl font-bold tracking-widest break-all text-foreground" data-testid="referral-code">
              {code}
            </p>
          </div>
          <CopyButton text={code} label={t('platformReferrals.invite.copyCode')} copiedLabel={t('platformReferrals.invite.codeCopied')} testId="copy-code" variant="ghost" />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <Input label={t('platformReferrals.invite.link')} value={link} readOnly className="min-w-0 sm:flex-1" onFocus={(e) => e.target.select()} data-testid="referral-link" />
          <div className="sm:pt-6">
            <CopyButton text={link} label={t('platformReferrals.invite.copyLink')} copiedLabel={t('platformReferrals.invite.linkCopied')} testId="copy-link" variant="primary" />
          </div>
        </div>
        <Textarea label={t('platformReferrals.invite.shareText')} value={message} readOnly rows={3} onFocus={(e) => e.target.select()} data-testid="share-text" />
        <div className="flex flex-wrap gap-2">
          <CopyButton text={message} label={t('platformReferrals.invite.copyMessage')} copiedLabel={t('platformReferrals.invite.messageCopied')} testId="copy-message" />
          {canShare ? (
            <Button type="button" variant="secondary" icon={Share2} onClick={() => void share()}>
              {t('platformReferrals.invite.share')}
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  )
}

function HowItWorks({ summary }: { summary: MyReferralSummary }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const rewards = summary.rewards
  const rule = summary.qualification?.rule ?? null
  const rows: [string, ReactNode][] = [
    [t('platformReferrals.invite.youGet'), rewards?.referrer ? rewardText(t, rewards.referrer, lang) : t('platformReferrals.invite.noReward')],
    [t('platformReferrals.invite.theyGet'), rewards?.referee ? rewardText(t, rewards.referee, lang) : t('platformReferrals.invite.noReward')],
  ]
  return (
    <Card role="region" aria-labelledby="invite-how-heading" data-testid="invite-how">
      <CardHeader id="invite-how-heading" title={t('platformReferrals.invite.howTitle')} />
      <CardBody className="flex flex-col gap-4">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="rounded-control border border-border bg-background p-3">
              <dt className="text-xs font-medium text-muted-strong">{label}</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {rule ? (
          <p className="text-sm text-muted-strong" data-testid="qualification">
            {rule === 'first_payment'
              ? t('platformReferrals.invite.ruleFirstPayment')
              : t('platformReferrals.invite.rulePhoneCases', { count: summary.qualification?.min_cases ?? 0 })}
          </p>
        ) : null}
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-strong">
          <li>{t('platformReferrals.invite.ruleExpiry')}</li>
          <li>{t('platformReferrals.invite.ruleFair')}</li>
          {summary.ends_at ? <li>{t('platformReferrals.invite.endsOn', { date: formatDay(summary.ends_at, lang) })}</li> : null}
        </ul>
      </CardBody>
    </Card>
  )
}

function Counts({ summary }: { summary: MyReferralSummary }) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" data-testid="invite-counts">
      <StatCard icon={UserPlus} label={t('platformReferrals.invite.invited')} value={summary.counts.invited} />
      <StatCard icon={Users} tone="accent" label={t('platformReferrals.invite.qualified')} value={summary.counts.qualified} />
      <StatCard icon={Gift} tone="success" label={t('platformReferrals.invite.rewardsGranted')} value={summary.counts.rewards_granted} />
    </div>
  )
}

function HistoryCard({ portal }: { portal: ReferralPortal }) {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const list = useMyReferrals(portal, { status, page })
  const columns: TableColumn<MyReferral>[] = [
    { key: 'name', header: t('platformReferrals.invite.person'), cell: (row) => <span className="font-medium text-foreground">{row.referee}</span> },
    {
      key: 'status',
      header: t('platformReferrals.invite.status'),
      cell: (row) => <Badge tone={REFERRAL_STATUS_TONES[row.status]}>{t(`platformReferrals.statuses.${row.status}`)}</Badge>,
    },
    {
      key: 'date',
      header: t('platformReferrals.invite.joined'),
      hideBelow: 'sm',
      className: 'whitespace-nowrap',
      cell: (row) => <span className="text-muted-strong">{formatDay(row.registered_at, i18n.resolvedLanguage) || '—'}</span>,
    },
  ]
  return (
    <section aria-labelledby="invite-history-heading" className="flex min-w-0 flex-col gap-3" data-testid="invite-history">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="invite-history-heading" className="min-w-0 basis-full text-lg font-semibold text-foreground sm:flex-1 sm:basis-auto">
          {t('platformReferrals.invite.historyTitle')}
        </h2>
        <Select
          label={t('platformReferrals.invite.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('platformReferrals.allStatuses')}</option>
          {REFERRAL_STATUSES.filter((s) => s !== 'rejected').map((value) => (
            <option key={value} value={value}>
              {t(`platformReferrals.statuses.${value}`)}
            </option>
          ))}
        </Select>
      </div>
      {list.data ? (
        <Table<MyReferral>
          caption={t('platformReferrals.invite.historyTitle')}
          columns={columns}
          rows={list.data.items}
          rowKey={(row) => row.uuid}
          empty={{ icon: UserPlus, title: t('platformReferrals.invite.historyEmpty'), description: t('platformReferrals.invite.historyEmptyHint') }}
          footer={
            <Pagination page={list.data.pagination.page} lastPage={list.data.pagination.last_page} total={list.data.pagination.total} perPage={list.data.pagination.per_page} onChange={setPage} />
          }
        />
      ) : (
        <QueryStates skeleton="table" isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
      )}
      <p className="text-xs text-muted">{t('platformReferrals.invite.privacyNote')}</p>
    </section>
  )
}

function RewardsCard({ portal }: { portal: ReferralPortal }) {
  const { t } = useTranslation()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const list = useMyRewards(portal, { status, page })
  return (
    <section aria-labelledby="invite-rewards-heading" className="flex min-w-0 flex-col gap-3" data-testid="invite-rewards">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="invite-rewards-heading" className="min-w-0 basis-full text-lg font-semibold text-foreground sm:flex-1 sm:basis-auto">
          {t('platformReferrals.invite.rewardsTitle')}
        </h2>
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
      </div>
      {list.data ? (
        <Card>
          {list.data.items.length === 0 ? (
            <EmptyState icon={Gift} title={t('platformReferrals.invite.rewardsEmpty')} description={t('platformReferrals.invite.rewardsEmptyHint')} />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {list.data.items.map((reward) => (
                <RewardRow key={reward.uuid} reward={reward} portal={portal} />
              ))}
            </ul>
          )}
          <div className="px-4 pb-3">
            <Pagination page={list.data.pagination.page} lastPage={list.data.pagination.last_page} total={list.data.pagination.total} perPage={list.data.pagination.per_page} onChange={setPage} />
          </div>
        </Card>
      ) : (
        <QueryStates skeleton="list" isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
      )}
    </section>
  )
}

function RewardRow({ reward, portal }: { reward: ReferralRewardItem; portal: ReferralPortal }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <li className="flex flex-col gap-2 p-4" data-testid={`reward-${reward.uuid}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
          <p className="text-sm font-semibold break-words text-foreground">{rewardText(t, reward, lang)}</p>
          <p className="text-xs text-muted-strong">{t(`platformReferrals.beneficiary.${reward.beneficiary}`)}</p>
        </div>
        <Badge tone={REWARD_STATUS_TONES[reward.status]}>{t(`platformReferrals.rewardStatuses.${reward.status}`)}</Badge>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-strong">
        {reward.granted_at ? <span>{t('platformReferrals.invite.grantedOn', { date: formatDay(reward.granted_at, lang) })}</span> : null}
        {reward.expires_at && (reward.status === 'pending' || reward.status === 'granted') ? (
          <span>{t('platformReferrals.invite.expiresOn', { date: formatDay(reward.expires_at, lang) })}</span>
        ) : null}
        {reward.status === 'expired' && reward.expires_at ? <span>{t('platformReferrals.invite.expiredOn', { date: formatDay(reward.expires_at, lang) })}</span> : null}
        {reward.revoked_at ? <span>{t('platformReferrals.invite.revokedOn', { date: formatDay(reward.revoked_at, lang) })}</span> : null}
      </div>
      {reward.status === 'pending' && reward.pending_reason ? (
        <p className="text-xs text-warning-strong">{t(`platformReferrals.pendingReasons.${reward.pending_reason}`, { defaultValue: t('platformReferrals.pendingReasons.other') })}</p>
      ) : null}
      {reward.coupon_code ? (
        <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-background p-3" data-testid="coupon-code">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
            <p className="text-xs text-muted-strong">{t('platformReferrals.invite.couponCode')}</p>
            <p className="font-semibold tracking-wider break-all text-foreground">{reward.coupon_code}</p>
          </div>
          <CopyButton text={reward.coupon_code} label={t('platformReferrals.invite.copyCoupon')} copiedLabel={t('platformReferrals.invite.couponCopied')} variant="ghost" />
          {portal === 'advocate' ? (
            <ButtonLink to={paths.advocate.subscription('plans')} variant="ghost" size="sm">
              {t('platformReferrals.invite.useCoupon')}
            </ButtonLink>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
