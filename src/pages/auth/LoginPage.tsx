import { useMutation } from '@tanstack/react-query'
import { LogIn, Mail, Smartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, Checkbox, Input, SegmentedControl } from '@/components/ui'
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

type Method = 'email' | 'mobile'

export function LoginPage() {
  const { t } = useTranslation()
  const auth = usePublicConfig().data?.auth
  const emailEnabled = auth?.email_password_enabled ?? true
  const otpEnabled = auth?.mobile_otp_enabled ?? true
  const [choice, setChoice] = useState<Method>('email')
  const method: Method = !emailEnabled ? 'mobile' : !otpEnabled ? 'email' : choice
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
        <>
          {emailEnabled && otpEnabled ? (
            <SegmentedControl
              label={t('auth.methodLabel')}
              value={method}
              onChange={setChoice}
              options={[
                { value: 'email', label: t('auth.methodEmail'), icon: Mail },
                { value: 'mobile', label: t('auth.methodMobile'), icon: Smartphone },
              ]}
            />
          ) : null}
          {method === 'email' ? <EmailSignIn /> : <MobileSignIn otpLength={auth?.otp_length ?? 6} />}
        </>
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
 * Email and password, for advocates and the Super Admin alike: the server checks the password first and answers
 * `admin_sign_in_required` for a Super Admin, so the same details then go to the admin sign-in (its own stricter
 * endpoint, web session only) and the console opens.
 */
function EmailSignIn() {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)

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
  const failed = admin.error ?? (login.error instanceof ApiError && login.error.code === 'admin_sign_in_required' ? null : login.error)
  const errors = fieldErrors(failed)
  const message = formError(failed, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    admin.reset()
    login.mutate({ email, password, remember })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <SignInError error={failed} message={message} />
      <Input
        label={t('auth.email')}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
        required
      />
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
      <Button type="submit" icon={LogIn} loading={login.isPending || admin.isPending} block>
        {t('auth.submitSignIn')}
      </Button>
    </form>
  )
}

function MobileSignIn({ otpLength }: { otpLength: number }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const otp = useOtpRequest('login')

  const verify = useMutation({
    mutationFn: authApi.otpLogin,
    onSuccess: ({ user }) => setUser(user),
  })

  const error = verify.error ?? otp.error
  const errors = fieldErrors(error)
  const message = formError(error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (otp.sent) verify.mutate({ phone: otp.sent.phone, code })
    else otp.send(phone)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <SignInError error={error} message={message} />
      {otp.sent ? (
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
          label={t('auth.phone')}
          hint={t('auth.phoneHint')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          error={errors.phone}
          required
        />
      )}
      <Button type="submit" icon={otp.sent ? LogIn : Smartphone} loading={otp.sent ? verify.isPending : otp.sending} block>
        {otp.sent ? t('auth.verifySignIn') : t('auth.sendCode')}
      </Button>
    </form>
  )
}
