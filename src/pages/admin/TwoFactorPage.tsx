import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Fingerprint, KeyRound, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, ConfirmDialog, Dialog, PageHeader, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { Facts } from '@/features/admin/people/components'
import { TwoFactorBadge } from '@/features/admin/security/components'
import { twoFactorApi } from '@/features/admin/security/queries'
import { RecoveryCodesPanel } from '@/features/admin/security/TwoFactorSteps'
import { authKeys } from '@/features/auth/context'
import { formError } from '@/features/auth/formErrors'

/** Few enough recovery codes left to suggest making new ones. */
const LOW_CODES = 3

/**
 * Super Admin: my two-factor authentication (Phase 19, D1–D2). Status and recovery codes left come from `auth/me`
 * (`user.admin.two_factor`). New recovery codes need the password again; the old ones stop working and the new ones are shown
 * once. A lost authenticator: another admin's two-factor is reset by the Owner Admin; the Owner Admin's own on the server.
 */
export function TwoFactorPage() {
  const { t } = useTranslation()
  const { admin, isOwner } = useAdminAccess()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)
  const state = admin?.two_factor ?? null
  const regenerate = useMutation({
    mutationFn: twoFactorApi.recoveryCodes,
    onSuccess: (result) => {
      setConfirming(false)
      setCodes(result.data.recovery_codes)
      if (result.message) toast.show({ title: result.message, tone: 'success' })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
  const failure = formError(regenerate.error, t('auth.genericError'), t('auth.networkError'))
  const left = state?.recovery_codes_left ?? 0

  return (
    <div className="flex flex-col gap-6" data-testid="my-two-factor">
      <PageHeader title={t('adminSecurity.twoFactor.title')} description={t('adminSecurity.twoFactor.description')} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card role="region" aria-labelledby="two-factor-status">
          <CardHeader id="two-factor-status" title={t('adminSecurity.twoFactor.statusTitle')} action={state ? <TwoFactorBadge enabled={state.enabled} /> : undefined} />
          <CardBody className="flex flex-col gap-4">
            {!state ? (
              <Alert tone="info">{t('adminSecurity.twoFactor.unknown')}</Alert>
            ) : (
              <>
                <Facts
                  testId="two-factor-facts"
                  items={[
                    [t('adminSecurity.twoFactor.required'), state.required ? t('adminSecurity.twoFactor.requiredYes') : t('adminSecurity.twoFactor.requiredNo')],
                    [t('adminSecurity.twoFactor.method'), state.enabled ? t('adminSecurity.twoFactor.methodApp') : t('adminSecurity.twoFactor.notSetUp')],
                    [t('adminSecurity.twoFactor.codesLeft'), state.enabled ? String(left) : null],
                  ]}
                />
                {state.enabled && left <= LOW_CODES ? (
                  <Alert tone="warning" role="status">
                    {t('adminSecurity.twoFactor.lowCodes', { count: left })}
                  </Alert>
                ) : null}
              </>
            )}
            {failure ? (
              <Alert tone="danger" role="alert">
                {failure}
              </Alert>
            ) : null}
            {state?.enabled ? (
              <Button variant="secondary" icon={RefreshCw} className="self-start" onClick={() => setConfirming(true)}>
                {t('adminSecurity.twoFactor.regenerate')}
              </Button>
            ) : null}
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="two-factor-lost">
          <CardHeader id="two-factor-lost" title={t('adminSecurity.twoFactor.lostTitle')} />
          <CardBody className="flex flex-col gap-3 text-sm text-foreground">
            <p className="flex items-start gap-2">
              <KeyRound size={16} aria-hidden className="mt-0.5 shrink-0 text-muted" />
              {t('adminSecurity.twoFactor.lostRecovery')}
            </p>
            <p className="flex items-start gap-2">
              <Fingerprint size={16} aria-hidden className="mt-0.5 shrink-0 text-muted" />
              {isOwner ? t('adminSecurity.twoFactor.lostOwner') : t('adminSecurity.twoFactor.lostAdmin')}
            </p>
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirming}
        title={t('adminSecurity.twoFactor.regenerateTitle')}
        description={t('adminSecurity.twoFactor.regenerateHelp')}
        confirmLabel={t('adminSecurity.twoFactor.regenerateConfirm')}
        loading={regenerate.isPending}
        onConfirm={() => regenerate.mutate()}
        onCancel={() => setConfirming(false)}
      />
      <Dialog open={codes !== null} title={t('adminSecurity.twoFactor.newCodesTitle')} closeLabel={t('ui.close')} onClose={() => setCodes(null)} size="md">
        {codes ? <RecoveryCodesPanel codes={codes} continueLabel={t('adminSecurity.codes.done')} onContinue={() => setCodes(null)} /> : <span />}
      </Dialog>
    </div>
  )
}
