import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, MailCheck, RotateCw, Send } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Input } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { usePublicConfig } from '@/features/system/queries'
import { ApiError } from '@/lib/api/client'
import { accountApi, type EmailCodeSent } from './api'
import { authKeys, useAuth } from './context'
import { fieldErrors, formError } from './formErrors'
import type { AuthUser } from './types'

/**
 * Proves ownership of the profile email with a one-time code (Phase 09).
 * Chamber invitations sent to an email address reach the account only once
 * that address is verified.
 */
export function EmailVerificationCard({ user }: { user: AuthUser }) {
  const { t, i18n } = useTranslation()
  const { setUser } = useAuth()
  const queryClient = useQueryClient()
  const length = usePublicConfig().data?.auth?.otp_length ?? 6
  const [sent, setSent] = useState<{ data: EmailCodeSent; message: string | null } | null>(null)
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [code, setCode] = useState('')
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    if (cooldownUntil === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [cooldownUntil])

  const send = useMutation({
    mutationFn: accountApi.sendEmailCode,
    onSuccess: (envelope) => {
      const at = Date.now()
      setSent({ data: envelope.data, message: envelope.message ?? null })
      setCode('')
      setNow(at)
      setCooldownUntil(at + envelope.data.resend_after * 1000)
    },
    onError: (error) => {
      // 429 email_code_cooldown says how long to wait; mirror it on the button.
      const retry = error instanceof ApiError ? Number(error.meta?.retry_after ?? 0) : 0
      if (retry > 0) {
        const at = Date.now()
        setNow(at)
        setCooldownUntil(at + retry * 1000)
      }
    },
  })

  const verify = useMutation({
    mutationFn: accountApi.verifyEmail,
    onSuccess: (envelope) => {
      setUser(envelope.data.user)
      setDone(envelope.message ?? t('account.emailVerification.verified'))
      setSent(null)
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })

  const resendIn = cooldownUntil ? Math.max(0, Math.ceil((cooldownUntil - now) / 1000)) : 0
  const sendError = formError(send.error, t('auth.genericError'), t('auth.networkError'))
  const verifyErrors = fieldErrors(verify.error)
  const verifyError = formError(verify.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (code.length < 4) return
    setDone(null)
    verify.mutate({ code })
  }

  return (
    <Card role="region" aria-labelledby="email-verification-heading" data-testid="email-verification">
      <CardHeader
        id="email-verification-heading"
        title={t('account.emailVerification.title')}
        description={t('account.emailVerification.description')}
        action={
          <Badge tone={user.email_verified_at ? 'success' : 'warning'} icon={user.email_verified_at ? BadgeCheck : undefined} data-testid="email-verification-status">
            {user.email_verified_at ? t('account.verified') : t('account.notVerified')}
          </Badge>
        }
      />
      <CardBody className="flex flex-col gap-4">
        {done ? (
          <Alert tone="success" role="status">
            {done}
          </Alert>
        ) : null}
        {user.email_verified_at ? (
          <p className="text-sm break-words text-foreground">
            {t('account.emailVerification.verifiedOn', {
              email: user.email,
              date: formatDateTime(user.email_verified_at, i18n.resolvedLanguage),
            })}
          </p>
        ) : (
          <>
            <p className="text-sm break-words text-foreground">{t('account.emailVerification.explain', { email: user.email })}</p>
            {sendError ? (
              <Alert tone="danger" role="alert">
                {sendError}
              </Alert>
            ) : null}
            {sent ? (
              <>
                <Alert tone="success" role="status">
                  {sent.message ?? t('account.emailVerification.sent')}
                </Alert>
                {sent.data.delivery === 'pending_provider' ? (
                  <Alert tone="warning" title={t('account.emailVerification.pendingTitle')}>
                    <span data-testid="email-pending-provider">{t('account.emailVerification.pendingBody')}</span>
                  </Alert>
                ) : null}
                {sent.data.test_code ? (
                  <Alert tone="warning" role="status" title={t('account.emailVerification.testTitle')}>
                    {t('account.emailVerification.testCode')}{' '}
                    <strong data-testid="email-test-code" className="font-semibold tracking-widest text-foreground">
                      {sent.data.test_code}
                    </strong>
                  </Alert>
                ) : null}
                <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                  {verifyError ? (
                    <Alert tone="danger" role="alert">
                      {verifyError}
                    </Alert>
                  ) : null}
                  <Input
                    label={t('account.emailVerification.code')}
                    hint={t('account.emailVerification.codeHint', { length })}
                    error={verifyErrors.code}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, length))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]*"
                    maxLength={length}
                    inputClassName="text-lg tracking-[0.5em]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" icon={MailCheck} loading={verify.isPending} disabled={code.length < 4}>
                      {t('account.emailVerification.verify')}
                    </Button>
                    <Button variant="ghost" icon={RotateCw} loading={send.isPending} disabled={resendIn > 0} onClick={() => send.mutate()}>
                      {resendIn > 0 ? t('auth.resendIn', { seconds: resendIn }) : t('auth.resend')}
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <Button icon={Send} className="self-start" loading={send.isPending} disabled={resendIn > 0} onClick={() => send.mutate()}>
                {resendIn > 0 ? t('auth.resendIn', { seconds: resendIn }) : t('account.emailVerification.send')}
              </Button>
            )}
          </>
        )}
      </CardBody>
    </Card>
  )
}
