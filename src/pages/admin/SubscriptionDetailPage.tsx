import { CalendarPlus, PauseCircle, PlayCircle, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, QueryStates } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AdminActionDialog, Facts } from '@/features/admin/people/components'
import { EventsTimeline, SubscriptionStatusBadge } from '@/features/admin/subscriptions/components'
import { todayIn, useSubscriptionLabel } from '@/features/admin/subscriptions/format'
import { useSubscriptionDetail, useSubscriptionSettings } from '@/features/admin/subscriptions/queries'
import type { AdminSubscriptionDetail } from '@/features/admin/subscriptions/types'
import { formatDay } from '@/features/billing/format'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

type Action = 'suspend' | 'unsuspend' | 'extendTrial' | null

/**
 * Super Admin: one subscription (Phase 17 D6, D7) — the account, its computed access, the period, a scheduled change,
 * cancellation at the period end and the status history. Suspend (re-authentication) / restore and trial extension
 * always need a reason. Account-level data only.
 */
export function SubscriptionDetailPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const detail = useSubscriptionDetail(uuid)
  const settings = useSubscriptionSettings(can('billing.view'))
  const label = useSubscriptionLabel()
  const [action, setAction] = useState<Action>(null)
  const language = i18n.resolvedLanguage

  if (!detail.data) {
    return (
      <QueryStates skeleton="detail" isPending={detail.isPending} isError={detail.isError} error={detail.error} onRetry={() => void detail.refetch()} backTo={paths.admin.subscriptionsActive} />
    )
  }
  const data: AdminSubscriptionDetail = detail.data
  const { subscription, user, access, scheduled_change: scheduled } = data
  const suspended = subscription.status === 'suspended'
  // A trial (running or ended) can be extended; a paid period never is (the server refuses `not_a_trial`).
  const trial = subscription.source === 'trial' && (subscription.status === 'trial' || subscription.status === 'expired')
  const editable = can('subscriptions.edit')
  const today = todayIn(settings.data?.timezone)

  const period: [string, ReactNode][] = [
    [t('adminSubscriptions.table.status'), <SubscriptionStatusBadge key="status" status={subscription.status} />],
    [t('adminSubscriptions.lists.source'), label('sources', subscription.source)],
    [t('adminSubscriptions.table.plan'), subscription.plan?.name ?? t('adminSubscriptions.noPlan')],
    [t('adminSubscriptions.detail.version'), subscription.plan_version ? t('adminSubscriptions.versionShort', { version: subscription.plan_version.version }) : ''],
    [t('adminSubscriptions.detail.started'), formatDay(subscription.started_at, language)],
    [t('adminSubscriptions.detail.periodStart'), formatDay(subscription.current_period_start, language)],
    [t('adminSubscriptions.table.ends'), formatDay(subscription.ends_at, language)],
    [t('adminSubscriptions.detail.trialStarted'), formatDay(subscription.trial_started_at, language)],
    [t('adminSubscriptions.detail.suspendedAt'), formatDateTime(subscription.suspended_at, language)],
    [t('adminSubscriptions.detail.statusChanged'), formatDateTime(subscription.status_changed_at, language)],
  ]
  const accessFacts: [string, ReactNode][] = access
    ? [
        [t('adminSubscriptions.detail.accessStatus'), t(`adminSubscriptions.accessStatuses.${access.status}`, { defaultValue: access.status })],
        [t('adminSubscriptions.detail.mode'), t(`adminSubscriptions.modes.${access.mode}`)],
        [t('adminSubscriptions.detail.enforced'), t(access.enforced ? 'adminSubscriptions.yes' : 'adminSubscriptions.enforcementOff')],
        [t('adminSubscriptions.detail.accessEnds'), formatDay(access.ends_at, language)],
        [t('adminSubscriptions.detail.graceEnds'), formatDay(access.grace_ends_at, language)],
        [t('adminSubscriptions.detail.features'), t('adminSubscriptions.versions.featureCount', { count: access.features.length })],
      ]
    : []

  return (
    <div className="flex flex-col gap-6" data-testid="subscription-detail">
      <PageHeader
        title={user?.name ?? t('adminSubscriptions.accountGone')}
        description={[user?.email, user?.phone].filter(Boolean).join(' · ')}
        breadcrumbs={[{ label: t('adminSubscriptions.lists.active.title'), to: paths.admin.subscriptionsActive }]}
        meta={<SubscriptionStatusBadge status={subscription.status} />}
        actions={
          <div className="flex flex-wrap gap-2" data-testid="subscription-actions">
            {user && can('billing.view') ? (
              <ButtonLink to={paths.admin.billingSubscriber(user.uuid)} variant="secondary" icon={UserRound}>
                {t('adminSubscriptions.detail.openSubscriber')}
              </ButtonLink>
            ) : null}
            {editable && trial ? (
              <Button variant="secondary" icon={CalendarPlus} onClick={() => setAction('extendTrial')}>
                {t('adminSubscriptions.detail.extendTrial')}
              </Button>
            ) : null}
            {editable && suspended ? (
              <Button icon={PlayCircle} onClick={() => setAction('unsuspend')}>
                {t('adminSubscriptions.detail.unsuspend')}
              </Button>
            ) : null}
            {editable && !suspended ? (
              <Button variant="danger" icon={PauseCircle} onClick={() => setAction('suspend')}>
                {t('adminSubscriptions.detail.suspend')}
              </Button>
            ) : null}
          </div>
        }
      />

      {suspended ? <Alert tone="warning">{t('adminSubscriptions.detail.suspendedNotice')}</Alert> : null}
      {subscription.cancel_at_period_end ? (
        <Alert tone="info" title={t('adminSubscriptions.cancelAtPeriodEnd')}>
          <span data-testid="subscription-cancel-notice">
            {t('adminSubscriptions.detail.cancelNotice', { date: formatDay(subscription.ends_at, language), requested: formatDay(subscription.cancel_requested_at, language) })}
          </span>
        </Alert>
      ) : null}
      {scheduled ? (
        <Alert tone="info" title={t('adminSubscriptions.changeScheduled')}>
          <span data-testid="subscription-scheduled-change">
            {t('adminSubscriptions.detail.scheduledNotice', {
              plan: scheduled.plan?.name ?? t('adminSubscriptions.noPlan'),
              version: scheduled.version,
              date: formatDay(scheduled.at, language),
            })}
          </span>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="subscription-period-heading">
          <CardHeader id="subscription-period-heading" title={t('adminSubscriptions.detail.period')} />
          <CardBody>
            <Facts items={period} testId="subscription-facts" />
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="subscription-access-heading">
          <CardHeader id="subscription-access-heading" title={t('adminSubscriptions.detail.access')} description={t('adminSubscriptions.detail.accessHelp')} />
          <CardBody className="flex flex-col gap-3">
            {access ? <Facts items={accessFacts} testId="subscription-access" /> : <p className="text-sm text-muted">{t('adminSubscriptions.detail.noAccess')}</p>}
            {access?.complimentary ? <Badge tone="accent">{t('adminSubscriptions.detail.complimentaryFirst')}</Badge> : null}
          </CardBody>
        </Card>
      </div>

      <Card role="region" aria-labelledby="subscription-events-heading">
        <CardHeader id="subscription-events-heading" title={t('adminSubscriptions.detail.events')} description={t('adminSubscriptions.detail.eventsHelp')} />
        <CardBody>
          <EventsTimeline events={data.events} />
        </CardBody>
      </Card>

      {action === 'suspend' ? (
        <AdminActionDialog
          title={t('adminSubscriptions.detail.suspendTitle', { name: user?.name ?? '' })}
          description={t('adminSubscriptions.detail.suspendHelp')}
          path={`/admin/subscriptions/${subscription.uuid}/suspend`}
          fields={[{ name: 'reason', label: t('adminSubscriptions.reason'), required: true, minLength: 3, maxLength: 500, hint: t('adminSubscriptions.reasonHint') }]}
          confirmLabel={t('adminSubscriptions.detail.suspend')}
          danger
          onClose={() => setAction(null)}
        />
      ) : null}
      {action === 'unsuspend' ? (
        <AdminActionDialog
          title={t('adminSubscriptions.detail.unsuspendTitle', { name: user?.name ?? '' })}
          description={t('adminSubscriptions.detail.unsuspendHelp')}
          path={`/admin/subscriptions/${subscription.uuid}/unsuspend`}
          fields={[{ name: 'reason', label: t('adminSubscriptions.reason'), required: true, minLength: 3, maxLength: 500, hint: t('adminSubscriptions.reasonHint') }]}
          confirmLabel={t('adminSubscriptions.detail.unsuspend')}
          onClose={() => setAction(null)}
        />
      ) : null}
      {action === 'extendTrial' ? (
        <AdminActionDialog
          title={t('adminSubscriptions.detail.extendTitle', { name: user?.name ?? '' })}
          description={t('adminSubscriptions.detail.extendHelp', { date: formatDay(subscription.ends_at, language) || '—' })}
          path={`/admin/subscriptions/${subscription.uuid}/trial/extend`}
          fields={[
            { name: 'ends_at', label: t('adminSubscriptions.detail.newEnd'), type: 'date', required: true, min: today },
            { name: 'reason', label: t('adminSubscriptions.reason'), required: true, minLength: 3, maxLength: 500, hint: t('adminSubscriptions.reasonHint') },
          ]}
          confirmLabel={t('adminSubscriptions.detail.extendTrial')}
          onClose={() => setAction(null)}
        />
      ) : null}
    </div>
  )
}
