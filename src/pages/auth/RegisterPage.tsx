import { useMutation } from '@tanstack/react-query'
import { Gift, Mail, Smartphone, UserPlus, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Alert, Button, Input, SegmentedControl } from '@/components/ui'
import { authApi, type SessionPayload } from '@/features/auth/api'
import { useAuth } from '@/features/auth/context'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { OtpCodeField } from '@/features/auth/OtpCodeField'
import { useOtpRequest } from '@/features/auth/useOtpRequest'
import { ClientAppNotice } from '@/features/clientApp/ClientAppNotice'
import { usePublicConfig } from '@/features/system/queries'
import { paths } from '@/routes/paths'
import { AuthHeader } from './AuthHeader'

type Method = 'email' | 'mobile'

/** A referral code from the URL: letters and digits only, upper case, at most 32 characters; null when nothing is left. */
function referralCodeFrom(value: string | null): string | null {
  const code = (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32)
  return code === '' ? null : code
}

/** "Clients use the mobile app", under the advocate form (KNOWN_ISSUES #190). */
function ClientHint() {
  const { t } = useTranslation()
  return (
    <p className="flex items-center gap-2 text-xs text-muted-strong" data-testid="register-client-hint">
      <UserRound size={14} aria-hidden className="shrink-0" />
      <span>
        {t('clientApp.registerHint')}{' '}
        <Link to={paths.clientApp} className="font-medium text-primary hover:underline">
          {t('clientApp.learnMore')}
        </Link>
      </span>
    </p>
  )
}

/**
 * Self-registration for advocates (professional details are optional unless the platform requires them). The website
 * has no client portal (KNOWN_ISSUES #190): clients register in the mobile app, so a client link (`?role=client`, or an
 * advocate's `?invitation=`) shows where to get the app instead of the form.
 */
