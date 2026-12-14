import { BadgeCheck, Check, Clock, UserMinus, UserPlus, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Avatar, Badge, Button, type Tone } from '@/components/ui'
import { ConfirmAction } from '@/features/practice/components'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { advocateFacts } from './format'
import { useAdvocatePhoto, useConnectionActions } from './queries'
import type { AdvocateAvailability, AdvocateCard, ReferralStatus } from './types'

const AVAILABILITY_TONES: Record<AdvocateAvailability, Tone> = { available: 'success', limited: 'warning', unavailable: 'neutral' }
const REFERRAL_TONES: Record<ReferralStatus, Tone> = { pending: 'warning', accepted: 'success', rejected: 'danger', withdrawn: 'neutral', completed: 'primary' }

/**
 * An advocate's photo, or their initials. The photo is a protected file: it is fetched through the
 * API and shown from an object URL that is revoked when the picture changes or leaves the page.
 */
export function AdvocateAvatar({ advocate, size = 'md' }: { advocate: Pick<AdvocateCard, 'uuid' | 'name' | 'has_photo' | 'photo_version'>; size?: 'sm' | 'md' | 'lg' }) {
  const photo = useAdvocatePhoto(advocate)
  const blob = advocate.has_photo ? photo.data?.blob : undefined
  return blob ? <Photo blob={blob} size={size} /> : <Avatar name={advocate.name} size={size} />
}

const PHOTO_SIZES = { sm: 'size-8', md: 'size-10', lg: 'size-12' }

function Photo({ blob, size }: { blob: Blob; size: 'sm' | 'md' | 'lg' }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return (
    <span className={cn('inline-flex shrink-0 overflow-hidden rounded-pill bg-primary-soft', PHOTO_SIZES[size])} aria-hidden>
      <img ref={image} alt="" className="size-full object-cover" data-testid="advocate-photo" />
    </span>
  )
}

/** Shown only when the platform has verified the advocate's enrolment; never for any other status. */
export function VerifiedBadge({ advocate }: { advocate: Pick<AdvocateCard, 'verification'> }) {
  const { t } = useTranslation()
  if (advocate.verification.verified !== true) return null
  return (
    <Badge tone="success" icon={BadgeCheck} data-testid="verified-badge">
      {t('network.verified')}
    </Badge>
  )
}

export function AvailabilityBadge({ availability }: { availability: AdvocateAvailability }) {
  const { t } = useTranslation()
  return <Badge tone={AVAILABILITY_TONES[availability]}>{t(`network.availability.${availability}`)}</Badge>
}

export function ReferralStatusBadge({ status }: { status: ReferralStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={REFERRAL_TONES[status]} data-testid="referral-status">
      {t(`referrals.status.${status}`)}
    </Badge>
  )
}

/** One advocate in a list: photo, name (link to the profile), badges, where and what they practise. */
export function AdvocateSummary({ advocate, linked = true }: { advocate: AdvocateCard; linked?: boolean }) {
  const { t } = useTranslation()
  const facts = advocateFacts(advocate, t)
  return (
    <div className="flex min-w-0 items-start gap-3">
      <AdvocateAvatar advocate={advocate} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {linked ? (
            <Link to={paths.advocate.networkAdvocate(advocate.uuid)} className="truncate font-medium text-foreground hover:underline">
              {advocate.name}
            </Link>
          ) : (
            <span className="truncate font-medium text-foreground">{advocate.name}</span>
          )}
          <VerifiedBadge advocate={advocate} />
          <AvailabilityBadge availability={advocate.availability} />
        </div>
        {advocate.headline ? <p className="truncate text-sm text-foreground">{advocate.headline}</p> : null}
        {facts ? <p className="truncate text-xs text-muted">{facts}</p> : null}
        {advocate.practice_areas.length > 0 ? (
          <p className="mt-1 flex flex-wrap gap-1">
            {advocate.practice_areas.slice(0, 4).map((area) => (
              <Badge key={area} tone="primary">
                {t(`practice.category.${area}`)}
              </Badge>
            ))}
            {advocate.practice_areas.length > 4 ? <Badge tone="neutral">+{advocate.practice_areas.length - 4}</Badge> : null}
          </p>
        ) : null}
      </div>
    </div>
  )
}

/**
 * The connection controls for one advocate, by the state the server reports: connect, withdraw,
 * accept / decline, or remove. `onDone` receives the server's message.
 */
export function ConnectionControls({ advocate, onDone, onError }: { advocate: AdvocateCard; onDone?: (message: string) => void; onError?: (error: unknown) => void }) {
  const { t } = useTranslation()
  const actions = useConnectionActions()
  const { state, uuid } = advocate.connection
  const options = { onSuccess: (result: { message?: string | null }) => onDone?.(result.message ?? t('network.done')), onError: (error: unknown) => onError?.(error) }

  if (state === 'self') return null
  if (state === 'none') {
    return (
      <Button size="sm" icon={UserPlus} loading={actions.request.isPending} onClick={() => actions.request.mutate({ advocate: advocate.uuid }, options)}>
        {t('network.actions.connect')}
      </Button>
    )
  }
  if (state === 'pending_sent') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="warning" icon={Clock}>
          {t('network.state.pending_sent')}
        </Badge>
        {uuid ? (
          <Button variant="ghost" size="sm" loading={actions.remove.isPending} onClick={() => actions.remove.mutate(uuid, options)}>
            {t('network.actions.withdraw')}
          </Button>
        ) : null}
      </div>
    )
  }
  if (state === 'pending_received' && uuid) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={Check} loading={actions.accept.isPending} onClick={() => actions.accept.mutate(uuid, options)}>
          {t('network.actions.accept')}
        </Button>
        <Button variant="secondary" size="sm" icon={X} loading={actions.reject.isPending} onClick={() => actions.reject.mutate(uuid, options)}>
          {t('network.actions.decline')}
        </Button>
      </div>
    )
  }
  if (state === 'connected' && uuid) {
    return (
      <ConfirmAction
        label={t('network.actions.remove')}
        question={t('network.actions.removeQuestion', { name: advocate.name })}
        confirmLabel={t('network.actions.remove')}
        icon={UserMinus}
        variant="danger"
        pending={actions.remove.isPending}
        onConfirm={() => actions.remove.mutate(uuid, options)}
      />
    )
  }
  return null
}
