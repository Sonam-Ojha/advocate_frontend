import { useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Dialog, Input } from '@/components/ui'
import { authKeys } from '@/features/auth/context'
import { ApiError } from '@/lib/api/client'
import { setReauthHandler } from '@/lib/api/adminReauth'
import { adminSessionApi } from './access'

/**
 * Phase 16: asks for the password again when a sensitive admin action answers `reauth_required`; the API client then
 * repeats the request once. The password goes only to POST /admin/session/reauth and is cleared as soon as it is sent.
 */
export function ReauthDialog() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  useEffect(
    () =>
      setReauthHandler(
        () =>
          new Promise<boolean>((resolve) => {
            resolver.current = resolve
            setPassword('')
            setError(null)
            setOpen(true)
          }),
      ),
    [],
  )

  const finish = (ok: boolean) => {
    resolver.current?.(ok)
    resolver.current = null
    setPassword('')
    setOpen(false)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!password) return
    setBusy(true)
    setError(null)
    try {
      await adminSessionApi.reauth(password)
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
      finish(true)
    } catch (cause) {
      setPassword('')
      setError(cause instanceof ApiError && cause.code !== 'network_error' ? cause.message : t('auth.networkError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      size="sm"
      title={t('adminConsole.reauth.title')}
      description={t('adminConsole.reauth.description')}
      closeLabel={t('ui.close')}
      onClose={() => finish(false)}
    >
      <form onSubmit={submit} className="flex flex-col gap-4" data-testid="admin-reauth">
        {error ? (
          <Alert tone="danger" role="alert">
            {error}
          </Alert>
        ) : null}
        <Input
          label={t('auth.password')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => finish(false)}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" icon={ShieldCheck} loading={busy} disabled={!password}>
            {t('adminConsole.reauth.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
