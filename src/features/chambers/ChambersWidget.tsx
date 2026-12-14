import { Check, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Button } from '@/components/ui'
import type { ChambersWidgetData } from '@/features/dashboard/types'
import { ConfirmAction } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { RoleBadge } from './components'
import { roleLabel } from './format'
import { useRespondToInvitation } from './queries'

function Heading({ children }: { children: string }) {
  return <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{children}</h3>
}

/** Advocate dashboard `chambers` widget: invitations (accept / decline), my chambers, current chamber workload. */
export function ChambersWidgetBody({ data }: { data: ChambersWidgetData }) {
  const { t } = useTranslation()
  const respond = useRespondToInvitation()
  const message = requestError(respond.error, t)
  const current = data.current

  return (
    <div className="flex flex-col gap-5">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      {data.invitations.length > 0 ? (
        <section className="flex flex-col gap-2">
          <Heading>{t('dashboard.widgets.chambers.invitations')}</Heading>
          <ul className="flex flex-col gap-3">
            {data.invitations.map((invitation) => (
              <li key={invitation.uuid} className="flex flex-col gap-2 rounded-control bg-primary-soft p-3" data-testid="widget-invitation">
                <p className="text-sm font-medium text-foreground">
                  {t('chambers.inbox.from', { chamber: invitation.chamber.name, role: roleLabel(invitation.role, t) })}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    icon={Check}
                    loading={respond.isPending && respond.variables?.uuid === invitation.uuid && respond.variables.accept}
                    onClick={() => respond.mutate({ uuid: invitation.uuid, accept: true })}
                  >
                    {t('chambers.inbox.accept')}
                  </Button>
                  <ConfirmAction
                    label={t('chambers.inbox.reject')}
                    question={t('chambers.inbox.rejectConfirm')}
                    confirmLabel={t('chambers.inbox.reject')}
                    icon={X}
                    variant="danger"
                    pending={respond.isPending && respond.variables?.uuid === invitation.uuid && !respond.variables.accept}
                    onConfirm={() => respond.mutate({ uuid: invitation.uuid, accept: false })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <Heading>{t('dashboard.widgets.chambers.memberships')}</Heading>
        {data.memberships.length === 0 ? (
          <p className="rounded-control border border-dashed border-border bg-background p-4 text-sm text-muted">
            {t('dashboard.widgets.chambers.noMemberships')}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {data.memberships.map((chamber) => (
              <li key={chamber.uuid}>
                <Link to={paths.advocate.chamber(chamber.uuid)} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="truncate text-sm font-medium text-foreground">{chamber.name}</span>
                  <RoleBadge role={chamber.role} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {current ? (
        <section className="flex flex-col gap-2" data-testid="widget-chamber-current">
          <Heading>{t('dashboard.widgets.chambers.topWorkload')}</Heading>
          <p className="text-sm text-muted">
            {t('dashboard.widgets.chambers.current', {
              name: current.name,
              members: current.members,
              pending: current.pending_invitations,
            })}
          </p>
          <ul className="divide-y divide-border">
            {current.workload.map((row) => (
              <li key={row.user.uuid}>
                <Link to={paths.advocate.chamberMember(current.uuid, row.user.uuid)} className="flex flex-col gap-0.5 py-2.5">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">{row.user.name}</span>
                    <RoleBadge role={row.role} />
                  </span>
                  <span className="truncate text-xs text-muted">
                    {t('dashboard.widgets.chambers.workloadLine', { cases: row.active_cases, hearings: row.hearings_next_7_days, tasks: row.open_tasks })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
