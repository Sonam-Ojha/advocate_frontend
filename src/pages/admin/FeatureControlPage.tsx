import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Alert, PageHeader, TabPanel, Tabs } from '@/components/ui'
import { FeatureMatrixPanel } from '@/features/admin/control/FeatureMatrix'
import { FeatureHistory, FeatureList, FeaturePreview } from '@/features/admin/platform/FeatureControl'

const TABS = ['features', 'plans', 'history', 'preview'] as const
type Tab = (typeof TABS)[number]

/**
 * Super Admin: feature control (Phase 16, docs/FEATURE_CONTROL.md). The global switch and the "requires verification"
 * flag of each feature, overrides for one account, a role or a plan (optional expiry), the change history and a preview
 * of what one account has. Only features the server enforces can be switched; the others are shown read-only. Turning a
 * feature off never deletes data. Changes ask for the password again (handled by the API client).
 */
export function FeatureControlPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('tab') as Tab | null
  const tab: Tab = wanted && TABS.includes(wanted) ? wanted : 'features'
  const label = t('adminFeatures.tabs.label')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-features">
      <PageHeader title={t('adminFeatures.title')} description={t('adminFeatures.description')} />
      <Alert tone="info" title={t('adminFeatures.precedenceTitle')}>
        {t('adminFeatures.precedence')}
      </Alert>
      <Tabs
        label={label}
        value={tab}
        items={TABS.map((value) => ({ value, label: value === 'plans' ? t('adminControl.matrix.tab') : t(`adminFeatures.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'features' ? {} : { tab: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'features' ? <FeatureList /> : tab === 'plans' ? <FeatureMatrixPanel /> : tab === 'history' ? <FeatureHistory /> : <FeaturePreview />}
      </TabPanel>
    </div>
  )
}
