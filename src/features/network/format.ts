import type { TFunction } from 'i18next'
import type { AdvocateCard } from './types'

/** "Lucknow, Uttar Pradesh · 14 years" from what the advocate has filled in. */
export function advocateFacts(advocate: Pick<AdvocateCard, 'city' | 'state' | 'experience_years'>, t: TFunction): string {
  return [
    [advocate.city, advocate.state].filter(Boolean).join(', '),
    advocate.experience_years !== null && advocate.experience_years > 0 ? t('network.experience', { count: advocate.experience_years }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}
