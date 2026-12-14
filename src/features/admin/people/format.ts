import { useTranslation } from 'react-i18next'
import type { Tone } from '@/components/ui'
import type { ActionField } from './components'
import type { AccountStatus, AdvocateVerificationState, DeletionRequestStatus, VerificationRequestStatus } from './types'

export const ACCOUNT_TONE: Record<AccountStatus, Tone> = { active: 'success', suspended: 'danger', deactivated: 'neutral' }
export const VERIFICATION_TONE: Record<AdvocateVerificationState, Tone> = { unverified: 'neutral', pending: 'warning', verified: 'success' }
export const REQUEST_TONE: Record<VerificationRequestStatus, Tone> = {
  submitted: 'warning',
  needs_info: 'accent',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}
export const DELETION_TONE: Record<DeletionRequestStatus, Tone> = { pending: 'warning', approved: 'success', declined: 'danger', cancelled: 'neutral' }

/** A translation when there is one, else the raw value (new server values stay readable). */
export function useLabel() {
  const { t, i18n } = useTranslation()
  return (prefix: string, value: string | null | undefined) => {
    if (value === null || value === undefined || value === '') return '—'
    const key = `${prefix}.${value.replace(/\./g, '_')}`
    return i18n.exists(key) ? t(key) : value
  }
}

/** The reason field every sensitive action asks for (3 characters or more; recorded in the audit log). */
export function reasonField(t: (key: string) => string): ActionField {
  return { name: 'reason', label: t('adminConsole.reason'), required: true, minLength: 3, hint: t('adminPeople.reasonHint') }
}
