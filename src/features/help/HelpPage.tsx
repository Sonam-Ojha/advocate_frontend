import { BookOpen, ChevronDown, Mail, Newspaper, PlayCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, ButtonLink, Card, CardBody, CardHeader, PageHeader } from '@/components/ui'
import { useBranding } from '@/features/branding/context'
import { SupportLinksCard } from '@/features/content/SupportLinksCard'
import { ReplayOnboardingButton } from '@/features/onboarding/ReplayOnboarding'
import { paths } from '@/routes/paths'

const ADVOCATE_TOPICS = ['gettingStarted', 'casesClients', 'hearings', 'documents', 'legalAi', 'chat', 'finance', 'subscription', 'privacy', 'accessibility'] as const
const CLIENT_TOPICS = ['clientStart', 'clientCases', 'clientDocuments', 'clientChat', 'clientFees', 'privacy', 'accessibility'] as const

/**
 * Help and support (Phase 15, D13): short translated help topics, the support email when the
 * deployment has one (`BRAND_SUPPORT_EMAIL` through the public config), the community guidelines and
 * the onboarding replay. Phase 16: support tickets, feedback, announcements and published pages (`SupportLinksCard`).
 */
export function HelpPage({ portal }: { portal: 'advocate' }) {
  const { t } = useTranslation()
  const { supportEmail, appName } = useBranding()
  const topics = portal === 'advocate' ? ADVOCATE_TOPICS : CLIENT_TOPICS

  return (
    <div className="flex flex-col gap-6" data-testid="help-page">
      <PageHeader title={t('help.title')} description={t('help.description', { app: appName })} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" role="region" aria-labelledby="help-topics">
          <CardHeader id="help-topics" title={t('help.topicsTitle')} description={t('help.topicsDescription')} />
          <CardBody className="flex flex-col gap-2">
            {topics.map((topic) => (
              <details key={topic} className="group rounded-control border border-border bg-surface open:bg-surface-muted">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  <BookOpen size={18} aria-hidden className="shrink-0 text-primary" />
                  <span className="flex-1">{t(`help.topics.${topic}.title`)}</span>
                  <ChevronDown size={16} aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-4 pb-4 pl-11 text-sm leading-6 text-muted-strong">{t(`help.topics.${topic}.body`)}</p>
              </details>
            ))}
          </CardBody>
        </Card>
        <div className="flex flex-col gap-6">
          <SupportLinksCard portal={portal} />
          <Card role="region" aria-labelledby="help-support">
            <CardHeader id="help-support" title={t('help.supportTitle')} />
            <CardBody className="flex flex-col gap-3">
              {supportEmail ? (
                <>
                  <p className="text-sm text-muted-strong">{t('help.supportBody')}</p>
                  <a href={`mailto:${supportEmail}`} className="inline-flex items-center gap-2 text-sm font-medium break-all text-primary hover:underline">
                    <Mail size={16} aria-hidden className="shrink-0" />
                    {supportEmail}
                  </a>
                </>
              ) : (
                <Alert tone="info">{t('help.noSupportEmail')}</Alert>
              )}
            </CardBody>
          </Card>
          <Card role="region" aria-labelledby="help-tour">
            <CardHeader id="help-tour" title={t('onboarding.replayTitle')} description={t('onboarding.replayDescription')} />
            <CardBody>
              <ReplayOnboardingButton portal={portal} icon={PlayCircle} />
            </CardBody>
          </Card>
          {portal === 'advocate' ? (
            <Card role="region" aria-labelledby="help-guidelines">
              <CardHeader id="help-guidelines" title={t('help.guidelinesTitle')} description={t('help.guidelinesBody')} />
              <CardBody>
                <ButtonLink to={paths.advocate.community()} variant="secondary" icon={Newspaper}>
                  {t('help.guidelinesLink')}
                </ButtonLink>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  )
}
