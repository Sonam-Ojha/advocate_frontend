import { Lock, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, EmptyState } from '@/components/ui'
import { usePublicConfig } from '@/features/system/queries'
import { paths } from '@/routes/paths'
import type { FeatureKey, FeatureReason } from './featureAccess'

/**
 * Shown in place of a portal page whose feature is not available to this person (Phase 16, `auth/me` `features`): switched
 * off on the platform, restricted for the account, or waiting for enrolment verification (with the way to the verification
 * card for advocates). Mirrors the app's `FeatureNotice`; the server refuses the feature's requests anyway.
 */
export function FeatureNotice({ feature, reason, advocate }: { feature: FeatureKey; reason: FeatureReason; advocate: boolean }) {
  const { t, i18n } = useTranslation()
  const verify = reason === 'verification_required'
  // Phase 18 (D8): a "coming soon" label set in the console for a switched-off feature.
  const labels = usePublicConfig().data?.feature_labels
  const language = i18n.resolvedLanguage === 'hi' ? 'hi' : 'en'
  const comingSoon = reason === 'verification_required' ? null : (labels?.[language]?.[feature] ?? labels?.en?.[feature] ?? null)
  return (
    <Card data-testid="feature-unavailable" role="region" aria-labelledby="feature-unavailable-title">
      <EmptyState
        as="h1"
        icon={verify ? ShieldCheck : Lock}
        tone={verify ? 'warning' : 'primary'}
        title={<span id="feature-unavailable-title">{t('featureAccess.title', { feature: t(`featureAccess.features.${feature}`) })}</span>}
        description={
          comingSoon ? (
            <span className="flex flex-col gap-1">
              <span>{t(`featureAccess.reasons.${reason}`)}</span>
              <span className="font-medium text-foreground" data-testid="coming-soon">
                {t('platformNotice.comingSoon', { label: comingSoon })}
              </span>
            </span>
          ) : (
            t(`featureAccess.reasons.${reason}`)
          )
        }
        action={
          verify && advocate ? (
            <ButtonLink to={paths.advocate.settings} icon={ShieldCheck} variant="secondary">
              {t('featureAccess.verify')}
            </ButtonLink>
          ) : undefined
        }
      />
    </Card>
  )
}
