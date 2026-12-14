import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LogIn, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Input } from '@/components/ui'
import { adminSessionApi } from '@/features/admin/access'
import { setRecoveryHold } from '@/features/admin/security/recoveryHold'
import { RecoveryCodesPanel, TwoFactorChallenge, TwoFactorSetupFlow } from '@/features/admin/security/TwoFactorSteps'
import { authApi } from '@/features/auth/api'
import { authKeys, useAuth } from '@/features/auth/context'
import { fieldErrors, formError, safeRedirect } from '@/features/auth/formErrors'
import { SessionEndedNotice } from '@/features/auth/SessionEndedNotice'
import { settingsFor, type AuthUser } from '@/features/auth/types'
import { paths } from '@/routes/paths'
import { AuthHeader } from './AuthHeader'

type Step = 'password' | 'challenge' | 'setup' | 'codes'

/** Where the admin is in the sign-in: the server's state (`user.admin.two_factor`) unless this page already moved on. */
function stepFor(user: AuthUser | null, next: 'setup' | 'challenge' | null): Step {
  if (next) return next
  const state = user?.admin?.two_factor
  if (user?.admin && !user.admin.session_active && state?.pending) return state.enabled ? 'challenge' : 'setup'
  return 'password'
}

/**
 * /admin/login — Super Admin only. Separate endpoint with stricter rate limits; web session only (no mobile token, no
 * "remember me"). Phase 19 (D1–D2): the password alone never opens the console: the code from an authenticator app follows
 * (or a recovery code), and the first time the admin sets two-factor up (QR code + setup key, a code to confirm, then the
 * ten recovery codes once). An admin who reloads during the code step, or an advocate with console access whose password was
 * just checked, comes back to the same step.
 */
export function AdminLoginPage() {
  const { t } = useTranslation()
  const { setUser, user, signOut } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [next, setNext] = useState<'setup' | 'challenge' | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const step: Step = codes ? 'codes' : stepFor(user, next)
  // Phase 16: an advocate with admin access (or an admin whose console session ended) confirms the password here.
  const sessionNotice = step === 'password' && (params.get('reason') === 'session' || Boolean(user?.admin && !user.admin.session_active))
  const [email, setEmail] = useState(user?.email ?? '')
  const [password, setPassword] = useState('')

  const login = useMutation({
    mutationFn: authApi.adminLogin,
    onSuccess: (result) => {
      setPassword('')
      setNext(result.two_factor ?? null)
      setUser(result.user)
    },
  })
  const errors = fieldErrors(login.error)
  const message = formError(login.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    login.mutate({ email, password })
  }

  const enterConsole = () => {
    setRecoveryHold(false)
    navigate(safeRedirect(params.get('redirect'), paths.admin.root) ?? paths.admin.root, { replace: true })
  }

  /** Leaves the code step: an advocate keeps their advocate session; a pure admin account signs out. */
  const cancel = () => {
    setNext(null)
    setCodes(null)
    setRecoveryHold(false)
    if (user && user.roles.some((role) => role !== 'super_admin')) {
      void adminSessionApi
        .end()
        .catch(() => undefined)
        .finally(() => {
          void queryClient.invalidateQueries({ queryKey: authKeys.me })
          navigate(settingsFor(user), { replace: true })
        })
      return
    }
    void signOut().catch(() => undefined)
  }

  const subtitle =
    step === 'challenge'
      ? t('adminSecurity.challenge.subtitle')
      : step === 'setup'
        ? t('adminSecurity.setup.subtitle')
        : step === 'codes'
          ? t('adminSecurity.codes.subtitle')
          : t('auth.adminSubtitle')

  return (
    <div className="flex flex-col gap-6" data-auth="admin" data-step={step}>
      <AuthHeader title={step === 'password' ? t('auth.adminTitle') : t('adminSecurity.title')} subtitle={subtitle} icon={ShieldCheck} />
      {step === 'challenge' ? (
        <TwoFactorChallenge onVerified={setUser} onCancel={cancel} />
      ) : step === 'setup' ? (
        <TwoFactorSetupFlow
          onConfirmed={(result) => {
            // The console is open on the server; stay here until the recovery codes are saved.
            setRecoveryHold(true)
            setCodes(result.codes)
            setUser(result.user)
          }}
          onAlreadyEnabled={() => setNext('challenge')}
          onCancel={cancel}
        />
      ) : step === 'codes' && codes ? (
        <RecoveryCodesPanel codes={codes} continueLabel={t('adminSecurity.codes.enterConsole')} onContinue={enterConsole} />
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <SessionEndedNotice />
          {sessionNotice && !message ? (
            <Alert tone="info" role="status">
              {t('adminConsole.sessionNotice')}
            </Alert>
          ) : null}
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          <Input label={t('auth.email')} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
          <Input
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            required
          />
          <Button type="submit" icon={LogIn} loading={login.isPending} block>
            {t('auth.submitSignIn')}
          </Button>
        </form>
      )}
    </div>
  )
}
