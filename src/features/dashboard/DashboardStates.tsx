import { useTranslation } from 'react-i18next'
import { ErrorState, SkeletonDashboard } from '@/components/ui'

/** Dashboard placeholder while the payload loads (Phase 15 skeleton preset; same grid as the dashboards). */
export function DashboardLoading() {
  const { t } = useTranslation()
  return <SkeletonDashboard label={t('dashboard.loading')} />
}

/** The dashboard could not be loaded: plain-language message and Retry. */
export function DashboardError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const { t } = useTranslation()
  return <ErrorState title={t('dashboard.loadError')} onRetry={onRetry} retrying={retrying} />
}
