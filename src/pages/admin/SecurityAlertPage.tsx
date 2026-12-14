import { ArrowLeft, Check, CheckCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, QueryStates, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { Facts } from '@/features/admin/people/components'
import { AlertStatusBadge, NoteDialog, SeverityBadge } from '@/features/admin/security/components'
import { useSecurityLabel } from '@/features/admin/security/format'
import { useSecurityAlert, useSecurityWrite } from '@/features/admin/security/queries'
import type { SecurityAlert, SecurityPerson } from '@/features/admin/security/types'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: one security alert (Phase 19, D4). Who it is about (masked email), the device label, the masked network, how
 * often it happened and the counts behind it; `security.edit` acknowledges it (optional note) or resolves it (note required).
 * Both are audited. The bell's `security_alert_admin` notice opens this page.
 */
export function SecurityAlertPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const label = useSecurityLabel()
  const toast = useToast()
  const query = useSecurityAlert(uuid)
  const [dialog, setDialog] = useState<'acknowledge' | 'resolve' | null>(null)
  const write = useSecurityWrite((vars: { action: 'acknowledge' | 'resolve'; note: string }) => ({
    path: `/admin/security/alerts/${uuid}/${vars.action}`,
    body: vars.action === 'resolve' ? { note: vars.note } : { note: vars.note || null },
  }))
  const language = i18n.resolvedLanguage
  const crumbs = [
    { label: t('adminNav.dashboard'), to: paths.admin.root },
    { label: t('adminSecurity.alerts.title'), to: paths.admin.securityAlerts },
  ]

  const alert = query.data
  if (!alert) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('adminSecurity.alerts.detailTitle')} />
        <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.securityAlerts} />
      </div>
    )
  }

  const editable = can('security.edit')
  const close = () => {
    setDialog(null)
    write.reset()
  }

  return (
    <div className="flex flex-col gap-6" data-testid="security-alert">
      <PageHeader
        breadcrumbs={crumbs}
        title={label('rules', alert.rule)}
        description={t(`adminSecurity.ruleHelp.${alert.rule}`, { defaultValue: '' }) || undefined}
        meta={
          <>
            <SeverityBadge severity={alert.severity} />
            <AlertStatusBadge status={alert.status} />
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={paths.admin.securityAlerts} variant="ghost" icon={ArrowLeft}>
              {t('adminSecurity.alerts.back')}
            </ButtonLink>
            {editable && alert.status === 'open' ? (
              <Button variant="secondary" icon={Check} onClick={() => setDialog('acknowledge')}>
                {t('adminSecurity.alerts.acknowledge')}
              </Button>
            ) : null}
            {editable && alert.status !== 'resolved' ? (
              <Button icon={CheckCheck} onClick={() => setDialog('resolve')}>
                {t('adminSecurity.alerts.resolve')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="alert-facts">
          <CardHeader id="alert-facts" title={t('adminSecurity.alerts.what')} />
          <CardBody>
            <Facts
              testId="security-alert-facts"
              items={[
                [t('adminSecurity.alerts.account'), alert.user ? <PersonLink person={alert.user} /> : t('adminSecurity.alerts.noAccount')],
                [t('adminSecurity.alerts.device'), alert.device],
                [t('adminSecurity.alerts.networkLabel'), alert.network],
                [t('adminSecurity.alerts.channel'), alert.channel ? label('channels', alert.channel) : null],
                [t('adminSecurity.alerts.table.occurrences'), String(alert.occurrences)],
                [t('adminSecurity.alerts.firstSeen'), formatDateTime(alert.first_seen_at, language)],
                [t('adminSecurity.alerts.table.lastSeen'), formatDateTime(alert.last_seen_at, language)],
                ...Object.entries(alert.details ?? {}).map(([key, value]) => [label('details', key), String(value)] as [string, ReactNode]),
              ]}
            />
          </CardBody>
        </Card>
        <HandlingCard alert={alert} />
      </div>

      <NoteDialog
        key={dialog ?? 'closed'}
        open={dialog !== null}
        title={dialog === 'resolve' ? t('adminSecurity.alerts.resolveTitle') : t('adminSecurity.alerts.acknowledgeTitle')}
        description={dialog === 'resolve' ? t('adminSecurity.alerts.resolveHelp') : t('adminSecurity.alerts.acknowledgeHelp')}
        confirmLabel={dialog === 'resolve' ? t('adminSecurity.alerts.resolve') : t('adminSecurity.alerts.acknowledge')}
        required={dialog === 'resolve'}
        loading={write.isPending}
        error={write.error}
        onCancel={close}
        onConfirm={(note) =>
          dialog &&
          write.mutate(
            { action: dialog, note },
            {
              onSuccess: (message) => {
                toast.show({ title: message ?? t('adminSecurity.saved'), tone: 'success' })
                close()
              },
            },
          )
        }
      />
    </div>
  )
}

function PersonLink({ person }: { person: SecurityPerson }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const text = [person.name, person.email].filter(Boolean).join(' · ') || '—'
  const role = person.is_admin ? t('adminSecurity.roles.admin') : person.role ? t(`adminSecurity.roles.${person.role}`, { defaultValue: person.role }) : null
  const to =
    person.role === 'advocate' && can('advocates.view')
      ? paths.admin.advocate(person.uuid)
      : person.role === 'client' && can('clients.view')
        ? paths.admin.client(person.uuid)
        : null
  return (
    <span className="flex flex-wrap items-center gap-2">
      {to ? (
        <Link to={to} className="font-medium text-primary hover:underline">
          {text}
        </Link>
      ) : (
        <span>{text}</span>
      )}
      {role ? <span className="text-xs text-muted">({role})</span> : null}
    </span>
  )
}

function HandlingCard({ alert }: { alert: SecurityAlert }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  return (
    <Card role="region" aria-labelledby="alert-handling">
      <CardHeader id="alert-handling" title={t('adminSecurity.alerts.handling')} />
      <CardBody>
        {!alert.acknowledged && !alert.resolved ? (
          <p className="text-sm text-muted">{t('adminSecurity.alerts.notHandled')}</p>
        ) : (
          <Facts
            testId="security-alert-handling"
            items={[
              [
                t('adminSecurity.alerts.acknowledgedBy'),
                alert.acknowledged ? `${alert.acknowledged.by ?? '—'} · ${formatDateTime(alert.acknowledged.at, language)}` : null,
              ],
              [t('adminSecurity.alerts.resolvedBy'), alert.resolved ? `${alert.resolved.by ?? '—'} · ${formatDateTime(alert.resolved.at, language)}` : null],
              [t('adminSecurity.alerts.resolutionNote'), alert.resolved?.note ?? null],
            ]}
          />
        )}
      </CardBody>
    </Card>
  )
}
