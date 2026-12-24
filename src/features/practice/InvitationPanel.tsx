import { Copy, Link2, MailCheck, MessageCircle, Send, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Input } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, PortalBadge } from './components'
import { useInviteClient, useRevokeInvitation } from './queries'
import type { Client, Invitation } from './types'

/** A WhatsApp chat with this number and the message typed in (wa.me takes the number in digits only). */
function whatsAppUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}

/**
 * Client portal access for one client: invite (link shown once, emailed when
 * the client has an email; SMS waits for the SMS provider), revoke, and the
 * invitation history. With a mobile number the client just signs in with it in
 * the app (2026-12-23): "Invite on WhatsApp" makes the invitation and opens
 * WhatsApp with a message in the client's language.
 */
export function InvitationPanel({ client, invitations }: { client: Client; invitations: Invitation[] }) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const invite = useInviteClient(client.uuid)
  const revoke = useRevokeInvitation(client.uuid)
  const [copied, setCopied] = useState(false)
  const status = client.portal.status
  const created = invite.data
  const error = formError(invite.error ?? revoke.error, t('practice.saveError'), t('auth.networkError'))
  const canInvite = !client.archived && status !== 'linked' && Boolean(client.phone || client.email)
  const phone = client.phone

  const inviteOnWhatsApp = (number: string) => {
    // Opened on the click itself (a tab opened after the request would be blocked), then pointed at WhatsApp.
    const tab = window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    invite.mutate(undefined, {
      onSuccess: ({ link }) => {
        const inClientLanguage = i18n.getFixedT(client.preferred_locale === 'hi' ? 'hi' : 'en')
        const message = inClientLanguage('practice.invite.whatsappMessage', { name: client.name, advocate: user?.name ?? '', phone: number, link })
        if (tab) tab.location.href = whatsAppUrl(number, message)
        else window.open(whatsAppUrl(number, message), '_blank', 'noopener')
      },
      onError: () => tab?.close(),
    })
  }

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
      <CardHeader title={t('practice.invite.title')} action={<PortalBadge status={status} />} />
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
              <li>{created.invitation.phone ? t('practice.invite.phoneHint', { phone: created.invitation.phone }) : t('practice.invite.shareHint')}</li>
            </ul>
          </div>
        ) : null}

        {canInvite && phone && !created ? <p className="text-sm text-muted">{t('practice.invite.phoneHint', { phone })}</p> : null}
        <div className="flex flex-wrap gap-2">
          {canInvite && phone ? (
            <Button icon={MessageCircle} loading={invite.isPending} onClick={() => inviteOnWhatsApp(phone)} data-testid="invite-whatsapp">
              {t('practice.invite.whatsapp')}
            </Button>
          ) : null}
          {canInvite ? (
            <Button
              variant={phone ? 'secondary' : 'primary'}
              icon={status === 'invited' || status === 'expired' ? Link2 : Send}
              loading={invite.isPending}
              onClick={() => invite.mutate()}
            >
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
