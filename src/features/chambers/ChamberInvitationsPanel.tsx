import { MailX, Send } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Card, CardBody, CardHeader, EmptyState, SegmentedControl, useToast } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { InvitationStatusBadge } from './components'
import { roleLabel } from './format'
import { useCancelInvitation, useChamberInvitations } from './queries'
import type { Chamber } from './types'

/** Invitations sent by the chamber (members.invite): pending or all, cancel pending ones. */
export function ChamberInvitationsPanel({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState<'pending' | 'all'>('pending')
  const query = useChamberInvitations(chamber.uuid, status)
  const cancel = useCancelInvitation(chamber.uuid)
  const toast = useToast()
  const message = requestError(cancel.error, t)
  const lang = i18n.resolvedLanguage
  const items = query.data?.items ?? []

  return (
    <Card data-testid="chamber-invitations">
      <CardHeader
        title={t('chambers.invitations.title')}
        description={t('chambers.invitations.description')}
      />
      <CardBody className="flex flex-col gap-4">
        <SegmentedControl
          label={t('chambers.invitations.filter')}
          value={status}
          onChange={setStatus}
          className="sm:max-w-xs"
          options={[
            { value: 'pending', label: t('chambers.invitations.pending') },
            { value: 'all', label: t('chambers.invitations.all') },
          ]}
        />
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        {!query.data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState icon={Send} title={t('chambers.invitations.empty')} as="h3" />
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('chambers.invitations.title')}>
            {items.map((invitation) => (
              <li
                key={invitation.uuid}
                className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between"
                data-testid="chamber-invitation"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    <span className="break-all">{invitation.contact}</span>
                    <span className="font-normal text-muted">· {roleLabel(invitation.role, t)}</span>
                    <InvitationStatusBadge status={invitation.status} />
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {[
                      invitation.invited_by ? t('chambers.invitations.invitedBy', { name: invitation.invited_by.name }) : null,
                      invitation.created_at ? t('chambers.invitations.sentOn', { date: formatDateTime(invitation.created_at, lang) }) : null,
                      invitation.status === 'pending' && invitation.expires_at
                        ? t('chambers.invitations.expires', { date: formatDateTime(invitation.expires_at, lang) })
                        : null,
                      invitation.responded_at ? t('chambers.invitations.respondedOn', { date: formatDateTime(invitation.responded_at, lang) }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {invitation.message ? <p className="mt-1 text-sm whitespace-pre-line text-foreground">{invitation.message}</p> : null}
                </div>
                {invitation.status === 'pending' ? (
                  <ConfirmAction
                    label={t('chambers.invitations.cancel')}
                    question={t('chambers.invitations.cancelConfirm', { contact: invitation.contact })}
                    confirmLabel={t('chambers.invitations.cancel')}
                    icon={MailX}
                    variant="danger"
                    pending={cancel.isPending && cancel.variables === invitation.uuid}
                    onConfirm={() => cancel.mutate(invitation.uuid, { onSuccess: () => toast.show({ title: t('ui.feedback.done'), tone: 'success' }) })}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}
