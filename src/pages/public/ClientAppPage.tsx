import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ButtonLink, Card, CardBody } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { ClientAppNotice } from '@/features/clientApp/ClientAppNotice'
import { paths } from '@/routes/paths'

/**
 * `/client-app` (KNOWN_ISSUES #190): there is no client portal on the website. A client who signs in here, or follows an
 * old `/client/…` link, lands on this page: it points to the mobile app and offers to sign out.
 */
export function ClientAppPage() {
  const { t } = useTranslation()
  const { user, signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  return (
    <Card className="mx-auto w-full max-w-xl" data-testid="client-app-page">
      <CardBody className="flex flex-col gap-5">
        <ClientAppNotice>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
            <li>{t('clientApp.steps.install')}</li>
            <li>{t('clientApp.steps.signIn')}</li>
            <li>{t('clientApp.steps.invitation')}</li>
            <li>{t('clientApp.steps.password')}</li>
          </ol>
        </ClientAppNotice>
        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row">
          {user ? (
            <Button
              variant="secondary"
              icon={LogOut}
              loading={signingOut}
              onClick={() => {
                setSigningOut(true)
                void signOut().finally(() => setSigningOut(false))
              }}
            >
              {t('clientApp.signOut')}
            </Button>
          ) : (
            <ButtonLink to={paths.home} variant="secondary">
              {t('auth.backHome')}
            </ButtonLink>
          )}
        </div>
      </CardBody>
    </Card>
  )
}
