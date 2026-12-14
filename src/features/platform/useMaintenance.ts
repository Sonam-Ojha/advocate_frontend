import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePublicConfig } from '@/features/system/queries'
import { onMaintenance, type MaintenanceReport } from '@/lib/api/platform'

export interface MaintenanceState {
  message: string | null
  endsAt: string | null
}

/**
 * Phase 18 (D4): whether the maintenance screen replaces the portal page. Known from `/config` (`app.maintenance`) and from any
 * request the server refused with 503 `maintenance` while the page was open. A configuration fetched after that refusal and saying
 * maintenance is over wins. People with console access are let through by the server, so `active` is false for them.
 */
export function useMaintenance(active: boolean): MaintenanceState | null {
  const { i18n } = useTranslation()
  const config = usePublicConfig()
  // A refusal stands until a configuration newer than the one we had when it arrived says otherwise.
  const [reported, setReported] = useState<(MaintenanceReport & { configAt: number }) | null>(null)
  const configAt = useRef(config.dataUpdatedAt)
  useEffect(() => {
    configAt.current = config.dataUpdatedAt
  }, [config.dataUpdatedAt])

  useEffect(() => (active ? onMaintenance((report) => setReported({ ...report, configAt: configAt.current })) : undefined), [active])

  if (!active) return null
  const fromConfig = config.data?.app?.maintenance
  if (fromConfig?.enabled) {
    const message = i18n.resolvedLanguage === 'hi' ? fromConfig.message.hi || fromConfig.message.en : fromConfig.message.en
    return { message: message || null, endsAt: fromConfig.ends_at }
  }
  if (reported && (!fromConfig || config.dataUpdatedAt <= reported.configAt)) return { message: reported.message || null, endsAt: reported.endsAt }
  return null
}
