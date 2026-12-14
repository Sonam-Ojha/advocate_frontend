import { History } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Checkbox, EmptyState, Input, Table, type TableColumn } from '@/components/ui'
import { formatDay } from '@/features/billing/format'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'
import { PLAN_STATUS_TONE, SUBSCRIPTION_STATUS_TONE, useSubscriptionLabel, VISIBILITY_TONE } from './format'
import type { LimitDraft } from './planForm'
import type { AdminSubscriptionRow, PlanStatus, PlanVisibility, SubscriptionEvent, SubscriptionStatus } from './types'

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const label = useSubscriptionLabel()
  return <Badge tone={PLAN_STATUS_TONE[status] ?? 'neutral'}>{label('planStatuses', status)}</Badge>
}

export function VisibilityBadge({ visibility }: { visibility: PlanVisibility }) {
  const label = useSubscriptionLabel()
  return <Badge tone={VISIBILITY_TONE[visibility] ?? 'neutral'}>{label('visibilities', visibility)}</Badge>
}

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  const label = useSubscriptionLabel()
  return <Badge tone={SUBSCRIPTION_STATUS_TONE[status] ?? 'neutral'}>{label('statuses', status)}</Badge>
}

/**
 * Features (checklist) and usage limits (a number or "Unlimited") of a plan or of free launch. With `allFeatures`
 * an empty feature list means every feature (free launch); the switch is shown above the checklist.
 */
export function EntitlementsEditor({
  features,
  featureKeys,
  limits,
  limitKeys,
  errors = {},
  disabled = false,
  allFeatures,
  onFeatures,
  onLimit,
  idPrefix,
}: {
  features: string[]
  featureKeys: readonly string[]
  limits: Record<string, LimitDraft>
  limitKeys: readonly string[]
  errors?: Record<string, string | undefined>
  disabled?: boolean
  /** Free launch: "every feature" when on (sent as an empty list). */
  allFeatures?: { value: boolean; onChange: (value: boolean) => void }
  onFeatures: (features: string[]) => void
  onLimit: (key: string, draft: LimitDraft) => void
  idPrefix: string
}) {
  const { t } = useTranslation()
  const label = useSubscriptionLabel()
  const toggle = (key: string, on: boolean) => onFeatures(on ? [...features, key].filter((value, index, all) => all.indexOf(value) === index) : features.filter((value) => value !== key))

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <fieldset className="flex min-w-0 flex-col gap-3" data-testid={`${idPrefix}-features`}>
        <legend className="mb-2 text-sm font-semibold text-foreground">{t('adminSubscriptions.entitlements.features')}</legend>
        {allFeatures ? (
          <Checkbox
            label={t('adminSubscriptions.entitlements.allFeatures')}
            checked={allFeatures.value}
            disabled={disabled}
            onChange={(e) => allFeatures.onChange(e.target.checked)}
          />
        ) : null}
        {allFeatures?.value ? (
          <p className="text-xs text-muted">{t('adminSubscriptions.entitlements.allFeaturesHelp')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {featureKeys.map((key) => (
              <Checkbox key={key} label={label('features', key)} checked={features.includes(key)} disabled={disabled} onChange={(e) => toggle(key, e.target.checked)} />
            ))}
          </div>
        )}
      </fieldset>
      <fieldset className="flex min-w-0 flex-col gap-3" data-testid={`${idPrefix}-limits`}>
        <legend className="mb-2 text-sm font-semibold text-foreground">{t('adminSubscriptions.entitlements.limits')}</legend>
        <p className="text-xs text-muted">{t('adminSubscriptions.entitlements.limitsHelp')}</p>
        <ul className="flex flex-col divide-y divide-border">
          {limitKeys.map((key) => {
            const draft = limits[key] ?? { unlimited: true, value: '' }
            const name = label('limits', key)
            return (
              <li key={key} className="grid grid-cols-1 items-start gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_auto_8rem] sm:items-center">
                <span className="min-w-0 text-sm text-foreground">{name}</span>
                <Checkbox
                  label={t('adminSubscriptions.entitlements.unlimited')}
                  aria-label={t('adminSubscriptions.entitlements.unlimitedFor', { name })}
                  checked={draft.unlimited}
                  disabled={disabled}
                  onChange={(e) => onLimit(key, { unlimited: e.target.checked, value: e.target.checked ? '' : draft.value })}
                />
                <Input
                  label={name}
                  hideLabel
                  inputMode="numeric"
                  value={draft.unlimited ? '' : draft.value}
                  placeholder={draft.unlimited ? t('adminSubscriptions.entitlements.unlimited') : ''}
                  disabled={disabled || draft.unlimited}
                  onChange={(e) => onLimit(key, { unlimited: false, value: e.target.value })}
                  error={errors[`limit.${key}`]}
                />
              </li>
            )
          })}
        </ul>
      </fieldset>
    </div>
  )
}

