import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, Copy, Download, KeyRound, LifeBuoy, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Checkbox, Input, SkeletonRows } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import type { AuthUser } from '@/features/auth/types'
import { ApiError, saveBlob } from '@/lib/api/client'
import { groupKey, useCopy } from './format'
import { twoFactorApi } from './queries'
import { QrCode } from './QrCode'

const CODE_LENGTH = 6

/**
 * The code step after the password (Phase 19, D2): a 6-digit code from the authenticator app, or one of the recovery codes.
 * A wrong code answers 422 `two_factor_invalid_code`; five in a row raise a security alert on the server.
 */
export function TwoFactorChallenge({ onVerified, onCancel }: { onVerified: (user: AuthUser) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const [recovery, setRecovery] = useState(false)
  const [code, setCode] = useState('')
  const verify = useMutation({
    mutationFn: twoFactorApi.verify,
    onSuccess: (result) => onVerified(result.user),
  })
  const errors = fieldErrors(verify.error)
  const failure = errors.code ? null : formError(verify.error, t('auth.genericError'), t('auth.networkError'))
  const clean = recovery ? code.trim() : code.replace(/\D/g, '')
  const ready = recovery ? clean.length >= 6 : clean.length === CODE_LENGTH

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    verify.mutate(recovery ? { recovery_code: clean } : { code: clean })
  }
  const switchMode = () => {
    setRecovery(!recovery)
    setCode('')
    verify.reset()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="two-factor-challenge">
      <Alert tone="info" role="status">
        {recovery ? t('adminSecurity.challenge.recoveryHelp') : t('adminSecurity.challenge.help')}
      </Alert>
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {recovery ? (
        <Input
          key="recovery"
          label={t('adminSecurity.challenge.recoveryCode')}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          error={errors.code}
          maxLength={32}
          autoFocus
          required
        />
      ) : (
        <Input
          key="code"
          label={t('adminSecurity.challenge.code')}
          hint={t('adminSecurity.challenge.codeHint')}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          error={errors.code}
          maxLength={CODE_LENGTH}
          inputClassName="tracking-[0.4em]"
          autoFocus
          required
        />
      )}
      <Button type="submit" icon={ShieldCheck} loading={verify.isPending} disabled={!ready} block>
        {t('adminSecurity.challenge.submit')}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" icon={recovery ? KeyRound : LifeBuoy} onClick={switchMode}>
          {recovery ? t('adminSecurity.challenge.useApp') : t('adminSecurity.challenge.useRecovery')}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('adminSecurity.cancelSignIn')}
        </Button>
      </div>
    </form>
  )
}

/**
 * First two-factor setup (Phase 19, D1): a new secret from the server, shown as a QR code and as a setup key, confirmed with
 * a code from the app. The server answers with ten recovery codes (shown once) and the console is open.
 */
