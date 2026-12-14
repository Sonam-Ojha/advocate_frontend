import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, KeyRound, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Input } from '@/components/ui'
import { authApi } from '@/features/auth/api'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { usePublicConfig } from '@/features/system/queries'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'
import { AuthHeader } from './AuthHeader'

function BackToSignIn() {
  const { t } = useTranslation()
  return (
    <ButtonLink to={paths.login} variant="ghost" icon={ArrowLeft} className="self-center">
      {t('auth.backToSignIn')}
    </ButtonLink>
  )
}

/** /forgot-password — always answers the same way, whether or not the email exists. */
export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const forgot = useMutation({ mutationFn: authApi.forgotPassword })
  const send = (event: FormEvent) => {
    event.preventDefault()
    forgot.mutate({ email })
  }
  const errors = fieldErrors(forgot.error)
  const message = formError(forgot.error, t('auth.genericError'), t('auth.networkError'))

  return (
    <div className="flex flex-col gap-6">
      <AuthHeader title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')} icon={KeyRound} />
      {forgot.isSuccess ? (
        <Alert tone="success" role="status">
          {t('auth.resetLinkSent')}
        </Alert>
      ) : (
        <form onSubmit={send} className="flex flex-col gap-4" noValidate>
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          <Input label={t('auth.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
          <Button type="submit" icon={Send} loading={forgot.isPending} block>
            {t('auth.sendLink')}
          </Button>
        </form>
      )}
      <BackToSignIn />
    </div>
  )
}

/** /reset-password?token=…&email=… — opened from the reset email. */
export function ResetPasswordPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const minPassword = usePublicConfig().data?.auth?.password_min_length ?? 8

  const reset = useMutation({ mutationFn: authApi.resetPassword })
  const errors = fieldErrors(reset.error)
  const message = formError(reset.error, t('auth.genericError'), t('auth.networkError'))
  const tokenRejected = reset.error instanceof ApiError && !!reset.error.errors?.email && !!token

  const submit = (event: FormEvent) => {
    event.preventDefault()
    reset.mutate({ token, email, password, password_confirmation: confirmation })
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeader title={t('auth.resetTitle')} icon={KeyRound} />
        <Alert tone="danger">{t('auth.resetInvalidLink')}</Alert>
        <ButtonLink to={paths.forgotPassword} block>
          {t('auth.requestNewLink')}
        </ButtonLink>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeader title={t('auth.resetTitle')} subtitle={t('auth.resetSubtitle')} icon={KeyRound} />
      {reset.isSuccess ? (
        <>
          <Alert tone="success" role="status">
            {t('auth.passwordResetDone')}
          </Alert>
          <ButtonLink to={paths.login} block>
            {t('auth.signInLink')}
          </ButtonLink>
        </>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          <Input label={t('auth.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
          <Input
            label={t('auth.newPassword')}
            hint={t('auth.passwordHint', { min: minPassword })}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            required
          />
          <Input
            label={t('auth.passwordConfirm')}
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            required
          />
          <Button type="submit" icon={KeyRound} loading={reset.isPending} block>
            {t('auth.submitReset')}
          </Button>
          {tokenRejected ? (
            <ButtonLink to={paths.forgotPassword} variant="secondary" block>
              {t('auth.requestNewLink')}
            </ButtonLink>
          ) : null}
        </form>
      )}
      <BackToSignIn />
    </div>
  )
}
