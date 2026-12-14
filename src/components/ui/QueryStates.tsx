import { SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/lib/api/client'
import { isSubscriptionRefusal } from '@/lib/api/subscription'
import { SkeletonCard, SkeletonDashboard, SkeletonList, SkeletonProfile, SkeletonTable } from './Skeleton'
import { ErrorState, PermissionDenied, SubscriptionRestricted } from './States'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { cn } from '@/lib/cn'

export type QueryStateSkeleton = 'list' | 'table' | 'detail' | 'cards' | 'form' | 'dashboard'

interface QueryStatesProps {
  isPending: boolean
  isError: boolean
  error?: unknown
  onRetry?: () => void
  retrying?: boolean
  /** Shape of the loading placeholder (default: list rows in a card). */
  skeleton?: QueryStateSkeleton
  /** Accessible name of the loading placeholder. */
  loadingLabel?: string
  /** Where "See plans" leads when the subscription refused the request. */
  plansTo?: string
  /** Where "Go back" leads on a permission refusal. */
  backTo?: string
  /** Inside a card body: no second card frame around the placeholder or the message. */
  inline?: boolean
  className?: string
}

/**
 * Loading and failure states of one query (Phase 15): a skeleton shaped like the content while it loads,
 * then the state that matches the server's answer — 403 permission → PermissionDenied, 402 subscription
 * refusal → SubscriptionRestricted (with the server's translated message), 404 → not found, anything else
 * → ErrorState with Retry. Renders nothing once the data is there.
 */
export function QueryStates({ isPending, isError, error, onRetry, retrying, skeleton = 'list', loadingLabel, plansTo, backTo, inline = false, className }: QueryStatesProps) {
  const { t } = useTranslation()
  const label = loadingLabel ?? t('ui.loading')
  // Inside a card: the frame-less variants (`!` wins over the state's own card frame).
  const flat = inline ? cn('border-0! bg-transparent! px-2! py-6! shadow-none!', className) : className
  if (isPending) {
    if (inline) return <SkeletonList label={label} rows={3} className={className} />
    switch (skeleton) {
      case 'table':
        return <SkeletonTable label={label} className={className} />
      case 'detail':
        return (
          <div role="status" aria-label={label} className={className ?? 'flex flex-col gap-6'}>
            <SkeletonProfile />
            <SkeletonCard lines={4} />
          </div>
        )
      case 'cards':
        return (
          <div role="status" aria-label={label} className={className ?? 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'}>
            {Array.from({ length: 3 }, (_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        )
      case 'form':
        return (
          <div role="status" aria-label={label} className={className ?? 'flex flex-col gap-6'}>
            <SkeletonCard lines={5} />
            <SkeletonCard lines={3} />
          </div>
        )
      case 'dashboard':
        return <SkeletonDashboard label={label} className={className} />
      default:
        return (
          <Card className={className ?? 'overflow-hidden'}>
            <SkeletonList label={label} rows={5} />
          </Card>
        )
    }
  }
  if (!isError) return null

  if (error instanceof ApiError) {
    if (isSubscriptionRefusal(error.status, error.code)) {
      return <SubscriptionRestricted message={error.message || undefined} plansTo={plansTo} className={flat} />
    }
    if (error.status === 403 && error.code !== 'practice_unavailable') {
      return <PermissionDenied description={error.message || undefined} backTo={backTo} className={flat} />
    }
    if (error.status === 404) {
      const notFound = <EmptyState icon={SearchX} tone="neutral" title={t('ui.notFound.title')} description={t('ui.notFound.description')} className={inline ? className : undefined} />
      return inline ? notFound : <Card className={className}>{notFound}</Card>
    }
  }
  return <ErrorState onRetry={onRetry} retrying={retrying} className={flat} />
}
