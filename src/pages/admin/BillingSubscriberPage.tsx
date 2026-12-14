import { ArrowLeft, CalendarClock, CalendarPlus, Gift, RotateCcw, ShieldOff, Zap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, useToast } from '@/components/ui'
import { AccessActionForm as ActionForm, type AccessPanel as Panel } from '@/features/billing/admin/AccessActionForm'
import { AuditEntries } from '@/features/billing/admin/Lists'
import { useAdminSubscriber, useSubscriberAction, type SubscriberAction } from '@/features/billing/adminQueries'
import type { AdminComplimentary, AdminSubscriberDetail } from '@/features/billing/adminTypes'
import { formatDay, formatMoney } from '@/features/billing/format'
import { PaymentStatusBadge } from '@/features/billing/History'
import { AccessBadge } from '@/features/billing/StatusPanel'
import { DetailList, QueryState } from '@/features/practice/components'
import { paths } from '@/routes/paths'

/**
 * Super Admin: one advocate's access (Phase 11) — manual activation and
 * extension of the subscription, complimentary access (grant lifetime or
 * temporary, set another expiry, revoke, reactivate what was revoked), its
 * history, the advocate's payments and audit entries. Every change needs a
 * reason and applies from the advocate's next request.
 * Account-level data only: nothing from the advocate's practice.
 */
export function BillingSubscriberPage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const subscriber = useAdminSubscriber(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-billing-subscriber">
      <PageHeader
        title={subscriber.data?.user.name ?? t('adminBilling.subscriber.title')}
        description={subscriber.data ? [subscriber.data.user.phone, subscriber.data.user.email].filter(Boolean).join(' · ') : undefined}
        breadcrumbs={[
          { label: t('nav.dashboard'), to: paths.admin.root },
          { label: t('nav.billing'), to: paths.admin.billing() },
          { label: t('adminBilling.tabs.subscribers'), to: paths.admin.billing('subscribers') },
        ]}
        actions={
          <ButtonLink to={paths.admin.billing('subscribers')} variant="ghost" icon={ArrowLeft}>
            {t('adminBilling.subscriber.back')}
          </ButtonLink>
        }
      />
      {!subscriber.data ? (
        <QueryState skeleton="detail" isPending={subscriber.isPending} isError={subscriber.isError} error={subscriber.error} onRetry={() => void subscriber.refetch()} />
      ) : (
        <Detail uuid={uuid} data={subscriber.data} />
      )}
    </div>
  )
}

