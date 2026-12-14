import { CircleAlert, CreditCard, Lock, RotateCcw, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useOnline } from '@/lib/useOnline'
import { cn } from '@/lib/cn'
import { Button, ButtonLink } from './Button'
import { IconTile } from './IconTile'

interface StateFrameProps {
  icon: typeof Lock
  tone: 'danger' | 'warning' | 'neutral' | 'primary'
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  role?: 'alert' | 'status' | 'note'
  className?: string
  testId?: string
}

function StateFrame({ icon, tone, title, description, action, role, className, testId }: StateFrameProps) {
  return (
    <div role={role} className={cn('flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-10 text-center shadow-card', className)} data-testid={testId}>
      <IconTile icon={icon} tone={tone} size="lg" />
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      {description ? <p className="max-w-md text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  )
}

/** Something could not be loaded: what happened and a retry. */
export function ErrorState({
  title,
  description,
  onRetry,
  retrying = false,
  className,
}: {
  title?: ReactNode
  description?: ReactNode
  onRetry?: () => void
  retrying?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <StateFrame
      icon={CircleAlert}
      tone="danger"
      role="alert"
      title={title ?? t('ui.errorState.title')}
      description={description ?? t('ui.errorState.description')}
      action={
        onRetry ? (
          <Button variant="secondary" icon={RotateCcw} loading={retrying} onClick={onRetry}>
            {t('ui.errorState.retry')}
          </Button>
        ) : null
      }
      className={className}
      testId="error-state"
    />
  )
}

/** The signed-in account may not use this (a role or chamber permission). The server decides; this explains. */
export function PermissionDenied({ description, backTo, backLabel, className }: { description?: ReactNode; backTo?: string; backLabel?: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <StateFrame
      icon={Lock}
      tone="neutral"
      role="note"
      title={t('ui.permission.title')}
      description={description ?? t('ui.permission.description')}
      action={backTo ? <ButtonLink to={backTo} variant="secondary">{backLabel ?? t('ui.permission.back')}</ButtonLink> : null}
      className={className}
      testId="permission-denied"
    />
  )
}

/**
 * The subscription does not include this, or the account is read-only (Phase 11 messages). Pass the
 * server's translated `message` when there is one.
 */
export function SubscriptionRestricted({ message, plansTo, className }: { message?: ReactNode; plansTo?: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <StateFrame
      icon={CreditCard}
      tone="warning"
      role="note"
      title={t('billing.banner.title.read_only')}
      description={message ?? t('billing.banner.readOnlyNone')}
      action={plansTo ? <ButtonLink to={plansTo}>{t('ui.subscription.action')}</ButtonLink> : null}
      className={className}
      testId="subscription-restricted"
    />
  )
}

/**
 * Shown while the browser reports no connection (`navigator.onLine`). Nothing is queued silently:
 * forms keep their content and report the network error when sent.
 */
export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  if (online) return null
  return (
    <div
      role="status"
      className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-xl animate-pop-in items-start gap-3 rounded-card border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-foreground shadow-raised"
      data-testid="offline-banner"
    >
      <WifiOff size={18} aria-hidden className="mt-0.5 shrink-0 text-warning-strong" />
      <p>
        <span className="font-semibold">{t('ui.offline.title')}</span> {t('ui.offline.description')}
      </p>
    </div>
  )
}
