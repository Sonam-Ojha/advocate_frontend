import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, ButtonLink } from '@/components/ui'
import { authKeys } from '@/features/auth/context'
import { paths } from '@/routes/paths'
import { onSubscriptionRefusal } from '@/lib/api/subscription'
import { bannerKind, formatDay } from './format'
import { billingKeys, useSubscriptionAccess } from './queries'

/**
 * Advocate portal banner (Phase 11, Phase 17): read-only mode (with the reason: expired, cancelled, refunded,
 * waiting for a payment), suspension, the grace period, an approaching expiry or cancellation, and the advance
 * notice of a scheduled paid-mode date during free launch. Nothing is shown while enforcement is off, during valid
 * complimentary access, or when nothing is close to its date (no countdowns, no urgency without a reason).
 * The server enforces access; this only explains it. `hidden` keeps it mounted
 * (it still reloads the access after a refusal) without showing anything.
 */
export function SubscriptionBanner({ hidden = false }: { hidden?: boolean }) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { access } = useSubscriptionAccess()

  // A 402 from any request means the access changed while the page was open: reload it.
  useEffect(
    () =>
      onSubscriptionRefusal(() => {
        void queryClient.invalidateQueries({ queryKey: billingKeys.subscription })
        void queryClient.invalidateQueries({ queryKey: authKeys.me })
      }),
    [queryClient],
  )

  const kind = bannerKind(access)
  if (!access || !kind || hidden) return null

  const language = i18n.resolvedLanguage
  const date = formatDay(access.ends_at, language)
  const days = access.days_left ?? 0
  const when = days <= 0 ? 'today' : 'days'

  const readOnlyKey = `billing.banner.readOnlyStatus.${access.status}`
  const body =
    kind === 'free_launch_ending'
      ? t('billing.banner.freeLaunchEnding', { date: formatDay(access.free_launch?.paid_mode_starts_at, language) })
      : kind === 'suspended'
        ? t('billing.banner.suspended')
        : kind === 'read_only'
          ? access.status === 'none'
            ? t('billing.banner.readOnlyNone')
            : i18n.exists(readOnlyKey)
              ? t(readOnlyKey, { date })
              : t('billing.banner.readOnly', { date })
          : kind === 'grace'
            ? t('billing.banner.grace', { date, until: formatDay(access.grace_ends_at, language) })
            : kind === 'cancelling'
              ? t('billing.banner.cancelling', { date })
              : kind === 'trial_expiring'
                ? t(`billing.banner.trialExpiring.${when}`, { count: days, date })
                : t(`billing.banner.expiring.${when}`, { count: days, date })

  const tone = kind === 'read_only' || kind === 'suspended' ? 'danger' : kind === 'grace' ? 'warning' : 'info'
  const link =
    kind === 'suspended'
      ? { to: paths.advocate.support, label: t('billing.suspended.contact') }
      : kind === 'free_launch_ending'
        ? { to: paths.advocate.subscription(), label: t('billing.banner.details') }
        : kind === 'cancelling'
          ? { to: paths.advocate.subscription(), label: t('billing.cancel.undo') }
          : { to: paths.advocate.subscription('plans'), label: kind === 'trial_expiring' || access.status === 'none' ? t('billing.actions.viewPlans') : t('billing.actions.renew') }

  return (
    <div className="mb-6" data-testid="subscription-banner" data-kind={kind}>
      <Alert tone={tone} role={tone === 'danger' ? 'alert' : 'status'} title={t(`billing.banner.title.${kind}`)}>
        <p>{body}</p>
        <ButtonLink to={link.to} size="sm" variant={tone === 'danger' ? 'primary' : 'secondary'} className="mt-2">
          {link.label}
        </ButtonLink>
      </Alert>
    </div>
  )
}
