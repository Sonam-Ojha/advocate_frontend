import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { CalendarClock, History, LayoutGrid, ScanEye, type LucideIcon } from 'lucide-react'
import { Alert, CardChoices, PageHeader, type Tone } from '@/components/ui'
import { FeatureMatrixPanel } from '@/features/admin/control/FeatureMatrix'
import { FeatureHistory, FeatureList, FeaturePreview } from '@/features/admin/platform/FeatureControl'

const TABS = ['features', 'plans', 'history', 'preview'] as const
type Tab = (typeof TABS)[number]
const LOOK: Record<Tab, { icon: LucideIcon; tone: Tone }> = {
  features: { icon: LayoutGrid, tone: 'primary' },
  plans: { icon: CalendarClock, tone: 'success' },
  history: { icon: History, tone: 'warning' },
  preview: { icon: ScanEye, tone: 'accent' },
}

/**
 * Super Admin: feature control (Phase 16, docs/FEATURE_CONTROL.md). The global switch and the "requires verification"
 * flag of each feature, overrides for one account, a role or a plan (optional expiry), the change history and a preview
 * of what one account has. Only features the server enforces can be switched; the others are shown read-only. Turning a
 * feature off never deletes data. Changes ask for the password again (handled by the API client).
 */
export function FeatureControlPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  // `view`, not `tab`: this page is itself the Settings → Features tab (`?tab=features`).
  const wanted = params.get('view') as Tab | null
  const tab: Tab = wanted && TABS.includes(wanted) ? wanted : 'features'

  return (
    <div className="flex flex-col gap-6" data-testid="admin-features">
      <PageHeader title={t('adminFeatures.title')} />
      <Alert tone="info" title={t('adminFeatures.precedenceTitle')}>
        {t('adminFeatures.precedence')}
      </Alert>
      <CardChoices
        label={t('adminFeatures.tabs.label')}
        value={tab}
        items={TABS.map((value) => ({ value, ...LOOK[value], label: value === 'plans' ? t('adminControl.matrix.tab') : t(`adminFeatures.tabs.${value}`) }))}
        onChange={(value) => setParams(value === 'features' ? { tab: 'features' } : { tab: 'features', view: value }, { replace: true })}
      />
      {tab === 'features' ? <FeatureList /> : tab === 'plans' ? <FeatureMatrixPanel /> : tab === 'history' ? <FeatureHistory /> : <FeaturePreview />}
    </div>
  )
}
