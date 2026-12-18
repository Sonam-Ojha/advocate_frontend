import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import type { ModPriority } from './types'

export function reportStatusTone(status: string): Tone {
  return status === 'open' ? 'warning' : status === 'actioned' ? 'danger' : 'neutral'
}

export const PRIORITY_TONE: Record<ModPriority, Tone> = { urgent: 'danger', high: 'warning', normal: 'primary', low: 'neutral' }

/** A moderation action's label, else the raw value. */
export function actionLabel(t: TFunction, action: string): string {
  return t(`moderation.actions.${action}`, { defaultValue: action })
}
