import { ArrowLeft, BadgeCheck, Ban, ExternalLink, LogOut, MoreHorizontal, RotateCcw, ShieldBan, ShieldCheck, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Badge, Breadcrumbs, ButtonLink, Card, CardBody, CardHeader, EmptyState, Menu, PageHeader, QueryStates, StatCard } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'
import { useAdminAccess } from '../access'
import { PersonSessionsCard } from '../security/components'
import {
  AccountStatusBadge,
  AdminActionDialog,
  AuditCard,
  DeletionStatusBadge,
  Facts,
  ModerationCard,
  NotesCard,
  RequestStatusBadge,
  SignInHistoryCard,
  VerificationBadge,
  type ActionField,
} from './components'
import { reasonField, useLabel } from './format'
import { usePerson } from './queries'
import type { AdvocateDetail, ClientDetail, PeopleKind, PersonDetail as Detail } from './types'

type Action = 'suspend' | 'restore' | 'revoke' | 'restrict' | 'reverify'

const isAdvocateDetail = (detail: Detail): detail is AdvocateDetail => 'verification' in detail

/**
 * Super Admin: one advocate or client account (Phase 16, group A). Account facts and counts only — never practice
 * data. Suspend / restore / restrict / sign out everywhere / require re-verification each ask for a reason (audited);
 * internal notes are never shown to the account holder. Accounts with admin access are managed in the admins section.
 */
