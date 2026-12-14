import { AlertCircle, Link2, Link2Off, MailCheck, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, FilterBar, QueryStates, type QueryStateSkeleton, type Tone } from '@/components/ui'
import { paths } from '@/routes/paths'
import { cn } from '@/lib/cn'
import type { CasePriority, CaseStatus, PortalStatus } from './types'

const statusTone: Record<CaseStatus, Tone> = { active: 'success', pending: 'warning', closed: 'neutral' }
const priorityTone: Record<CasePriority, Tone> = { low: 'neutral', normal: 'primary', high: 'warning', urgent: 'danger' }
const portalTone: Record<PortalStatus, Tone> = { none: 'neutral', invited: 'primary', expired: 'warning', linked: 'success' }
const portalIcon: Record<PortalStatus, LucideIcon> = { none: Link2Off, invited: MailCheck, expired: AlertCircle, linked: Link2 }

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={statusTone[status]} data-testid="case-status">
      {t(`practice.status.${status}`)}
    </Badge>
  )
}

export function PriorityBadge({ priority }: { priority: CasePriority }) {
  const { t } = useTranslation()
  return <Badge tone={priorityTone[priority]}>{t(`practice.priority.${priority}`)}</Badge>
}

export function PortalBadge({ status }: { status: PortalStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={portalTone[status]} icon={portalIcon[status]}>
      {t(`practice.portal.${status}`)}
    </Badge>
  )
}

export function ArchivedBadge() {
  const { t } = useTranslation()
  return <Badge tone="neutral">{t('practice.archivedBadge')}</Badge>
}

/**
 * Loading and error states for a list or detail query (Phase 15: skeleton presets, ErrorState with
 * Retry, PermissionDenied on 403, SubscriptionRestricted on a 402 refusal, not found on 404).
 */
export function QueryState({
  isPending,
  isError,
  onRetry,
  error,
  skeleton,
  inline,
}: {
  isPending: boolean
  isError: boolean
  onRetry: () => void
  error?: unknown
  skeleton?: QueryStateSkeleton
  /** Rendered inside a card body (no second card frame). */
  inline?: boolean
}) {
  const { t } = useTranslation()
  return (
    <QueryStates
      isPending={isPending}
      isError={isError}
      error={error}
      onRetry={onRetry}
      skeleton={skeleton}
      inline={inline}
      loadingLabel={t('practice.loading')}
      plansTo={paths.advocate.subscription('plans')}
    />
  )
}

/** Label / value pairs in a responsive grid; empty values show an em dash. */
export function DetailList({ items, className }: { items: { label: ReactNode; value: ReactNode; wide?: boolean }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2', className)}>
      {items.map((item, index) => (
        <div key={index} className={cn('min-w-0', item.wide && 'sm:col-span-2')}>
          <dt className="text-xs font-medium text-muted">{item.label}</dt>
          <dd className="mt-0.5 text-sm break-words whitespace-pre-line text-foreground">
            {item.value === null || item.value === undefined || item.value === '' ? '—' : item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Button that asks for confirmation inline (no modal): first click shows the
 * question with Confirm / Cancel.
 */
export function ConfirmAction({
  label,
  question,
  confirmLabel,
  icon,
  variant = 'secondary',
  pending,
  onConfirm,
}: {
  label: string
  question: string
  confirmLabel: string
  icon?: LucideIcon
  variant?: 'secondary' | 'danger' | 'ghost'
  pending?: boolean
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <Button variant={variant === 'danger' ? 'secondary' : variant} icon={icon} onClick={() => setAsking(true)}>
        {label}
      </Button>
    )
  }
  return (
    <div role="group" aria-label={question} className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface p-2">
      <span className="px-1 text-sm text-foreground">{question}</span>
      <Button
        variant={variant === 'danger' ? 'danger' : 'primary'}
        size="sm"
        loading={pending}
        onClick={() => {
          onConfirm()
          setAsking(false)
        }}
      >
        {confirmLabel}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
        {t('practice.cancel')}
      </Button>
    </div>
  )
}

/** Search box + filters row used above lists (Phase 15: the shared FilterBar surface). */
export function ListToolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <FilterBar className={className}>{children}</FilterBar>
}