function Detail({ uuid, data }: { uuid: string; data: AdminSubscriberDetail }) {
  const { t, i18n } = useTranslation()
  const action = useSubscriberAction(uuid)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [revoked, setRevoked] = useState<AdminComplimentary | null>(null)
  const toast = useToast()
  const language = i18n.resolvedLanguage
  const access = data.access
  const current = data.complimentary.find((item) => item.current) ?? null

  const open = (next: Panel, item: AdminComplimentary | null = null) => {
    action.reset()
    setRevoked(item)
    setPanel(next)
  }
  const run = (input: SubscriberAction) =>
    action.mutate(input, {
      onSuccess: (result) => {
        setPanel(null)
        if (result.message) toast.show({ title: result.message, tone: 'success' })
      },
    })

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="subscriber-access-heading">
          <CardHeader id="subscriber-access-heading" title={t('adminBilling.subscriber.access')} action={access ? <AccessBadge access={access} /> : null} />
          <CardBody className="flex flex-col gap-4">
            <DetailList
              items={[
                { label: t('adminBilling.subscriber.account'), value: data.user.status ? t(`adminBilling.subscriber.accountStatus.${data.user.status}`, { defaultValue: data.user.status }) : null },
                { label: t('billing.overview.mode'), value: access ? t(`billing.mode.${access.mode}`) : null },
                { label: t('billing.overview.plan'), value: data.subscription?.plan ? `${data.subscription.plan.name} · ${t(`billing.cycles.${data.subscription.plan.billing_cycle}`)}` : t('billing.overview.noPlan') },
                { label: t('adminBilling.subscriber.source'), value: data.subscription ? t(`adminBilling.subscriber.sources.${data.subscription.source}`) : null },
                { label: t('adminBilling.subscriber.periodStart'), value: formatDay(data.subscription?.current_period_start, language) },
                { label: t('billing.overview.endsOn'), value: formatDay(data.subscription?.ends_at, language) },
                ...(access?.grace_ends_at ? [{ label: t('billing.overview.graceEnds'), value: formatDay(access.grace_ends_at, language) }] : []),
              ]}
            />
            {access && !access.enforced ? <Alert tone="info">{t('adminBilling.subscriber.notEnforced')}</Alert> : null}
            <div className="flex flex-wrap gap-2">
              <Button icon={Zap} variant={panel === 'activate' ? 'primary' : 'secondary'} onClick={() => open('activate')}>
                {t('adminBilling.subscriber.activate')}
              </Button>
              {data.subscription ? (
                <Button icon={CalendarPlus} variant={panel === 'extend' ? 'primary' : 'secondary'} onClick={() => open('extend')}>
                  {t('adminBilling.subscriber.extend')}
                </Button>
              ) : null}
            </div>
          </CardBody>
        </Card>

        <Card role="region" aria-labelledby="subscriber-complimentary-heading">
          {/* The explanation sits in the body: beside the badge it was squeezed into a narrow column on phones. */}
          <CardHeader
            id="subscriber-complimentary-heading"
            title={t('adminBilling.complimentary.title')}
            action={current ? <Badge tone="accent">{t(`billing.status.complimentary_${current.type}`)}</Badge> : null}
          />
          <CardBody className="flex flex-col gap-4">
            <p className="text-sm text-muted">{t('adminBilling.complimentary.description')}</p>
            <p className="text-sm text-foreground" data-testid="complimentary-current">
              {current
                ? current.type === 'lifetime'
                  ? t('adminBilling.complimentary.currentLifetime')
                  : t('adminBilling.complimentary.currentTemporary', { date: formatDay(current.expires_at, language) })
                : t('adminBilling.complimentary.none')}
            </p>
            {current?.system ? (
              <p className="text-sm text-muted" data-testid="complimentary-system">
                {t('adminBilling.complimentary.system')}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {current?.system ? null : current ? (
                <>
                  <Button icon={CalendarClock} variant={panel === 'changeComplimentary' ? 'primary' : 'secondary'} onClick={() => open('changeComplimentary')}>
                    {t('adminBilling.complimentary.change')}
                  </Button>
                  <Button icon={ShieldOff} variant={panel === 'revoke' ? 'danger' : 'secondary'} onClick={() => open('revoke')}>
                    {t('adminBilling.complimentary.revoke')}
                  </Button>
                </>
              ) : (
                <Button icon={Gift} variant={panel === 'grant' ? 'primary' : 'secondary'} onClick={() => open('grant')}>
                  {t('adminBilling.complimentary.grant')}
                </Button>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {panel ? (
        <ActionForm
          key={`${panel}-${revoked?.uuid ?? ''}`}
          panel={panel}
          current={current}
          revoked={revoked}
          error={action.error}
          pending={action.isPending}
          onCancel={() => setPanel(null)}
          onSubmit={run}
        />
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="subscriber-history-heading">
          <CardHeader id="subscriber-history-heading" title={t('adminBilling.complimentary.history')} />
          <CardBody>
            {data.complimentary.length === 0 ? (
              <p className="text-sm text-muted">{t('adminBilling.complimentary.historyEmpty')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border" data-testid="complimentary-history">
                {data.complimentary.map((item) => (
                  <li key={item.uuid} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                      {t(`billing.status.complimentary_${item.type}`)}
                      <Badge tone={item.current ? 'success' : item.revoked_at ? 'danger' : 'neutral'}>
                        {item.current ? t('adminBilling.complimentary.state.current') : item.revoked_at ? t('adminBilling.complimentary.state.revoked') : t('adminBilling.complimentary.state.ended')}
                      </Badge>
                    </p>
                    <p className="text-xs text-muted">
                      {formatDay(item.starts_at, language)} – {item.expires_at ? formatDay(item.expires_at, language) : t('billing.overview.forever')}
                      {item.granted_by ? ` · ${t('adminBilling.audit.by', { name: item.granted_by.name })}` : ''}
                    </p>
                    {item.plan !== undefined ? (
                      <p className="text-xs text-muted" data-testid="complimentary-entitlements">
                        {item.plan ? t('adminSubscriptions.complimentary.planLine', { plan: item.plan.name }) : t('adminSubscriptions.complimentary.allFeaturesLine')}
                      </p>
                    ) : null}
                    <p className="text-sm break-words text-muted">{t('adminBilling.audit.reason', { reason: item.reason })}</p>
                    {item.revoked_at ? (
                      <p className="text-sm break-words text-muted">
                        {t('adminBilling.complimentary.revokedOn', { date: formatDay(item.revoked_at, language), reason: item.revoke_reason ?? '' })}
                      </p>
                    ) : null}
                    {/* Revoked access can be given back while the advocate has none. */}
                    {item.revoked_at && !current && !item.system ? (
                      <Button
                        icon={RotateCcw}
                        size="sm"
                        variant={panel === 'reactivate' && revoked?.uuid === item.uuid ? 'primary' : 'secondary'}
                        className="mt-1.5 self-start"
                        onClick={() => open('reactivate', item)}
                      >
                        {t('adminBilling.complimentary.reactivate')}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card role="region" aria-labelledby="subscriber-payments-heading">
          <CardHeader id="subscriber-payments-heading" title={t('adminBilling.subscriber.payments')} />
          <CardBody>
            {data.payments.length === 0 ? (
              <p className="text-sm text-muted">{t('adminBilling.payments.empty')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border" data-testid="subscriber-payments">
                {data.payments.map((payment) => (
                  <li key={payment.uuid} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 basis-full sm:flex-1">
                      <p className="text-sm font-medium text-foreground">{payment.plan.name}</p>
                      <p className="text-xs text-muted">
                        {[formatDay(payment.paid_at ?? payment.failed_at ?? payment.created_at, language), payment.invoice?.number].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-foreground">{formatMoney(payment.amount_minor, payment.currency, language)}</span>
                    <PaymentStatusBadge payment={payment} />
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card role="region" aria-labelledby="subscriber-audit-heading">
        <CardHeader id="subscriber-audit-heading" title={t('adminBilling.tabs.audit')} />
        <CardBody>{data.audit.length === 0 ? <p className="text-sm text-muted">{t('adminBilling.audit.empty')}</p> : <AuditEntries entries={data.audit} withUser={false} />}</CardBody>
      </Card>
    </div>
  )
}
