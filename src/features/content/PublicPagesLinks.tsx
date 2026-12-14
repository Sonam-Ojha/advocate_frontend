import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '@/routes/paths'
import { usePublicPages } from './queries'

/** Footer links to the published information pages (privacy policy, terms, …); nothing while loading or on an error. */
export function PublicPagesLinks() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'hi' ? 'hi' : 'en'
  const published = usePublicPages(locale).data?.items ?? []
  if (published.length === 0) return null

  return (
    <nav aria-label={t('publicPages.listLabel')} className="flex flex-wrap gap-x-4 gap-y-1">
      {published.map((page) => (
        <Link key={page.key} to={paths.publicPage(page.key)} className="hover:text-primary hover:underline">
          {page.title}
        </Link>
      ))}
    </nav>
  )
}
