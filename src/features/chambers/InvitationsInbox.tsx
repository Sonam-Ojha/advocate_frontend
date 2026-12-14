import { Check, MailOpen, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Button, Card, CardBody, CardHeader } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { roleLabel } from './format'
import { useMyChamberInvitations, useRespondToInvitation } from './queries'

/** Advocate: pending chamber invitations addressed to me, with Accept / Decline. */
export function InvitationsInbox() {
  const { t, i18n } = useTranslation()
  const query = useMyChamberInvitations()
  const respond = useRespondToInvitation()
  const [done, setDone] = useState<string | null>(null)
  const message = requestError(respond.error, t)
  const items = query.data?.items ?? []

  return (
    <Card role="region" aria-labelledby="chamber-inbox-heading" data-testid="chamber-invitations-inbox">
      <CardHeader id="chamber-inbox-heading" title={t('chambers.inbox.title')} description={t('chambers.inbox.description')} />
      <CardBody className="flex flex-col gap-4">
        {done ? (
          <Alert tone="success" role="status">
            {done}
          </Alert>
        ) : null}
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        {query.data?.email_verification_needed ? (
          <Alert tone="info" role="note">
            <span className="flex flex-col items-start gap-1" data-testid="invitations-verify-email">
              <span>{t('chambers.inbox.verifyEmail')}</span>
              <Link to={paths.advocate.settings} className="font-medium text-primary hover:underline">
                {t('chambers.inbox.verifyEmailLink')}
              </Link>
            </span>
          </Alert>
        ) : null}
        {!query.data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <MailOpen size={16} aria-hidden />
            {t('chambers.inbox.empty')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('chambers.inbox.title')}>
            {items.map((invitation) => (
              <li key={invitation.uuid} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between" data-testid="inbox-invitation">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t('chambers.inbox.from', { chamber: invitation.chamber.name, role: roleLabel(invitation.role, t) })}
                  </p>
                  <p className="text-xs text-muted">
                    {[
                      invitation.invited_by ? t('chambers.inbox.invitedBy', { name: invitation.invited_by.name }) : null,
                      invitation.expires_at ? t('chambers.inbox.expires', { date: formatDateTime(invitation.expires_at, i18n.resolvedLanguage) }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {invitation.message ? <p className="mt-1 text-sm whitespace-pre-line text-foreground">{invitation.message}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    icon={Check}
                    loading={respond.isPending && respond.variables?.uuid === invitation.uuid && respond.variables.accept}
                    onClick={() =>
                      respond.mutate(
                        { uuid: invitation.uuid, accept: true },
                        { onSuccess: () => setDone(t('chambers.inbox.accepted', { chamber: invitation.chamber.name })) },
                      )
                    }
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
                    onConfirm={() =>
                      respond.mutate({ uuid: invitation.uuid, accept: false }, { onSuccess: () => setDone(t('chambers.inbox.rejected')) })
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
