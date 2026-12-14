import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/ui'
import { SystemSettingsForm } from '@/features/admin/system/SettingsForm'

/**
 * Super Admin: security thresholds (Phase 19, D4 / D5; settings group `security`, read by the security alert rules). Each number shows
 * its bounds and default and can be reset; saved with a reason. `system.view`; saving needs `system.edit`.
 */
export function SystemThresholdsPage() {
  const { t } = useTranslation()
  const h = 'adminSystem.thresholds'
  return (
    <div className="flex flex-col gap-6" data-testid="system-thresholds">
      <PageHeader title={t(`${h}.title`)} description={t(`${h}.description`)} />
      <SystemSettingsForm
        group="security"
        title={t(`${h}.formTitle`)}
        help={t(`${h}.formHelp`)}
        fields={['new_device_days', 'failed_account_threshold', 'failed_window_minutes', 'failed_network_threshold', 'two_factor_failure_threshold']}
      />
    </div>
  )
}
