import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, EmptyState } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { systemKeys } from '@/features/system/queries'
import type { MaintenanceState } from './useMaintenance'

/** Shown in place of the page while maintenance is on (the shell, sign-out and language stay available). */
export function MaintenanceNotice({ state }: { state: MaintenanceState }) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [checking, setChecking] = useState(false)
  const check = () => {
    setChecking(true)
    void queryClient.invalidateQueries({ queryKey: systemKeys.config }).finally(() => {
      setChecking(false)
      void queryClient.invalidateQueries()
    })
  }
  return (
    <Card data-testid="maintenance-notice" role="region" aria-labelledby="maintenance-title">
      <EmptyState
        as="h1"
        icon={Wrench}
        tone="warning"
        title={<span id="maintenance-title">{t('platformNotice.maintenanceTitle')}</span>}
        description={
          <span className="flex flex-col gap-2">
            <span className="whitespace-pre-line">{state.message ?? t('platformNotice.maintenanceDefault')}</span>
            {state.endsAt ? <span>{t('platformNotice.maintenanceEnds', { date: formatDateTime(state.endsAt, i18n.resolvedLanguage) })}</span> : null}
            <span className="text-muted">{t('platformNotice.maintenanceSafe')}</span>
          </span>
        }
        action={
          <Button variant="secondary" icon={RefreshCw} loading={checking} onClick={check}>
            {t('platformNotice.checkAgain')}
          </Button>
        }
      />
    </Card>
  )
}
