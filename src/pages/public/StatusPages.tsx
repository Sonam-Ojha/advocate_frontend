import { useEffect } from 'react'
import { ArrowLeft, SearchX, ShieldAlert, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { ButtonLink, Card, EmptyState, type Tone } from '@/components/ui'
import { reportCrash } from '@/lib/crashReporter'
import { paths } from '@/routes/paths'

function Message({ title, body, icon, tone }: { title: string; body: string; icon: LucideIcon; tone: Tone }) {
  const { t } = useTranslation()
  return (
    <Card className="mx-auto my-8 max-w-lg">
      <EmptyState
        as="h1"
        icon={icon}
        tone={tone}
        title={title}
        description={body}
        action={
          <ButtonLink to={paths.home} variant="secondary" icon={ArrowLeft}>
            {t('auth.backHome')}
          </ButtonLink>
        }
      />
    </Card>
  )
}

export function NotFoundPage() {
  const { t } = useTranslation()
  return <Message icon={SearchX} tone="primary" title={t('errors.notFoundTitle')} body={t('errors.notFoundBody')} />
}

export function ForbiddenPage() {
  const { t } = useTranslation()
  return <Message icon={ShieldAlert} tone="warning" title={t('errors.forbiddenTitle')} body={t('errors.forbiddenBody')} />
}

/** Router-level error boundary. */
export function RouteErrorPage() {
  const { t } = useTranslation()
  const error = useRouteError()
  // Phase 19 (D9): a crash caught here is reported (de-duplicated by the reporter); route responses (404, …) are not crashes.
  useEffect(() => {
    if (!isRouteErrorResponse(error)) reportCrash(error)
  }, [error])

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />
  }

  if (import.meta.env.DEV) {
    console.error(error)
  }

  return <Message icon={TriangleAlert} tone="danger" title={t('errors.genericTitle')} body={t('errors.genericBody')} />
}