export function RegisterPage() {
  const { t, i18n } = useTranslation()
  const { setUser } = useAuth()
  const config = usePublicConfig().data
  const auth = config?.auth
  const emailEnabled = auth?.email_password_enabled ?? true
  const otpEnabled = auth?.mobile_otp_enabled ?? true
  // Phase 18 (D6): the console's registration switch for advocates (`app.registration.advocates`) closes sign-ups here.
  const [params] = useSearchParams()
  const clientLink = params.get('role') === 'client' || params.has('invitation')
  const advocateOpen = (auth?.advocate_self_registration ?? true) && (config?.app?.registration.advocates ?? true)
  const verificationRequired = auth?.advocate_verification_required ?? false
  const otpLength = auth?.otp_length ?? 6
  const minPassword = auth?.password_min_length ?? 8

  const redirect = params.get('redirect')
  // Phase 17 group C: an invite link (`/register?ref=CODE`) passes its platform referral code with the registration.
  const referralCode = referralCodeFrom(params.get('ref'))
  const [choice, setChoice] = useState<Method>('email')
  const method: Method = !emailEnabled ? 'mobile' : !otpEnabled ? 'email' : choice

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [enrollmentNumber, setEnrollmentNumber] = useState('')
  const [barCouncil, setBarCouncil] = useState('')

  const otp = useOtpRequest('register')
  const onRegistered = ({ user }: SessionPayload) => setUser(user)
  const registerEmail = useMutation({ mutationFn: authApi.registerEmail, onSuccess: onRegistered })
  const registerMobile = useMutation({ mutationFn: authApi.registerMobile, onSuccess: onRegistered })

  const active = method === 'email' ? registerEmail : registerMobile
  const error = active.error ?? (method === 'mobile' ? otp.error : null)
  const errors = fieldErrors(error)
  const message = formError(error, t('auth.genericError'), t('auth.networkError'))

  const common = () => ({
    name,
    role: 'advocate' as const,
    locale: i18n.resolvedLanguage,
    enrollment_number: enrollmentNumber.trim() || null,
    bar_council: barCouncil.trim() || null,
    ...(referralCode ? { referral_code: referralCode } : {}),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (method === 'email') {
      registerEmail.mutate({ ...common(), email, password, password_confirmation: passwordConfirmation })
    } else if (!otp.sent) {
      otp.send(phone)
    } else {
      registerMobile.mutate({ ...common(), phone: otp.sent.phone, code, email: email.trim() || null })
    }
  }

  const switchMethod = (next: Method) => {
    setChoice(next)
    otp.reset()
    registerEmail.reset()
    registerMobile.reset()
  }

  if (clientLink) {
    return (
      <div className="flex flex-col gap-6" data-testid="client-register-notice">
        <ClientAppNotice title={t('clientApp.registerTitle')} body={t('clientApp.registerBody')}>
          {params.has('invitation') ? <Alert tone="info">{t('clientApp.invitationHint')}</Alert> : null}
        </ClientAppNotice>
      </div>
    )
  }

  if (!advocateOpen) {
    return (
      <div className="flex flex-col gap-6" data-testid="registration-closed">
        <AuthHeader title={t('auth.registerTitle')} />
        <Alert tone="warning">{t('platformNotice.advocateRegistrationClosed')}</Alert>
        <ClientHint />
      </div>
    )
  }

  if (!emailEnabled && !otpEnabled) {
    return (
      <div className="flex flex-col gap-6">
        <AuthHeader title={t('auth.registerTitle')} />
        <Alert tone="warning">{t('auth.methodsDisabled')}</Alert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeader title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')} />

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}


        {emailEnabled && otpEnabled ? (
          <SegmentedControl
            label={t('auth.methodLabel')}
            value={method}
            onChange={switchMethod}
            options={[
              { value: 'email', label: t('auth.methodEmail'), icon: Mail },
              { value: 'mobile', label: t('auth.methodMobile'), icon: Smartphone },
            ]}
          />
        ) : null}

        <Input label={t('auth.name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />

        {method === 'email' ? (
          <>
            <Input label={t('auth.email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
            <Input
              label={t('auth.password')}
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
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              error={errors.password_confirmation}
              required
            />
          </>
        ) : otp.sent ? (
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
              registerMobile.reset()
              setCode('')
            }}
          />
        ) : (
          <>
            <Input
              label={t('auth.phone')}
              hint={t('auth.phoneHint')}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={errors.phone}
              required
            />
            <Input label={t('auth.emailOptional')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
          </>
        )}

        <fieldset className="flex flex-col gap-3 rounded-control border border-border p-4">
          <legend className="px-1 text-sm font-semibold text-foreground">{t('auth.professionalTitle')}</legend>
          <p className="text-xs text-muted">{verificationRequired ? t('auth.professionalRequired') : t('auth.professionalOptional')}</p>
          <Input
            label={t('auth.enrollmentNumber')}
            value={enrollmentNumber}
            onChange={(e) => setEnrollmentNumber(e.target.value)}
            error={errors.enrollment_number}
            required={verificationRequired}
          />
          <Input
            label={t('auth.barCouncil')}
            value={barCouncil}
            onChange={(e) => setBarCouncil(e.target.value)}
            error={errors.bar_council}
            required={verificationRequired}
          />
        </fieldset>

        {referralCode ? (
          <p className="flex items-center gap-2 text-xs text-muted-strong" data-testid="referral-note">
            <Gift size={14} aria-hidden className="shrink-0" />
            <span>{t('platformReferrals.register.invited', { code: referralCode })}</span>
          </p>
        ) : null}

        <Button
          type="submit"
          icon={method === 'mobile' && !otp.sent ? Smartphone : UserPlus}
          loading={active.isPending || otp.sending}
          block
        >
          {method === 'email' ? t('auth.submitRegister') : otp.sent ? t('auth.registerWithCode') : t('auth.sendCode')}
        </Button>
        <ClientHint />
      </form>

      <p className="border-t border-border pt-5 text-center text-sm text-muted">
        {t('auth.haveAccount')}{' '}
        <Link to={redirect ? `${paths.login}?redirect=${encodeURIComponent(redirect)}` : paths.login} className="font-medium text-primary hover:underline">
          {t('auth.signInLink')}
        </Link>
      </p>
    </div>
  )
}
