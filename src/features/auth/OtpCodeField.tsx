import { RotateCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Input } from '@/components/ui'
import type { OtpSent } from './api'

interface OtpCodeFieldProps {
  sent: OtpSent
  length: number
  code: string
  onCodeChange: (code: string) => void
  error?: string
  resendIn: number
  resending: boolean
  onResend: () => void
  onChangeNumber: () => void
}

/** Code entry after a one-time code was sent: test-mode notice, code input, resend. */
export function OtpCodeField({ sent, length, code, onCodeChange, error, resendIn, resending, onResend, onChangeNumber }: OtpCodeFieldProps) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-4">
      {'test_code' in sent ? (
        <Alert tone="warning" title={t('auth.testModeTitle')} role="status">
          {sent.test_code ? (
            <>
              {t('auth.testModeCode')}{' '}
              <strong data-testid="otp-test-code" className="font-semibold tracking-widest text-foreground">
                {sent.test_code}
              </strong>
            </>
          ) : (
            t('auth.testModeNoCode')
          )}
        </Alert>
      ) : null}
      <Input
        label={t('auth.code')}
        hint={t('auth.codeHint', { length, phone: sent.phone })}
        error={error}
        value={code}
        onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, '').slice(0, length))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={length}
        required
        autoFocus
        inputClassName="text-lg tracking-[0.5em]"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onChangeNumber}>
          {t('auth.changeNumber')}
        </Button>
        <Button variant="ghost" size="sm" icon={RotateCw} onClick={onResend} disabled={resendIn > 0} loading={resending}>
          {resendIn > 0 ? t('auth.resendIn', { seconds: resendIn }) : t('auth.resend')}
        </Button>
      </div>
    </div>
  )
}
