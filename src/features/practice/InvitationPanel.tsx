import { Copy, Link2, MailCheck, Send, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Input } from '@/components/ui'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, PortalBadge } from './components'
import { useInviteClient, useRevokeInvitation } from './queries'
import type { Client, Invitation } from './types'

/**
 * Client portal access for one client: invite (link shown once, emailed when
 * the client has an email; SMS waits for the SMS provider), revoke, and the
 * invitation history.
 */
export function InvitationPanel({ client, invitations }: { client: Client; invitations: Invitation[] }) {
  const { t, i18n } = useTranslation()
  const invite = useInviteClient(client.uuid)
  const revoke = useRevokeInvitation(client.uuid)
  const [copied, setCopied] = useState(false)
  const status = client.portal.status
  const created = invite.data
  const error = formError(invite.error ?? revoke.error, t('practice.saveError'), t('auth.networkError'))
  const canInvite = !client.archived && status !== 'linked' && Boolean(client.phone || client.email)

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Card data-testid="invitation-panel">
      <CardHeader title={t('practice.invite.title')} description={t('practice.invite.description')} action={<PortalBadge status={status} />} />
      <CardBody className="flex flex-col gap-4">
        {error ? (
          <Alert tone="danger" role="alert">
            {error}
          </Alert>
        ) : null}

        {status === 'linked' ? <Alert tone="success">{t('practice.invite.linked')}</Alert> : null}
        {status === 'invited' && client.portal.invitation && !created ? (
          <p className="text-sm text-muted">
            {t('practice.invite.pendingUntil', { date: formatDateTime(client.portal.invitation.expires_at, i18n.resolvedLanguage) })}
          </p>
        ) : null}
        {status === 'expired' ? <p className="text-sm text-muted">{t('practice.invite.expired')}</p> : null}
        {!client.phone && !client.email && status !== 'linked' ? (
          <Alert tone="warning">{t('practice.invite.needsContact')}</Alert>
        ) : null}

        {created ? (
          <div className="flex flex-col gap-3 rounded-control border border-primary/20 bg-primary-soft p-4" role="status">
            <p className="text-sm font-medium text-foreground">{t('practice.invite.linkReady')}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Input label={t('practice.invite.link')} value={created.link} readOnly className="flex-1" onFocus={(e) => e.target.select()} />
              <Button variant="secondary" icon={Copy} onClick={() => void copy(created.link)}>
                {copied ? t('practice.invite.copied') : t('practice.invite.copy')}
              </Button>
            </div>
            <ul className="flex flex-col gap-1 text-xs text-muted">
              {created.invitation.email ? (
                <li className="flex items-center gap-1.5">
                  <MailCheck size={14} aria-hidden />
                  {created.invitation.email_status === 'sent'
                    ? t('practice.invite.emailSent', { email: created.invitation.email })
                    : t('practice.invite.emailFailed')}
                </li>
              ) : null}
              {created.invitation.phone ? <li>{t('practice.invite.smsPending')}</li> : null}
              <li>{t('practice.invite.shareHint')}</li>
            </ul>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {canInvite ? (
            <Button icon={status === 'invited' || status === 'expired' ? Link2 : Send} loading={invite.isPending} onClick={() => invite.mutate()}>
              {status === 'none' ? t('practice.invite.send') : t('practice.invite.newLink')}
            </Button>
          ) : null}
          {status === 'invited' ? (
            <ConfirmAction
              label={t('practice.invite.revoke')}
              question={t('practice.invite.revokeConfirm')}
              confirmLabel={t('practice.invite.revoke')}
              icon={XCircle}
              variant="danger"
              pending={revoke.isPending}
              onConfirm={() => {
                invite.reset()
                revoke.mutate()
              }}
            />
          ) : null}
        </div>

        {invitations.length > 0 ? (
          <div>
            <h3 className="text-xs font-medium text-muted">{t('practice.invite.history')}</h3>
            <ul className="mt-2 divide-y divide-border rounded-control border border-border">
              {invitations.map((item) => (
                <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="text-foreground">{formatDateTime(item.sent_at, i18n.resolvedLanguage)}</span>
                  <span className="text-muted">{t(`practice.invite.status.${item.status}`)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}
