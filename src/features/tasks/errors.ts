import type { TFunction } from 'i18next'
import { formError } from '@/features/auth/formErrors'

/** Form-level message for a failed task / hearing request (validation errors stay next to fields). */
export function requestError(error: unknown, t: TFunction): string | null {
  return formError(error, t('practice.saveError'), t('auth.networkError'))
}
