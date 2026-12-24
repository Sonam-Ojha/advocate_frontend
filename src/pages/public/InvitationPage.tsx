import { MailX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Card, CardBody, EmptyState, SkeletonCard } from '@/components/ui'
import { ClientAppNotice } from '@/features/clientApp/ClientAppNotice'
import { formatDateTime } from '@/features/dashboard/format'
import { useInvitationPreview } from '@/features/practice/queries'

/**
 * Client invitation link (/invite/:token, public). Shows who invited the person and to which contact. There is no client
 * portal on the website (KNOWN_ISSUES #190): the client accepts in the mobile app (More → "Accept an invitation"), or
 * registers there with this link (also while client sign-up is closed, #186); an email match is verified first (#196).
 */
export function InvitationPage() {
  const { token = '' } = useParams()
  const { t, i18n } = useTranslation()
  const preview = useInvitationPreview(token)

  if (preview.isPending) {
    return <SkeletonCard label={t('practice.loading')} lines={4} className="mx-auto w-full max-w-xl" />
  }

  const data = preview.data
  if (!data) {
    return (
      <Card className="mx-auto w-full max-w-xl">
        <EmptyState icon={MailX} title={t('practice.invitation.invalidTitle')} description={t('practice.invitation.invalid')} as="h1" />
      </Card>
    )
  }

  const open = data.status === 'pending'

  return (
    <Card className="mx-auto w-full max-w-xl" data-testid="invitation-page">
      <CardBody className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('practice.invitation.title')}</h1>
          <p className="mt-2 text-sm text-muted">
            {data.practice_name && data.practice_name !== data.advocate_name
              ? t('practice.invitation.intro', { advocate: data.advocate_name ?? '', practice: data.practice_name })
              : t('practice.invitation.introAdvocate', { advocate: data.advocate_name ?? '' })}
          </p>
        </div>

        {!open ? (
          <Alert tone="warning" role="alert">
            {t(`practice.invitation.state_${data.status}`)}
          </Alert>
        ) : (
          <>
            <ul className="flex flex-col gap-1 rounded-control border border-border bg-background p-4 text-sm">
              <li>
                <span className="text-muted">{t('practice.invitation.for')}</span> <span className="font-medium text-foreground">{data.client_name}</span>
              </li>
              {data.phone_hint ? (
                <li>
                  <span className="text-muted">{t('practice.invitation.phone')}</span> <span className="text-foreground">{data.phone_hint}</span>
                </li>
              ) : null}
              {data.email_hint ? (
                <li>
                  <span className="text-muted">{t('practice.invitation.email')}</span> <span className="text-foreground">{data.email_hint}</span>
                </li>
              ) : null}
              <li className="text-xs text-muted">{t('practice.invitation.expires', { date: formatDateTime(data.expires_at, i18n.resolvedLanguage) })}</li>
            </ul>
            {data.phone_hint ? null : <p className="text-sm text-muted">{t('practice.invitation.matchHint')}</p>}

            <div className="border-t border-border pt-5" data-testid="invitation-app-steps">
              <ClientAppNotice headingLevel="h2" title={t('clientApp.invitationTitle')} body={t('clientApp.invitationBody')}>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
                  <li>{t('clientApp.steps.install')}</li>
                  {/* A mobile number: just sign in with it (2026-12-23). An email invitation still needs the link. */}
                  {data.phone_hint ? (
                    <li>{t('clientApp.invitationSteps.phone')}</li>
                  ) : (
                    <>
                      <li>{t('clientApp.invitationSteps.existing')}</li>
                      <li>{t('clientApp.invitationSteps.new')}</li>
                    </>
                  )}
                </ol>
              </ClientAppNotice>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  )
}
