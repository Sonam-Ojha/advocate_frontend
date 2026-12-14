import { useQueryClient } from '@tanstack/react-query'
import { Archive, Copy, Mail, Pencil, Power, PowerOff, Send, Star, Undo2, UserX } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  Table,
  useToast,
  type TableColumn,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AdminActionDialog, Facts } from '@/features/admin/people/components'
import { AccountPicker } from '@/features/admin/platform/AccountPicker'
import type { PickedAccount } from '@/features/admin/platform/types'
import { PlanStatusBadge, VisibilityBadge } from '@/features/admin/subscriptions/components'
import { durationText, todayIn, useSubscriptionLabel } from '@/features/admin/subscriptions/format'
import { useSubscriptionAction, usePlanDetail, usePlanInvitations, useSubscriptionSettings } from '@/features/admin/subscriptions/queries'
import type { AdminSubscriptionPlan, LimitValues, PlanDetail, PlanInvitation, PlanStatus, PlanVersion } from '@/features/admin/subscriptions/types'
import { SUBSCRIPTION_LIMITS } from '@/features/admin/subscriptions/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { adminBillingKeys } from '@/features/billing/adminQueries'
import { planName } from '@/features/billing/admin/names'
import { formatDay, formatMoney } from '@/features/billing/format'
import { paths } from '@/routes/paths'

type Dialogs = { kind: 'status'; status: Exclude<PlanStatus, 'archived'> } | { kind: 'archive' } | { kind: 'duplicate' } | null

