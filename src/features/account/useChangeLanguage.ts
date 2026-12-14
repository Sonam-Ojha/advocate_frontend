import { useTranslation } from 'react-i18next'
import { accountApi } from '@/features/auth/api'
import { useAuth } from '@/features/auth/context'

/**
 * Changes the interface language. Signed in, the choice is saved to the profile (`locale`) and follows
 * the user to other devices — the same path for the header switcher and Settings → Appearance.
 */
export function useChangeLanguage() {
  const { i18n } = useTranslation()
  const { user, setUser } = useAuth()
  return (code: string) => {
    void i18n.changeLanguage(code)
    if (user && user.locale !== code) {
      accountApi.updateProfile({ locale: code }).then(setUser, () => undefined)
    }
  }
}
