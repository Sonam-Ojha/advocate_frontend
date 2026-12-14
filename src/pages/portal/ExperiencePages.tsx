import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui'
import { LibraryEntryPanel } from '@/features/ai/Grounding'
import { HelpPage } from '@/features/help/HelpPage'
import { NotificationCentre } from '@/features/notifications/NotificationCentre'
import { SearchResultsPage } from '@/features/search/SearchPage'
import { paths } from '@/routes/paths'

/** Phase 15 pages shared by the portals (lazy-loaded from routes.tsx). */
export const AdvocateSearchPage = () => <SearchResultsPage portal="advocate" />
export const AdvocateNotificationsPage = () => <NotificationCentre portal="advocate" />
export const AdminNotificationsPage = () => <NotificationCentre portal="admin" />
export const AdvocateHelpPage = () => <HelpPage portal="advocate" />

/** A legal library entry opened from search (advocates; read-only, Phase 15). */
export function AdvocateLibraryEntryPage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  return (
    <div className="flex flex-col gap-6">
      <PageHeader breadcrumbs={[{ label: t('search.pageTitle'), to: paths.advocate.search }]} title={t('search.types.library')} />
      <LibraryEntryPanel uuid={uuid} section={params.get('section') ?? ''} onClose={() => void navigate(-1)} />
    </div>
  )
}
