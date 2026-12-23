import { useMutation } from '@tanstack/react-query'
import { LogIn, Smartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, Checkbox, Input } from '@/components/ui'
import { authApi } from '@/features/auth/api'
import { useAuth } from '@/features/auth/context'
import { fieldErrors, formError, safeRedirect } from '@/features/auth/formErrors'
import { OtpCodeField } from '@/features/auth/OtpCodeField'
import { SessionEndedNotice } from '@/features/auth/SessionEndedNotice'
import { useOtpRequest } from '@/features/auth/useOtpRequest'
import { usePublicConfig } from '@/features/system/queries'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'
import { AuthHeader } from './AuthHeader'

/** A mobile number: digits with an optional leading + and spaces, dashes or brackets. Anything else is read as an email. */
const PHONE_PATTERN = /^\+?[\d\s()-]*\d[\d\s()-]*$/

export function LoginPage() {
  const { t } = useTranslation()
  const auth = usePublicConfig().data?.auth
  const emailEnabled = auth?.email_password_enabled ?? true
  const otpEnabled = auth?.mobile_otp_enabled ?? true
  // Keep ?redirect= when switching to registration.
  const redirect = useSearchParams()[0].get('redirect')
  const registerTo = redirect ? `${paths.register}?redirect=${encodeURIComponent(redirect)}` : paths.register

  return (
    <div className="flex flex-col gap-6">
      <AuthHeader title={t('auth.signInTitle')} subtitle={t('auth.signInSubtitle')} />
      <SessionEndedNotice />

      {!emailEnabled && !otpEnabled ? (
        <Alert tone="warning">{t('auth.methodsDisabled')}</Alert>
      ) : (
        <SignInForm emailEnabled={emailEnabled} otpEnabled={otpEnabled} otpLength={auth?.otp_length ?? 6} />
      )}

      <p className="border-t border-border pt-5 text-center text-sm text-muted">
        {t('auth.noAccount')}{' '}
        <Link to={registerTo} className="font-medium text-primary hover:underline">
          {t('auth.createAccount')}
        </Link>
      </p>
    </div>
  )
}

/**
 * The form's error. A client is refused on the website (403 `client_app_only`: clients sign in in the mobile app only, #198), so
 * that refusal points to the app instead of reading like a failed sign-in.
 */
function SignInError({ error, message }: { error: unknown; message: string | null }) {
  const { t } = useTranslation()
  if (error instanceof ApiError && error.code === 'client_app_only') {
    return (
      <div data-testid="sign-in-client-app">
        <Alert tone="info" role="alert" title={t('clientApp.title')}>
          {t('clientApp.signInRefused')}
        </Alert>
      </div>
    )
  }
  // Phone OTP for a Super Admin: the console opens with email and password on this same form.
  if (error instanceof ApiError && error.code === 'admin_sign_in_required') {
    return (
      <div data-testid="sign-in-admin">
        <Alert tone="info" role="alert">
          {t('auth.adminUseEmail')}
        </Alert>
      </div>
    )
  }
  if (!message) return null

  return (
    <Alert tone="danger" role="alert">
      {message}
    </Alert>
  )
}

/**
 * One field for an email or a mobile number. An email signs in with its password, for advocates and the Super Admin
 * alike: the server checks the password first and answers `admin_sign_in_required` for a Super Admin, so the same
 * details then go to the admin sign-in (its own stricter endpoint, web session only) and the console opens. A mobile
 * number gets a one-time code instead. With only one method enabled the field takes only that kind of identifier.
 */
function SignInForm({ emailEnabled, otpEnabled, otpLength }: { emailEnabled: boolean; otpEnabled: boolean; otpLength: number }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [code, setCode] = useState('')
  const otp = useOtpRequest('login')

  const looksLikePhone = PHONE_PATTERN.test(identifier.trim())
  const usePhone = !emailEnabled || (otpEnabled && looksLikePhone)
  const email = identifier.trim()

  const admin = useMutation({
    mutationFn: authApi.adminLogin,
    onSuccess: (result) => {
      setPassword('')
      setUser(result.user)
      navigate(safeRedirect(params.get('redirect'), paths.admin.root) ?? paths.admin.root, { replace: true })
    },
  })
  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: ({ user }) => setUser(user),
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'admin_sign_in_required') admin.mutate({ email, password })
    },
  })
  const verify = useMutation({
    mutationFn: authApi.otpLogin,
    onSuccess: ({ user }) => setUser(user),
  })

  const failed = usePhone
    ? (verify.error ?? otp.error)
    : (admin.error ?? (login.error instanceof ApiError && login.error.code === 'admin_sign_in_required' ? null : login.error))
  const errors = fieldErrors(failed)
  const message = formError(failed, t('auth.genericError'), t('auth.networkError'))

  const label = !otpEnabled ? t('auth.email') : !emailEnabled ? t('auth.phone') : t('auth.identifier')
  const hint = !otpEnabled ? undefined : !emailEnabled ? t('auth.phoneHint') : t('auth.identifierHint')

  const changeIdentifier = (value: string) => {
    setIdentifier(value)
    login.reset()
    admin.reset()
    otp.reset()
    verify.reset()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (usePhone) {
      if (otp.sent) verify.mutate({ phone: otp.sent.phone, code })
      else otp.send(identifier.trim())
      return
    }
    admin.reset()
    login.mutate({ email, password, remember })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <SignInError error={failed} message={message} />
      {usePhone && otp.sent ? (
        <OtpCodeField
          sent={otp.sent}
          length={otpLength}
          code={code}
          onCodeChange={setCode}
          error={errors.code}
          resendIn={otp.resendIn}
          resending={otp.sending}
          onResend={() => otp.send(otp.sent!.phone)}
          onChangeNumber={() => {
            otp.reset()
            verify.reset()
            setCode('')
          }}
        />
      ) : (
        <Input
          label={label}
          hint={hint}
          type={!emailEnabled ? 'tel' : !otpEnabled ? 'email' : 'text'}
          inputMode={!emailEnabled ? 'tel' : 'email'}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={identifier}
          onChange={(event) => changeIdentifier(event.target.value)}
          error={usePhone ? errors.phone : errors.email}
          required
        />
      )}
      {usePhone ? null : (
        <>
          <Input
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
            required
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Checkbox label={t('auth.remember')} checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            <Link to={paths.forgotPassword} className="text-sm font-medium text-primary hover:underline">
              {t('auth.forgot')}
            </Link>
          </div>
        </>
      )}
      {usePhone ? (
        <Button type="submit" icon={otp.sent ? LogIn : Smartphone} loading={otp.sent ? verify.isPending : otp.sending} block>
          {otp.sent ? t('auth.verifySignIn') : t('auth.sendCode')}
        </Button>
      ) : (
        <Button type="submit" icon={LogIn} loading={login.isPending || admin.isPending} block>
          {t('auth.submitSignIn')}
        </Button>
      )}
    </form>
  )
}