export function PersonDetail({ kind }: { kind: PeopleKind }) {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = useLabel()
  const query = usePerson(kind, uuid)
  const [action, setAction] = useState<Action | null>(null)
  const detail = query.data
  const language = i18n.resolvedLanguage
  const listPath = kind === 'advocates' ? paths.admin.advocates : paths.admin.clients
  const crumbs = [
    { label: t('adminNav.dashboard'), to: paths.admin.root },
    { label: t(`adminPeople.${kind}.title`), to: listPath },
  ]

  if (!detail) {
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        {query.isError ? (
          <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} backTo={listPath} skeleton="detail" />
        ) : (
          <QueryStates isPending isError={false} skeleton="detail" />
        )}
      </div>
    )
  }

  const account = detail.account
  const advocate = isAdvocateDetail(detail) ? detail : null
  const client = advocate ? null : (detail as ClientDetail)
  const manageable = !detail.has_admin_access
  const canSuspend = can(`${kind}.suspend`) && manageable
  const menu = [
    canSuspend && account.status === 'active' ? { key: 'suspend', label: t('adminPeople.actions.suspend'), icon: ShieldBan, danger: true, onSelect: () => setAction('suspend') } : null,
    canSuspend && account.status !== 'active' ? { key: 'restore', label: t('adminPeople.actions.restore'), icon: RotateCcw, onSelect: () => setAction('restore') } : null,
    canSuspend && kind === 'advocates' ? { key: 'restrict', label: t('adminPeople.actions.restrict'), icon: Ban, onSelect: () => setAction('restrict') } : null,
    canSuspend ? { key: 'revoke', label: t('adminPeople.actions.revokeSessions'), icon: LogOut, onSelect: () => setAction('revoke') } : null,
    advocate && manageable && can('verification.approve') && advocate.verification.status === 'verified'
      ? { key: 'reverify', label: t('adminPeople.actions.requireReverification'), icon: BadgeCheck, onSelect: () => setAction('reverify') }
      : null,
  ]

  return (
    <div className="flex flex-col gap-6" data-testid={`admin-${kind}-detail`}>
      <PageHeader
        breadcrumbs={crumbs}
        title={account.name}
        meta={
          <>
            <AccountStatusBadge status={account.status} />
            {advocate ? <VerificationBadge status={advocate.verification.status} /> : null}
            {detail.has_admin_access ? <Badge tone="accent">{t('adminPeople.adminAccess')}</Badge> : null}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={listPath} variant="ghost" icon={ArrowLeft}>
              {t(`adminPeople.${kind}.back`)}
            </ButtonLink>
            {menu.some(Boolean) ? (
              <Menu
                label={t('adminPeople.actions.label', { name: account.name })}
                trigger={
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <MoreHorizontal size={18} aria-hidden />
                    {t('adminPeople.actions.title')}
                  </span>
                }
                items={menu}
                align="right"
              />
            ) : null}
          </div>
        }
      />

      {detail.has_admin_access ? (
        <Alert tone="info">
          {t('adminPeople.detail.adminNotice')}{' '}
          {can('admins.view') ? (
            <Link to={paths.admin.admins} className="font-medium text-primary hover:underline">
              {t('adminPeople.detail.openAdmins')}
            </Link>
          ) : null}
        </Alert>
      ) : null}

      {detail.deletion_request?.status === 'pending' ? (
        <Alert tone="warning" title={t('adminPeople.detail.deletionPending')}>
          <span className="flex flex-wrap items-center gap-2">
            {detail.deletion_request.reason ? <span className="break-words">{detail.deletion_request.reason}</span> : null}
            <Link to={paths.admin.deletionRequests} className="font-medium text-primary hover:underline">
              {t('adminPeople.detail.openDeletionRequests')}
            </Link>
          </span>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card role="region" aria-labelledby="people-account">
            <CardHeader id="people-account" title={t('adminPeople.detail.account')} />
            <CardBody>
              <Facts
                testId="people-account-facts"
                items={[
                  [t('adminPeople.detail.email'), account.email ? `${account.email} · ${t(account.email_verified ? 'adminPeople.detail.verified' : 'adminPeople.detail.notVerified')}` : null],
                  [t('adminPeople.detail.phone'), account.phone ? `${account.phone} · ${t(account.phone_verified ? 'adminPeople.detail.verified' : 'adminPeople.detail.notVerified')}` : null],
                  [t('adminPeople.detail.language'), account.preferred_locale ? label('adminPeople.languages', account.preferred_locale) : null],
                  [t('adminPeople.list.status'), label('adminPeople.accountStatuses', account.status)],
                  [t('adminPeople.list.joined'), formatDateTime(account.created_at, language)],
                  [t('adminPeople.detail.lastSignIn'), account.last_login_at ? formatDateTime(account.last_login_at, language) : t('adminPeople.list.neverSignedIn')],
                  ...(advocate
                    ? ([
                        [t('peopleAccount.verification.enrollmentNumber'), advocate.profile.enrollment_number],
                        [t('peopleAccount.verification.barCouncil'), advocate.profile.bar_council],
                      ] as [string, string | null][])
                    : []),
                  ...(detail.deletion_request && detail.deletion_request.status !== 'pending'
                    ? ([[t('adminPeople.detail.deletionRequest'), <DeletionStatusBadge key="deletion" status={detail.deletion_request.status} />]] as [string, ReactNode][])
                    : []),
                ]}
              />
            </CardBody>
          </Card>

          <Card role="region" aria-labelledby="people-counts">
            <CardHeader id="people-counts" title={t('adminPeople.detail.counts')} description={t('adminPeople.detail.countsHelp')} />
            <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="people-counts">
              {advocate ? (
                <>
                  <StatCard label={t('adminPeople.counts.cases')} value={advocate.counts.cases ?? '—'} icon={UserRound} footer={t('adminPeople.counts.casesSplit', { active: advocate.counts.cases_active ?? '—', closed: advocate.counts.cases_closed ?? '—', archived: advocate.counts.cases_archived ?? '—' })} />
                  <StatCard label={t('adminPeople.counts.clients')} value={advocate.counts.clients ?? '—'} icon={UserRound} footer={t('adminPeople.counts.withPortal', { count: advocate.counts.clients_with_portal ?? 0 })} />
                  <StatCard label={t('adminPeople.counts.documents')} value={advocate.counts.documents} icon={UserRound} />
                  <StatCard label={t('adminPeople.counts.chambers')} value={advocate.counts.chambers} icon={UserRound} />
                </>
              ) : (
                <StatCard label={t('adminPeople.counts.linkedAdvocates')} value={client?.counts.linked_advocates ?? 0} icon={UserRound} />
              )}
              {advocate?.counts.statistics_refreshed_at ? (
                <p className="text-xs text-muted sm:col-span-2">{t('adminPeople.counts.refreshed', { date: formatDateTime(advocate.counts.statistics_refreshed_at, language) })}</p>
              ) : null}
            </CardBody>
          </Card>

          {advocate ? <VerificationSummary detail={advocate} /> : null}
          {advocate ? <SubscriptionSummary detail={advocate} /> : null}
        </div>

        <div className="flex flex-col gap-6">
          <ModerationCard
            moderation={detail.moderation}
            action={
              can('moderation.view') ? (
                <ButtonLink to={paths.admin.moderationUser(account.uuid)} variant="ghost" size="sm" icon={ExternalLink}>
                  {t('adminPeople.detail.openModeration')}
                </ButtonLink>
              ) : null
            }
          />
          <NotesCard notes={detail.notes} path={`/admin/${kind}/${account.uuid}/notes`} canAdd={can(`${kind}.edit`)} />
          <SignInHistoryCard events={detail.sign_in_events} />
          {/* Phase 19 (D3): app sign-ins and website sessions; ending one needs `security.edit` and a reason. */}
          {can('security.view') ? <PersonSessionsCard userUuid={account.uuid} manageable={manageable} /> : null}
          <AuditCard entries={detail.audit} />
        </div>
      </div>

      {action ? <PersonActionDialog kind={kind} uuid={account.uuid} name={account.name} action={action} onClose={() => setAction(null)} /> : null}
    </div>
  )
}

function PersonActionDialog({ kind, uuid, name, action, onClose }: { kind: PeopleKind; uuid: string; name: string; action: Action; onClose: () => void }) {
  const { t } = useTranslation()
  const reason = reasonField(t)
  const base = `/admin/${kind}/${uuid}`
  const config: Record<Action, { path: string; fields: ActionField[]; danger?: boolean }> = {
    suspend: { path: `${base}/suspend`, fields: [reason], danger: true },
    restore: { path: `${base}/restore`, fields: [reason] },
    revoke: { path: `${base}/revoke-sessions`, fields: [reason], danger: true },
    restrict: {
      path: `${base}/restrict`,
      fields: [
        {
          name: 'kind',
          label: t('adminPeople.restrict.kind'),
          type: 'select',
          required: true,
          initial: 'community',
          options: ['community', 'messaging'].map((value) => ({ value, label: t(`moderation.restrictionKinds.${value}`) })),
        },
        { name: 'days', label: t('adminPeople.restrict.days'), type: 'number', required: true, initial: '7', hint: t('adminPeople.restrict.daysHint') },
        reason,
      ],
      danger: true,
    },
    reverify: { path: `/admin/advocates/${uuid}/require-reverification`, fields: [reason], danger: true },
  }
  const current = config[action]
  return (
    <AdminActionDialog
      title={t(`adminPeople.actionTitles.${action}`, { name })}
      description={t(`adminPeople.actionHelp.${action}`)}
      path={current.path}
      fields={current.fields}
      danger={current.danger}
      onClose={onClose}
    />
  )
}

function VerificationSummary({ detail }: { detail: AdvocateDetail }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const requests = detail.verification.requests
  return (
    <Card role="region" aria-labelledby="people-verification">
      <CardHeader id="people-verification" title={t('adminPeople.detail.verification')} description={t('peopleAccount.verification.manualNote')} />
      <CardBody className="flex flex-col gap-3" data-testid="people-verification">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-foreground">{t('adminPeople.list.verification')}:</span>
          <VerificationBadge status={detail.verification.status} />
        </p>
        {requests.length === 0 ? (
          <p className="text-sm text-muted">{t('adminPeople.detail.noRequests')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {requests.map((request) => (
              <li key={request.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <div className="min-w-0 basis-full sm:flex-1">
                  {can('verification.view') ? (
                    <Link to={paths.admin.verificationRequest(request.uuid)} className="font-medium text-primary hover:underline">
                      {request.enrollment_number ?? t('adminPeople.verification.request')}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">{request.enrollment_number ?? t('adminPeople.verification.request')}</span>
                  )}
                  <p className="text-xs text-muted">
                    {t('adminPeople.verification.submittedOn', { date: formatDateTime(request.submitted_at, i18n.resolvedLanguage) })}
                    {request.decided_by ? ` · ${t('adminPeople.verification.decidedBy', { name: request.decided_by.name })}` : ''}
                  </p>
                  {request.decision_reason ? <p className="text-xs break-words text-muted-strong">{request.decision_reason}</p> : null}
                  {request.reverification ? (
                    <p className="text-xs break-words text-muted-strong">{t('adminPeople.verification.reverified', { reason: request.reverification.reason ?? '' })}</p>
                  ) : null}
                </div>
                <RequestStatusBadge status={request.status} />
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function SubscriptionSummary({ detail }: { detail: AdvocateDetail }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = useLabel()
  const access = detail.subscription.access
  const language = i18n.resolvedLanguage
  return (
    <Card role="region" aria-labelledby="people-subscription">
      <CardHeader
        id="people-subscription"
        title={t('adminPeople.detail.subscription')}
        action={
          can('billing.view') ? (
            <ButtonLink to={paths.admin.billingSubscriber(detail.account.uuid)} variant="ghost" size="sm" icon={ExternalLink}>
              {t('adminPeople.detail.openBilling')}
            </ButtonLink>
          ) : null
        }
      />
      <CardBody data-testid="people-subscription">
        {!access ? (
          <EmptyState icon={ShieldCheck} title={t('adminPeople.detail.noAccess')} as="h3" className="py-6" />
        ) : (
          <Facts
            items={[
              [t('adminPeople.list.access'), label('adminPeople.accessStates', access.status)],
              [t('adminPeople.detail.mode'), t(access.mode === 'read_only' ? 'adminPeople.detail.readOnly' : 'adminPeople.detail.fullAccess')],
              [t('adminPeople.detail.plan'), access.plan?.name ?? null],
              [t('adminPeople.detail.complimentary'), access.complimentary ? label('adminPeople.accessStates', `complimentary_${access.complimentary.type}`) : null],
              [t('adminPeople.detail.endsAt'), access.ends_at ? formatDateTime(access.ends_at, language) : null],
              [t('adminPeople.detail.graceEndsAt'), access.grace_ends_at ? formatDateTime(access.grace_ends_at, language) : null],
              [t('adminPeople.detail.enforcement'), t(access.enforced ? 'adminPeople.detail.enforcementOn' : 'adminPeople.detail.enforcementOff')],
            ]}
          />
        )}
      </CardBody>
    </Card>
  )
}
