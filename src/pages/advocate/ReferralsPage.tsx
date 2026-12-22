import { ChevronRight, Handshake, Paperclip, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, CardBody, EmptyState, FilterBar, PageHeader, Pagination, Select, TabPanel, Tabs } from '@/components/ui'
import { isFeatureDisabled } from '@/features/network/format'
import { ReferralStatusBadge } from '@/features/network/components'
import { useReferrals } from '@/features/network/queries'
import { REFERRAL_STATUSES, type ReferralBox, type ReferralStatus } from '@/features/network/types'
import { QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { useListParams } from '@/features/practice/hooks'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

const KEYS = ['box', 'status'] as const

/** Advocate: referrals received from and sent to other advocates, with the counts that need attention. */
export function ReferralsPage() {
  const { t, i18n } = useTranslation()
  const { values, page, set, setPage } = useListParams(KEYS)
  const box: ReferralBox = values.box === 'sent' ? 'sent' : 'received'
  const status = (REFERRAL_STATUSES as string[]).includes(values.status) ? (values.status as ReferralStatus) : ''
  const query = useReferrals({ box, status, page })
  const data = query.data
  const label = t('referrals.tabsLabel')

  if (query.isError && isFeatureDisabled(query.error)) {
    return (
      <div className="flex flex-col gap-6" data-testid="referrals-page">
        <PageHeader title={t('referrals.title')} />
        <Card>
          <EmptyState icon={Handshake} tone="neutral" title={t('network.disabled.title')} description={t('network.disabled.description')} />
        </Card>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6" data-testid="referrals-page">
      <PageHeader
        breadcrumbs={[{ label: t('network.title'), to: paths.advocate.network() }]}
        title={t('referrals.title')}
        description={t('referrals.description')}
        actions={
          <ButtonLink to={paths.advocate.newReferral({})} icon={Send}>
            {t('referrals.new')}
          </ButtonLink>
        }
      />

      {data ? (
        <Card>
          <CardBody className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 lg:grid-cols-4" data-testid="referral-dashboard">
            <Figure label={t('referrals.dashboard.toAnswer')} value={String(data.dashboard.received_pending)} tone={data.dashboard.received_pending > 0 ? 'danger' : undefined} />
            <Figure label={t('referrals.dashboard.accepted')} value={String(data.dashboard.received_accepted)} />
            <Figure label={t('referrals.dashboard.sentWaiting')} value={String(data.dashboard.sent_pending)} />
            <Figure label={t('referrals.dashboard.completed')} value={String(data.dashboard.completed)} tone="success" />
          </CardBody>
        </Card>
      ) : null}

      <Tabs
        label={label}
        value={box}
        onChange={(value) => set('box', value === 'received' ? '' : value)}
        items={[
          { value: 'received', label: t('referrals.box.received'), count: data?.dashboard.received_total },
          { value: 'sent', label: t('referrals.box.sent'), count: data?.dashboard.sent_total },
        ]}
      />
      <TabPanel label={label} value={box} className="flex flex-col gap-4">
        <FilterBar>
          <Select label={t('referrals.statusFilter')} value={status} onChange={(event) => set('status', event.target.value)} className="lg:min-w-64">
            <option value="">{t('referrals.anyStatus')}</option>
            {REFERRAL_STATUSES.map((option) => (
              <option key={option} value={option}>
                {t(`referrals.status.${option}`)}
              </option>
            ))}
          </Select>
        </FilterBar>

        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        {data ? (
          <Card className="overflow-hidden">
            {data.items.length === 0 ? (
              <EmptyState
                icon={Handshake}
                tone="neutral"
                title={t(status ? 'referrals.noMatches' : `referrals.empty_${box}`)}
                description={status ? undefined : t(`referrals.emptyHint_${box}`)}
                action={
                  !status && box === 'sent' ? (
                    <ButtonLink to={paths.advocate.newReferral({})} icon={Send}>
                      {t('referrals.new')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y divide-border" aria-label={t(`referrals.box.${box}`)}>
                {data.items.map((referral) => {
                  const other = box === 'received' ? referral.from : referral.to
                  return (
                    <li key={referral.uuid}>
                      <Link
                        to={paths.advocate.referral(referral.uuid)}
                        className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none sm:px-6"
                        data-testid="referral-row"
                      >
                        <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium text-foreground">{referral.title}</span>
                            <ReferralStatusBadge status={referral.status} />
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {[
                              referral.reference,
                              t(box === 'received' ? 'referrals.fromName' : 'referrals.toName', { name: other.name }),
                              t(`practice.category.${referral.case_type}`),
                              referral.court,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        {referral.files_count > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs text-muted">
                            <Paperclip size={14} aria-hidden />
                            {t('referrals.filesCount', { count: referral.files_count })}
                          </span>
                        ) : null}
                        <span className="text-xs text-muted">{referral.created_at ? formatDate(referral.created_at.slice(0, 10), i18n.resolvedLanguage) : ''}</span>
                        <ChevronRight size={18} className="hidden text-muted sm:block" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        ) : null}
        {data ? (
          <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
        ) : null}
      </TabPanel>
    </div>
  )
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'success' }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cn('mt-0.5 text-lg font-semibold tabular-nums', tone === 'danger' ? 'text-danger-strong' : tone === 'success' ? 'text-success-strong' : 'text-foreground')}>{value}</p>
    </div>
  )
}
