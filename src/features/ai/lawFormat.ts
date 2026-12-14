import { useTranslation } from 'react-i18next'
import { formatDate } from '@/features/practice/format'
import type { AiLawStatus } from './types'

/** "Repealed with effect from 1 Jul 2024 by The Bharatiya Nyaya Sanhita, 2023." (empty when not repealed). */
export function useRepealLine() {
  const { t, i18n } = useTranslation()
  return (law: { status?: AiLawStatus | null; repealed_on?: string | null; repealed_by?: string | null }): string | null => {
    if (law.status !== 'repealed') return null
    const date = law.repealed_on ? formatDate(law.repealed_on, i18n.resolvedLanguage) : null
    if (date && law.repealed_by) return t('ai.law.repealedOnBy', { date, act: law.repealed_by })
    if (date) return t('ai.law.repealedOn', { date })
    return law.repealed_by ? t('ai.law.repealedBy', { act: law.repealed_by }) : t('ai.law.repealedPlain')
  }
}
