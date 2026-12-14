import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import type { AppealStatus, ModAppeal, ModPriority } from './types'

export function reportStatusTone(status: string): Tone {
  return status === 'open' ? 'warning' : status === 'actioned' ? 'danger' : 'neutral'
}

export const PRIORITY_TONE: Record<ModPriority, Tone> = { urgent: 'danger', high: 'warning', normal: 'primary', low: 'neutral' }
export const APPEAL_TONE: Record<AppealStatus, Tone> = { pending: 'warning', upheld: 'neutral', overturned: 'success', withdrawn: 'neutral' }

/** A moderation action's label: the Phase 14 labels, then the Phase 16 ones (appeal decisions), else the raw value. */
export function actionLabel(t: TFunction, action: string): string {
  return t([`moderation.actions.${action}`, `adminModerationQueue.actions.${action}`], { defaultValue: action })
}

/** "Restriction: Community" / "Removed post". */
export function subjectLine(t: TFunction, appeal: ModAppeal): string {
  const subject = appeal.subject
  if (appeal.subject_type === 'restriction') {
    const kind = subject && 'kind' in subject ? t(`moderation.restrictionKinds.${subject.kind}`) : null
    return kind ? t('adminModerationQueue.appeals.restrictionOf', { kind }) : t('adminModerationQueue.appeals.subjects.restriction')
  }
  const type = subject && 'content_type' in subject ? subject.content_type : null
  return type ? t('adminModerationQueue.appeals.removalOf', { type: t(`moderation.subjects.${type}`, { defaultValue: type }) }) : t('adminModerationQueue.appeals.subjects.action')
}
