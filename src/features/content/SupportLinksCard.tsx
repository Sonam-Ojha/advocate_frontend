import { FileText, LifeBuoy, Lightbulb, Megaphone, Vote } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, CardBody, CardHeader } from '@/components/ui'
import { paths } from '@/routes/paths'
import { usePublicPages } from './queries'
import type { ContentPortal } from './types'

/**
 * Phase 16 on the Help page: support tickets, feedback, announcements and the published information pages (only the
 * ones that have a published version; nothing is listed while loading or when the list cannot be fetched).
 */
export function SupportLinksCard({ portal }: { portal: ContentPortal }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'hi' ? 'hi' : 'en'
  const pages = usePublicPages(locale)
  const p = paths[portal]
  const published = pages.data?.items ?? []

  return (
    <Card role="region" aria-labelledby="help-requests" data-testid="support-links">
      <CardHeader id="help-requests" title={t('supportCenter.helpCardTitle')} description={t('supportCenter.helpCardBody')} />
      <CardBody className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={p.support} icon={LifeBuoy}>
            {t('supportCenter.title')}
          </ButtonLink>
          <ButtonLink to={p.feedback} variant="secondary" icon={Lightbulb}>
            {t('feedbackCenter.title')}
          </ButtonLink>
          <ButtonLink to={p.announcements} variant="ghost" icon={Megaphone}>
            {t('announcementsUser.title')}
          </ButtonLink>
          {/* Phase 18: the feature board (advocates on the website; clients use the app). */}
          {portal === 'advocate' ? (
            <ButtonLink to={paths.advocate.featureBoard} variant="ghost" icon={Vote}>
              {t('featureBoard.title')}
            </ButtonLink>
          ) : null}
        </div>
        {published.length > 0 ? (
          <nav aria-label={t('publicPages.listLabel')} className="flex flex-col gap-1 border-t border-border pt-3">
            {published.map((page) => (
              <Link key={page.key} to={paths.publicPage(page.key)} className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                <FileText size={16} aria-hidden className="shrink-0" />
                {page.title}
              </Link>
            ))}
          </nav>
        ) : null}
      </CardBody>
    </Card>
  )
}
