import { useMutation } from '@tanstack/react-query'
import { LogIn, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Input } from '@/components/ui'
import { authApi } from '@/features/auth/api'
import { useAuth } from '@/features/auth/context'
import { fieldErrors, formError, safeRedirect } from '@/features/auth/formErrors'
import { SessionEndedNotice } from '@/features/auth/SessionEndedNotice'
import { paths } from '@/routes/paths'
import { AuthHeader } from './AuthHeader'

/**
 * /admin/login — Super Admin only. Separate endpoint with stricter rate limits; web session only (no mobile token, no
 * "remember me"). The password opens the console.
 */
export function AdminLoginPage() {
  const { t } = useTranslation()
  const { setUser, user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Phase 16: an advocate with admin access (or an admin whose console session ended) confirms the password here.
  const sessionNotice = params.get('reason') === 'session' || Boolean(user?.admin && !user.admin.session_active)
  const [email, setEmail] = useState(user?.email ?? '')
  const [password, setPassword] = useState('')

  const login = useMutation({
    mutationFn: authApi.adminLogin,
    onSuccess: (result) => {
      setPassword('')
      setUser(result.user)
      navigate(safeRedirect(params.get('redirect'), paths.admin.root) ?? paths.admin.root, { replace: true })
    },
  })
  const errors = fieldErrors(login.error)
  const message = formError(login.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    login.mutate({ email, password })
  }

  return (
    <div className="flex flex-col gap-6" data-auth="admin">
      <AuthHeader title={t('auth.adminTitle')} subtitle={t('auth.adminSubtitle')} icon={ShieldCheck} />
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
    </div>
  )
}
