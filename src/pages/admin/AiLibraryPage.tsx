import { useTranslation } from 'react-i18next'
import { Alert, PageHeader } from '@/components/ui'
import { LibraryEntries } from '@/features/ai/adminLibrary/Entries'
import { ImportCard } from '@/features/ai/adminLibrary/ImportCard'
import { LibraryOverview } from '@/features/ai/adminLibrary/Overview'
import { LibraryRuns } from '@/features/ai/adminLibrary/Runs'
import { PublicationSummary } from '@/features/ai/adminLibrary/Workflow'
import { useAdminLibraryImportOptions, useAdminLibraryOverview } from '@/features/ai/adminQueries'

/**
 * Super Admin: legal reference library (Phase 10 and the Indian legal knowledge base,
 * docs/LEGAL_KNOWLEDGE_BASE.md). What is really in the library, bulk import (prepared
 * JSON, court judgments from the open datasets, official act links), update checks,
 * the search index and the history of every run. Nothing is pre-loaded, and an act
 * whose text was not imported is shown as a link only. Phase 16: entries are drafts, published
 * or archived (only published ones are used by the assistant), imports can be previewed first,
 * and controls follow the admin's `legal.*` permissions.
 */
export function AiLibraryPage() {
  const { t } = useTranslation()
  const overview = useAdminLibraryOverview()
  const options = useAdminLibraryImportOptions(true)

  return (
    <div className="flex flex-col gap-6" data-testid="admin-ai-library">
      <PageHeader title={t('adminAi.library.title')} description={t('adminAi.library.description')} />
      <Alert tone="info" title={t('adminAi.library.sourcesTitle')}>
        <span data-testid="library-sources-note">{t('adminAi.library.sourcesNote')}</span>
      </Alert>
      <PublicationSummary overview={overview.data} />
      <LibraryOverview />
      <ImportCard options={options.data} overview={overview.data} />
      <LibraryEntries />
      <LibraryRuns live={Boolean(overview.data?.active_run)} courts={options.data?.high_courts ?? []} />
    </div>
  )
}