/** Super Admin: one plan — current terms, actions, version history and invitations (Phase 17 D1, D2). */
export function PlanDetailPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const queryClient = useQueryClient()
  const detail = usePlanDetail(uuid)
  const [dialog, setDialog] = useState<Dialogs>(null)
  const language = i18n.resolvedLanguage

  if (!detail.data) {
    return <QueryStates skeleton="detail" isPending={detail.isPending} isError={detail.isError} error={detail.error} onRetry={() => void detail.refetch()} backTo={paths.admin.plans} />
  }
  const { plan } = detail.data
  const archived = plan.status === 'archived'
  const editable = can('plans.edit') && !archived

  return (
    <div className="flex flex-col gap-6" data-testid="plan-detail">
      <PageHeader
        title={planName(plan, language)}
        description={plan.code}
        breadcrumbs={[{ label: t('adminSubscriptions.plans.title'), to: paths.admin.plans }]}
        meta={
          <div className="flex flex-wrap gap-2">
            <PlanStatusBadge status={plan.status} />
            <VisibilityBadge visibility={plan.visibility} />
            {plan.is_recommended ? (
              <Badge tone="accent">
                <Star size={12} aria-hidden className="mr-1 inline" />
                {t('adminSubscriptions.plans.recommended')}
              </Badge>
            ) : null}
            {plan.promo_label ? <Badge tone="primary">{plan.promo_label}</Badge> : null}
          </div>
        }
        actions={
          can('plans.edit') ? (
            <div className="flex flex-wrap gap-2" data-testid="plan-actions">
              {editable ? (
                <ButtonLink to={paths.admin.editPlan(plan.uuid)} icon={Pencil}>
                  {t('adminSubscriptions.plan.edit')}
                </ButtonLink>
              ) : null}
              <Button variant="secondary" icon={Copy} onClick={() => setDialog({ kind: 'duplicate' })}>
                {t('adminSubscriptions.plan.duplicate')}
              </Button>
              {editable && plan.status !== 'active' ? (
                <Button variant="secondary" icon={Power} onClick={() => setDialog({ kind: 'status', status: 'active' })}>
                  {t('adminSubscriptions.plan.activate')}
                </Button>
              ) : null}
              {editable && plan.status === 'active' ? (
                <Button variant="secondary" icon={PowerOff} onClick={() => setDialog({ kind: 'status', status: 'inactive' })}>
                  {t('adminSubscriptions.plan.deactivate')}
                </Button>
              ) : null}
              {editable && plan.status === 'inactive' ? (
                <Button variant="ghost" icon={Undo2} onClick={() => setDialog({ kind: 'status', status: 'draft' })}>
                  {t('adminSubscriptions.plan.toDraft')}
                </Button>
              ) : null}
              {editable ? (
                <Button variant="danger" icon={Archive} onClick={() => setDialog({ kind: 'archive' })}>
                  {t('adminSubscriptions.plan.archive')}
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      {archived ? <Alert tone="warning">{t('adminSubscriptions.plan.archivedNotice')}</Alert> : null}
      <Alert tone="info" title={t('adminSubscriptions.builder.versionTitle')}>
        {t('adminSubscriptions.builder.versionNotice')}
      </Alert>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <TermsCard detail={detail.data} />
        <EntitlementsCard features={plan.features} limits={plan.limits} />
      </div>

      <VersionsCard versions={detail.data.versions} />
      {plan.visibility === 'invitation' || detail.data.invitations > 0 ? <InvitationsCard plan={plan} canEdit={editable} /> : null}

      {dialog?.kind === 'status' ? <StatusDialog plan={plan} status={dialog.status} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'duplicate' ? <DuplicateDialog plan={plan} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'archive' ? (
        <AdminActionDialog
          title={t('adminSubscriptions.plan.archiveTitle', { plan: planName(plan, language) })}
          description={t('adminSubscriptions.plan.archiveHelp')}
          notice={<Alert tone="warning">{t('adminSubscriptions.plan.archiveNotice', { count: plan.subscribers })}</Alert>}
          path={`/admin/plans/${plan.uuid}/archive`}
          fields={[{ name: 'reason', label: t('adminSubscriptions.reason'), required: true, minLength: 3, maxLength: 500, hint: t('adminSubscriptions.reasonHint') }]}
          confirmLabel={t('adminSubscriptions.plan.archive')}
          danger
          onDone={() => void queryClient.invalidateQueries({ queryKey: adminBillingKeys.all })}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  )
}

function TermsCard({ detail }: { detail: PlanDetail }) {
  const { t, i18n } = useTranslation()
  const settings = useSubscriptionSettings()
  const { plan, quote, current_version: version } = detail
  const language = i18n.resolvedLanguage
  const money = (minor: number) => formatMoney(minor, plan.currency, language)
  const platform = (value: number | null, fallback: number | undefined) =>
    value === null ? t('adminSubscriptions.plan.platformDefault', { value: fallback ?? '—' }) : t('adminSubscriptions.plan.days', { count: value })
  const items: [string, ReactNode][] = [
    [t('adminSubscriptions.plan.price'), money(plan.price_minor)],
    [
      t('adminSubscriptions.plan.discounts'),
      plan.discount_minor > 0 ? t('adminSubscriptions.plan.discountLine', { percent: plan.discount_percent, fixed: money(plan.fixed_discount_minor), total: money(plan.discount_minor) }) : t('adminSubscriptions.plan.noDiscount'),
    ],
    [t('adminSubscriptions.plan.net'), plan.is_free ? t('adminSubscriptions.plans.free') : money(plan.price_minor - plan.discount_minor)],
    [t('adminSubscriptions.plan.payable'), quote ? money(quote.payable_minor) : money(plan.payable_minor)],
    [t('adminSubscriptions.plans.table.duration'), durationText(t, plan)],
    [t('adminSubscriptions.plan.currentVersion'), version ? t('adminSubscriptions.versionShort', { version: version.version }) : '—'],
    [t('adminSubscriptions.plans.table.subscribers'), String(plan.subscribers)],
    [t('adminSubscriptions.plan.trial'), plan.trial_eligible ? platform(plan.trial_days, settings.data?.trial_days) : t('adminSubscriptions.plans.noTrial')],
    [t('adminSubscriptions.plan.grace'), platform(plan.grace_days, settings.data?.grace_days)],
    [t('adminSubscriptions.builder.renewal'), t('adminSubscriptions.builder.renewalManual')],
    [
      t('adminSubscriptions.plan.availability'),
      plan.available_from || plan.available_until
        ? t('adminSubscriptions.plan.window', { from: plan.available_from ? formatDay(plan.available_from, language) : '—', until: plan.available_until ? formatDay(plan.available_until, language) : '—' })
        : t('adminSubscriptions.plan.always'),
    ],
    [t('adminSubscriptions.builder.sortOrder'), String(plan.sort_order)],
    [t('adminSubscriptions.builder.nameHi'), plan.name_hi ?? ''],
    [t('adminSubscriptions.builder.descriptionEn'), plan.description ?? ''],
    [t('adminSubscriptions.builder.descriptionHi'), plan.description_hi ?? ''],
  ]
  return (
    <Card role="region" aria-labelledby="plan-terms-heading">
      <CardHeader id="plan-terms-heading" title={t('adminSubscriptions.plan.terms')} description={t('adminSubscriptions.plan.termsHelp')} />
      <CardBody>
        <Facts items={items} testId="plan-terms" />
      </CardBody>
    </Card>
  )
}

/** Features and limits as read-only lists ("Unlimited" for a missing or null limit). */
export function EntitlementsCard({ features, limits, title }: { features: string[]; limits: LimitValues; title?: string }) {
  const { t } = useTranslation()
  const label = useSubscriptionLabel()
  return (
    <Card role="region" aria-labelledby="plan-entitlements-heading">
      <CardHeader id="plan-entitlements-heading" title={title ?? t('adminSubscriptions.builder.entitlements')} />
      <CardBody className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold text-foreground">{t('adminSubscriptions.entitlements.features')}</h3>
          {features.length === 0 ? (
            <p className="text-sm text-muted">{t('adminSubscriptions.entitlements.noFeatures')}</p>
          ) : (
            <ul className="flex flex-wrap gap-2" data-testid="entitlement-features">
              {features.map((key) => (
                <li key={key}>
                  <Badge tone="primary">{label('features', key)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold text-foreground">{t('adminSubscriptions.entitlements.limits')}</h3>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm" data-testid="entitlement-limits">
            {SUBSCRIPTION_LIMITS.map((key) => {
              const value = limits[key]
              return (
                <div key={key} className="contents">
                  <dt className="text-muted">{label('limits', key)}</dt>
                  <dd className="text-right text-foreground tabular-nums">{value === null || value === undefined ? t('adminSubscriptions.entitlements.unlimited') : value}</dd>
                </div>
              )
            })}
          </dl>
        </div>
      </CardBody>
    </Card>
  )
}

function VersionsCard({ versions }: { versions: PlanVersion[] }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const columns: TableColumn<PlanVersion>[] = [
    { key: 'version', header: t('adminSubscriptions.versions.version'), cell: (v) => <span className="font-medium">{t('adminSubscriptions.versionShort', { version: v.version })}</span> },
    {
      key: 'price',
      header: t('adminSubscriptions.versions.price'),
      cell: (v) => (
        <div className="text-sm whitespace-nowrap">
          <p className="text-foreground">{formatMoney(v.net_minor, v.currency, language)}</p>
          {v.net_minor !== v.price_minor ? <p className="text-xs text-muted">{t('adminSubscriptions.plans.listPrice', { amount: formatMoney(v.price_minor, v.currency, language) })}</p> : null}
        </div>
      ),
    },
    { key: 'duration', header: t('adminSubscriptions.plans.table.duration'), cell: (v) => <span className="text-sm whitespace-nowrap">{durationText(t, v)}</span> },
    {
      key: 'features',
      header: t('adminSubscriptions.entitlements.features'),
      hideBelow: 'md',
      cell: (v) => <span className="text-sm">{t('adminSubscriptions.versions.featureCount', { count: v.features.length })}</span>,
    },
    { key: 'subscribers', header: t('adminSubscriptions.plans.table.subscribers'), align: 'right', cell: (v) => <span className="tabular-nums">{v.subscribers ?? 0}</span> },
    { key: 'created', header: t('adminSubscriptions.versions.created'), hideBelow: 'sm', cell: (v) => <span className="text-xs whitespace-nowrap text-muted">{formatDay(v.created_at, language)}</span> },
  ]
  return (
    <section className="flex flex-col gap-3" aria-labelledby="plan-versions-heading" data-testid="plan-versions">
      <div>
        <h2 id="plan-versions-heading" className="text-lg font-semibold text-foreground">
          {t('adminSubscriptions.versions.title')}
        </h2>
        <p className="text-sm text-muted">{t('adminSubscriptions.versions.help')}</p>
      </div>
      <Table<PlanVersion>
        caption={t('adminSubscriptions.versions.title')}
        columns={columns}
        rows={versions}
        rowKey={(v) => v.uuid}
        empty={{ title: t('adminSubscriptions.versions.empty') }}
      />
    </section>
  )
}

function StatusDialog({ plan, status, onClose }: { plan: AdminSubscriptionPlan; status: Exclude<PlanStatus, 'archived'>; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const action = useSubscriptionAction(() => ({ path: `/admin/plans/${plan.uuid}/status`, method: 'POST', body: { status } }))
  const name = planName(plan, i18n.resolvedLanguage)
  const failure = formError(action.error, t('auth.genericError'), t('auth.networkError'))
  return (
    <ConfirmDialog
      open
      title={t(`adminSubscriptions.plan.statusTitles.${status}`, { plan: name })}
      description={t(`adminSubscriptions.plan.statusHelp.${status}`)}
      confirmLabel={t(`adminSubscriptions.plan.statusConfirm.${status}`)}
      loading={action.isPending}
      onCancel={onClose}
      onConfirm={() =>
        action.mutate(undefined, {
          onSuccess: (result) => {
            toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' })
            onClose()
          },
        })
      }
    >
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
    </ConfirmDialog>
  )
}

/** A copy of the plan as a new draft with its own code. */
function DuplicateDialog({ plan, onClose }: { plan: AdminSubscriptionPlan; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const navigate = useNavigate()
  const [code, setCode] = useState(`${plan.code}-copy`.slice(0, 60))
  const action = useSubscriptionAction(() => ({ path: `/admin/plans/${plan.uuid}/duplicate`, method: 'POST', body: { code: code.trim() } }))
  const errors = fieldErrors(action.error)
  const failure = formError(action.error, t('auth.genericError'), t('auth.networkError'))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    action.mutate(undefined, {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' })
        onClose()
        const copy = (result.data as PlanDetail | null)?.plan
        if (copy) navigate(paths.admin.plan(copy.uuid))
      },
    })
  }
  return (
    <Dialog open title={t('adminSubscriptions.plan.duplicateTitle', { plan: planName(plan, i18n.resolvedLanguage) })} description={t('adminSubscriptions.plan.duplicateHelp')} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="plan-duplicate-form">
        {failure && !errors.code ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Input label={t('adminSubscriptions.builder.code')} value={code} onChange={(e) => setCode(e.target.value)} hint={t('adminSubscriptions.builder.codeHint')} error={errors.code} maxLength={60} required />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" icon={Copy} loading={action.isPending} disabled={code.trim() === ''}>
            {t('adminSubscriptions.plan.duplicate')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Invitations of an invitation-only plan: offered to one advocate each, with an optional expiry. */
function InvitationsCard({ plan, canEdit }: { plan: AdminSubscriptionPlan; canEdit: boolean }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const settings = useSubscriptionSettings()
  const [page, setPage] = useState(1)
  const [account, setAccount] = useState<PickedAccount | null>(null)
  const [expires, setExpires] = useState('')
  const [revoking, setRevoking] = useState<PlanInvitation | null>(null)
  const list = usePlanInvitations(plan.uuid, page, true)
  const invite = useSubscriptionAction(() => ({ path: `/admin/plans/${plan.uuid}/invitations`, method: 'POST', body: { user: account?.uuid, ...(expires ? { expires_at: expires } : {}) } }))
  const revoke = useSubscriptionAction((uuid: string) => ({ path: `/admin/plans/${plan.uuid}/invitations/${uuid}`, method: 'DELETE' }))
  const errors = fieldErrors(invite.error)
  const failure = formError(invite.error, t('auth.genericError'), t('auth.networkError'))
  const language = i18n.resolvedLanguage

  const submit = (event: FormEvent) => {
    event.preventDefault()
    invite.mutate(undefined, {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' })
        setAccount(null)
        setExpires('')
      },
    })
  }

  return (
    <Card role="region" aria-labelledby="plan-invitations-heading" data-testid="plan-invitations">
      <CardHeader id="plan-invitations-heading" title={t('adminSubscriptions.invitations.title')} description={t('adminSubscriptions.invitations.help')} />
      <CardBody className="flex flex-col gap-4">
        {canEdit ? (
          <form onSubmit={submit} noValidate className="grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(0,1fr)_12rem_auto]" data-testid="plan-invite-form">
            {failure && Object.keys(errors).length === 0 ? (
              <Alert tone="danger" role="alert" className="md:col-span-3">
                {failure}
              </Alert>
            ) : null}
            <AccountPicker label={t('adminSubscriptions.invitations.advocate')} value={account} onChange={setAccount} only="advocate" error={errors.user} testId="invite-picker" />
            <Input
              label={t('adminSubscriptions.invitations.expires')}
              type="date"
              min={todayIn(settings.data?.timezone)}
              value={expires}
              onChange={(e) => setExpires(e.target.value)}
              error={errors.expires_at}
            />
            <Button type="submit" icon={Send} loading={invite.isPending} disabled={!account}>
              {t('adminSubscriptions.invitations.send')}
            </Button>
          </form>
        ) : null}
        {!list.data ? (
          <QueryStates skeleton="list" inline isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <EmptyState icon={Mail} title={t('adminSubscriptions.invitations.empty')} as="h3" className="py-6" />
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-border" data-testid="plan-invitation-list">
              {list.data.items.map((item) => (
                <li key={item.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 basis-full font-medium break-words text-foreground sm:flex-1">{item.user?.name ?? t('adminSubscriptions.accountGone')}</span>
                  <Badge tone={item.valid ? 'success' : item.revoked_at ? 'danger' : 'neutral'}>
                    {t(item.valid ? 'adminSubscriptions.invitations.valid' : item.revoked_at ? 'adminSubscriptions.invitations.revoked' : 'adminSubscriptions.invitations.expired')}
                  </Badge>
                  <span className="text-xs text-muted">
                    {item.expires_at ? t('adminSubscriptions.invitations.until', { date: formatDay(item.expires_at, language) }) : t('adminSubscriptions.invitations.noExpiry')}
                  </span>
                  {canEdit && item.valid ? (
                    <Button size="sm" variant="ghost" icon={UserX} onClick={() => setRevoking(item)}>
                      {t('adminSubscriptions.invitations.revoke')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
            <Pagination page={list.data.pagination.page} lastPage={list.data.pagination.last_page} total={list.data.pagination.total} perPage={list.data.pagination.per_page} onChange={setPage} />
          </>
        )}
      </CardBody>
      <ConfirmDialog
        open={revoking !== null}
        title={t('adminSubscriptions.invitations.revokeTitle', { name: revoking?.user?.name ?? '' })}
        description={t('adminSubscriptions.invitations.revokeHelp')}
        confirmLabel={t('adminSubscriptions.invitations.revoke')}
        tone="danger"
        loading={revoke.isPending}
        onCancel={() => setRevoking(null)}
        onConfirm={() =>
          revoking &&
          revoke.mutate(revoking.uuid, {
            onSuccess: (result) => {
              toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' })
              setRevoking(null)
            },
          })
        }
      />
    </Card>
  )
}