export function TwoFactorSetupFlow({
  onConfirmed,
  onAlreadyEnabled,
  onCancel,
}: {
  onConfirmed: (result: { user: AuthUser; codes: string[] }) => void
  onAlreadyEnabled: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const copy = useCopy()
  const [code, setCode] = useState('')
  const setup = useQuery({
    queryKey: ['admin-two-factor-setup'],
    queryFn: twoFactorApi.setup,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const confirm = useMutation({
    mutationFn: twoFactorApi.confirm,
    onSuccess: (result) => onConfirmed({ user: result.user, codes: result.recovery_codes }),
    onError: (error) => {
      // The setup was lost (another tab confirmed or restarted it): start again with a new secret.
      if (error instanceof ApiError && error.code === 'two_factor_setup_missing') void setup.refetch()
    },
  })
  const errors = fieldErrors(confirm.error)
  const failure = errors.code ? null : formError(confirm.error, t('auth.genericError'), t('auth.networkError'))

  if (setup.error instanceof ApiError && setup.error.code === 'two_factor_already_enabled') {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="info" role="status">
          {setup.error.message}
        </Alert>
        <Button onClick={onAlreadyEnabled} block>
          {t('adminSecurity.setup.enterCode')}
        </Button>
      </div>
    )
  }
  if (setup.isPending) return <SkeletonRows rows={3} avatar={false} label={t('adminSecurity.setup.loading')} />
  if (setup.isError) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="danger" role="alert">
          {formError(setup.error, t('auth.genericError'), t('auth.networkError'))}
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void setup.refetch()}>{t('adminSecurity.retry')}</Button>
          <Button variant="ghost" onClick={onCancel}>
            {t('adminSecurity.cancelSignIn')}
          </Button>
        </div>
      </div>
    )
  }

  const data = setup.data
  const ready = code.length === CODE_LENGTH
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready) confirm.mutate(code)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate data-testid="two-factor-setup">
      <Alert tone="info" role="status" title={t('adminSecurity.setup.title')}>
        {t('adminSecurity.setup.intro')}
      </Alert>
      <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm text-foreground">
        <li>{t('adminSecurity.setup.stepApp')}</li>
        <li className="flex flex-col gap-3">
          <span>{t('adminSecurity.setup.stepScan')}</span>
          <QrCode value={data.otpauth_uri} label={t('adminSecurity.setup.qrLabel', { account: data.account })} className="h-48 w-48 self-center rounded-control sm:self-start" />
          <span className="text-muted-strong">{t('adminSecurity.setup.orKey')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 rounded-control bg-surface-muted px-3 py-2 font-mono text-sm break-all text-foreground" data-testid="two-factor-key">
              {groupKey(data.secret)}
            </code>
            <Button type="button" variant="secondary" size="sm" icon={Copy} onClick={() => void copy(data.secret, t('adminSecurity.setup.key'))}>
              {t('adminSecurity.setup.copyKey')}
            </Button>
          </div>
          <span className="text-xs text-muted">{t('adminSecurity.setup.accountLine', { issuer: data.issuer, account: data.account })}</span>
        </li>
        <li className="flex flex-col gap-3">
          <span>{t('adminSecurity.setup.stepConfirm')}</span>
          {failure ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <Input
            label={t('adminSecurity.challenge.code')}
            hint={t('adminSecurity.challenge.codeHint')}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
            error={errors.code}
            maxLength={CODE_LENGTH}
            inputClassName="tracking-[0.4em]"
            required
          />
        </li>
      </ol>
      <Button type="submit" icon={ShieldCheck} loading={confirm.isPending} disabled={!ready} block>
        {t('adminSecurity.setup.submit')}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onCancel} className="self-start">
        {t('adminSecurity.cancelSignIn')}
      </Button>
    </form>
  )
}

/**
 * Recovery codes, shown once (after setup or after new codes were made): copy, download as a text file, and a confirmation
 * that they were saved before going on.
 */
export function RecoveryCodesPanel({ codes, continueLabel, onContinue }: { codes: string[]; continueLabel: string; onContinue: () => void }) {
  const { t } = useTranslation()
  const copy = useCopy()
  const [saved, setSaved] = useState(false)
  const text = codes.join('\n')
  const download = () =>
    saveBlob({ blob: new Blob([`${t('adminSecurity.codes.fileHeading')}\n\n${text}\n`], { type: 'text/plain' }), filename: null }, 'recovery-codes.txt')

  return (
    <div className="flex flex-col gap-4" data-testid="recovery-codes">
      <Alert tone="warning" role="status" title={t('adminSecurity.codes.title')}>
        {t('adminSecurity.codes.help')}
      </Alert>
      <ul className="grid grid-cols-1 gap-2 rounded-control border border-border bg-surface-muted p-4 font-mono text-sm text-foreground sm:grid-cols-2" aria-label={t('adminSecurity.codes.title')}>
        {codes.map((value) => (
          <li key={value} className="break-all">
            {value}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" icon={Copy} onClick={() => void copy(text, t('adminSecurity.codes.what'))}>
          {t('adminSecurity.codes.copy')}
        </Button>
        <Button type="button" variant="secondary" size="sm" icon={Download} onClick={download}>
          {t('adminSecurity.codes.download')}
        </Button>
      </div>
      <Checkbox label={t('adminSecurity.codes.saved')} checked={saved} onChange={(e) => setSaved(e.target.checked)} />
      <Button type="button" icon={Check} disabled={!saved} onClick={onContinue} block>
        {continueLabel}
      </Button>
    </div>
  )
}
