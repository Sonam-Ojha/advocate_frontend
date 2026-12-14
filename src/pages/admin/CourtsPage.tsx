import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { PageHeader, TabPanel, Tabs } from '@/components/ui'
import { CourtDirectoryAdmin } from '@/features/courts/admin/Directory'
import { CourtMasterAdmin } from '@/features/courts/admin/Master'
import { CourtOverview } from '@/features/courts/admin/Overview'
import { CourtProviders } from '@/features/courts/admin/Providers'
import { CourtReportersAdmin, CourtReportsAdmin } from '@/features/courts/admin/Reporters'
import { CourtSettingsAdmin } from '@/features/courts/admin/Settings'

const TABS = ['overview', 'providers', 'master', 'directory', 'reporters', 'reports', 'settings'] as const
type CourtsTab = (typeof TABS)[number]

/**
 * Super Admin: court tracker (Phase 12) — usage counts, court data providers, the shared court directory,
 * who may report on the live board, report moderation and board settings. The tab lives in `?tab=`.
 * Account-level data only: never a case, a CNR number or a party. Phase 16 adds the court master data
 * (state → district → complex, CSV import with a preview); no court website or court API is called.
 */
export function CourtsPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab') as CourtsTab | null
  const tab: CourtsTab = wanted && TABS.includes(wanted) ? wanted : 'overview'
  const label = t('adminCourts.tabs.label')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-courts">
      <PageHeader title={t('adminCourts.title')} description={t('adminCourts.description')} />
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: value === 'master' ? t('adminCourtMaster.tab') : t(`adminCourts.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'overview' ? {} : { tab: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'overview' ? (
          <CourtOverview />
        ) : tab === 'providers' ? (
          <CourtProviders />
        ) : tab === 'master' ? (
          <CourtMasterAdmin />
        ) : tab === 'directory' ? (
          <CourtDirectoryAdmin />
        ) : tab === 'reporters' ? (
          <CourtReportersAdmin />
        ) : tab === 'reports' ? (
          <CourtReportsAdmin />
        ) : (
          <CourtSettingsAdmin />
        )}
      </TabPanel>
    </div>
  )
}
