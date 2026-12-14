import { useTranslation } from 'react-i18next'
import { useToast, type Tone } from '@/components/ui'
import type { AlertSeverity, AlertStatus } from './types'

export const SEVERITY_TONE: Record<AlertSeverity, Tone> = { low: 'neutral', medium: 'warning', high: 'danger' }
export const STATUS_TONE: Record<AlertStatus, Tone> = { open: 'danger', acknowledged: 'warning', resolved: 'success' }

/** A label from `adminSecurity.<group>.<key>`, or the key itself for a value this website does not know yet. */
export function useSecurityLabel() {
  const { t } = useTranslation()
  return (group: string, key: string | null | undefined) => (key ? t(`adminSecurity.${group}.${key}`, { defaultValue: key.replace(/_/g, ' ') }) : '—')
}

/** Copies text to the clipboard and says so (the clipboard may be unavailable, e.g. on plain http). */
export function useCopy() {
  const { t } = useTranslation()
  const toast = useToast()
  return async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.show({ title: t('adminSecurity.copied', { what }), tone: 'success' })
    } catch {
      toast.show({ title: t('adminSecurity.copyFailed'), tone: 'danger' })
    }
  }
}

/** The setup key in groups of four, as authenticator apps show it. */
export function groupKey(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim()
}
