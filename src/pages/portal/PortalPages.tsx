import { Construction } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, EmptyState, PageHeader } from '@/components/ui'

/**
 * Reserved page for a portal section (dashboard or module) that is planned
 * but not built yet. It renders a title and a plain "reserved" note; no
 * fake data is shown.
 */
export function PortalPlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t(titleKey)} />
      <Card>
        <EmptyState icon={Construction} title={t('dashboard.reservedTitle')} description={t('dashboard.placeholder')} />
      </Card>
    </div>
  )
}
