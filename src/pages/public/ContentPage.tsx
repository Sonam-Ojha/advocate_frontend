import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Card, EmptyState, QueryStates } from '@/components/ui'
import { CMS_PAGE_KEYS, type CmsPageKey } from '@/features/admin/content/types'
import { PlainText } from '@/features/content/components'
import { usePublicPage } from '@/features/content/queries'
import { formatDateTime } from '@/features/dashboard/format'
import { ApiError } from '@/lib/api/client'
import { NotFoundPage } from './StatusPages'

/**
 * Phase 16: a published content page (FAQ, help, about, contact, privacy, terms, instructions, disclaimer), public. Only the
 * published version comes from the API; the text is shown as plain paragraphs (never as HTML). A page in Hindi falls back
 * to English when no Hindi text was published, and says so.
 */
export function ContentPage() {
  const { key = '' } = useParams()
  if (!(CMS_PAGE_KEYS as readonly string[]).includes(key)) return <NotFoundPage />
  return <PublishedPage pageKey={key as CmsPageKey} />
}

function PublishedPage({ pageKey }: { pageKey: CmsPageKey }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'hi' ? 'hi' : 'en'
  const query = usePublicPage(pageKey, locale)
  const page = query.data

  if (!page) {
    if (query.isError && query.error instanceof ApiError && query.error.status === 404) {
      return (
        <Card>
          <EmptyState icon={FileText} tone="neutral" as="h1" title={t('publicPages.notPublishedTitle')} description={t('publicPages.notPublished')} />
        </Card>
      )
    }
    return <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  }

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6" data-testid="content-page" lang={page.content_locale}>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight break-words text-foreground">{page.title}</h1>
        {page.published_at ? (
          <p className="text-sm text-muted-strong">{t('publicPages.updated', { date: formatDateTime(page.published_at, i18n.resolvedLanguage) })}</p>
        ) : null}
        {page.content_locale !== page.requested_locale ? <p className="text-sm text-muted-strong">{t('publicPages.englishOnly')}</p> : null}
      </header>
      <PlainText text={page.body} className="text-base leading-7" />
    </article>
  )
}
