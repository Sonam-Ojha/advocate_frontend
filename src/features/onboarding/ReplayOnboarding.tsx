import { RotateCcw, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button, useToast } from '@/components/ui'
import { useOnboardingAction, usePreferences } from '@/features/preferences/queries'
import { paths } from '@/routes/paths'

/**
 * Resume (after "Skip for now") or replay the setup guide and dashboard tour (Phase 15, D6). Used on
 * the settings and help pages; opens the dashboard afterwards.
 */
export function ReplayOnboardingButton({ portal, icon = RotateCcw }: { portal: 'advocate'; icon?: LucideIcon }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const preferences = usePreferences()
  const action = useOnboardingAction()
  const dismissed = Boolean(preferences.data?.onboarding.dismissed_at)

  const run = (kind: 'resume' | 'replay') =>
    action.mutate(
      { action: kind },
      {
        onSuccess: () => {
          toast.show({ tone: 'success', title: kind === 'resume' ? t('onboarding.resumed') : t('onboarding.replayed') })
          void navigate(paths[portal].root)
        },
        onError: () => toast.show({ tone: 'danger', title: t('onboarding.actionFailed') }),
      },
    )

  if (preferences.isError) return <p className="text-sm text-muted">{t('onboarding.unavailable')}</p>
  return (
    <div className="flex flex-wrap gap-2">
      {dismissed ? (
        <Button icon={icon} loading={action.isPending && action.variables?.action === 'resume'} onClick={() => run('resume')}>
          {t('onboarding.resume')}
        </Button>
      ) : null}
      <Button
        variant={dismissed ? 'secondary' : 'primary'}
        icon={dismissed ? RotateCcw : icon}
        loading={action.isPending && action.variables?.action === 'replay'}
        disabled={preferences.isPending}
        onClick={() => run('replay')}
      >
        {t('onboarding.replay')}
      </Button>
    </div>
  )
}
