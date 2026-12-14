import { useTranslation } from 'react-i18next'

/** The server's reason for a figure it could not compute, in the UI language. */
export function useReasonText() {
  const { t } = useTranslation()
  return (reason: string | null | undefined) => (reason ? t(`adminRevenue.reasons.${reason}`, { defaultValue: reason }) : t('adminRevenue.reasons.unknown'))
}
