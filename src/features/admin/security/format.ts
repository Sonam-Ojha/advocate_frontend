import { useTranslation } from 'react-i18next'
import type { Tone } from '@/components/ui'
import type { AlertSeverity, AlertStatus } from './types'

export const SEVERITY_TONE: Record<AlertSeverity, Tone> = { low: 'neutral', medium: 'warning', high: 'danger' }
export const STATUS_TONE: Record<AlertStatus, Tone> = { open: 'danger', acknowledged: 'warning', resolved: 'success' }

/** A label from `adminSecurity.<group>.<key>`, or the key itself for a value this website does not know yet. */
export function useSecurityLabel() {
  const { t } = useTranslation()
  return (group: string, key: string | null | undefined) => (key ? t(`adminSecurity.${group}.${key}`, { defaultValue: key.replace(/_/g, ' ') }) : '—')
}