/** Subscriptions table shared by the active, trial and expiring lists. Account-level data only. */
export function SubscriptionsTable({ rows, caption, footer }: { rows: AdminSubscriptionRow[]; caption: string; footer?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const label = useSubscriptionLabel()
  const language = i18n.resolvedLanguage
  const columns: TableColumn<AdminSubscriptionRow>[] = [
    {
      key: 'advocate',
      header: t('adminSubscriptions.table.advocate'),
      cell: (row) => (
        <div className="min-w-44">
          <Link to={paths.admin.subscription(row.uuid)} className="font-medium break-words text-primary hover:underline">
            {row.user?.name ?? t('adminSubscriptions.accountGone')}
          </Link>
          <p className="text-xs break-words text-muted">{[row.user?.email, row.user?.phone].filter(Boolean).join(' · ')}</p>
        </div>
      ),
    },
    { key: 'status', header: t('adminSubscriptions.table.status'), cell: (row) => <SubscriptionStatusBadge status={row.status} /> },
    {
      key: 'plan',
      header: t('adminSubscriptions.table.plan'),
      cell: (row) => (
        <div className="text-sm">
          <p className="text-foreground">{row.plan?.name ?? t('adminSubscriptions.noPlan')}</p>
          <p className="text-xs text-muted">
            {[label('sources', row.source), row.plan_version ? t('adminSubscriptions.versionShort', { version: row.plan_version.version }) : null].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'ends',
      header: t('adminSubscriptions.table.ends'),
      cell: (row) => (
        <div className="text-sm whitespace-nowrap">
          <p className="text-foreground">{row.ends_at ? formatDay(row.ends_at, language) : '—'}</p>
          {row.days_left !== null ? <p className="text-xs text-muted">{t('adminSubscriptions.daysLeft', { count: row.days_left })}</p> : null}
        </div>
      ),
    },
    {
      key: 'flags',
      header: t('adminSubscriptions.table.notes'),
      hideBelow: 'md',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.cancel_at_period_end ? <Badge tone="warning">{t('adminSubscriptions.cancelAtPeriodEnd')}</Badge> : null}
          {row.scheduled_change_at ? <Badge tone="primary">{t('adminSubscriptions.changeScheduled')}</Badge> : null}
        </div>
      ),
    },
  ]
  return <Table<AdminSubscriptionRow> caption={caption} columns={columns} rows={rows} rowKey={(row) => row.uuid} footer={footer} />
}

/** The status history of one subscription (reason codes translated here; nothing else is stored). */
export function EventsTimeline({ events }: { events: SubscriptionEvent[] }) {
  const { t, i18n } = useTranslation()
  const label = useSubscriptionLabel()
  if (events.length === 0) return <EmptyState icon={History} title={t('adminSubscriptions.detail.noEvents')} as="h3" className="py-6" />
  return (
    <ol className="flex flex-col divide-y divide-border" data-testid="subscription-events">
      {events.map((event) => (
        <li key={event.uuid} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-foreground">{label('reasons', event.reason ?? 'status_changed')}</span>
            {event.from_status && event.from_status !== event.to_status ? (
              <span className="text-xs text-muted">{t('adminSubscriptions.detail.fromTo', { from: label('statuses', event.from_status), to: label('statuses', event.to_status) })}</span>
            ) : (
              <SubscriptionStatusBadge status={event.to_status} />
            )}
            {event.plan_version ? <Badge tone="neutral">{t('adminSubscriptions.versionShort', { version: event.plan_version.version })}</Badge> : null}
          </p>
          <p className="text-xs text-muted">
            {[event.actor?.name ?? label('actors', event.actor_type), formatDateTime(event.created_at, i18n.resolvedLanguage)].filter(Boolean).join(' · ')}
          </p>
        </li>
      ))}
    </ol>
  )
}
