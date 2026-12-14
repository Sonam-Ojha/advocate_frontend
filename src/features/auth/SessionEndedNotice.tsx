import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/ui'
import { useSessionEnded } from './sessionEnded'

/** Phase 19 (D3): the sign-in pages explain why the person was signed out. */
export function SessionEndedNotice() {
  const { t } = useTranslation()
  if (!useSessionEnded()) return null
  return (
    <Alert tone="info" role="status" title={t('accountSecurity.sessionEnded.title')}>
      <span data-testid="session-ended-notice">{t('accountSecurity.sessionEnded.body')}</span>
    </Alert>
  )
}
