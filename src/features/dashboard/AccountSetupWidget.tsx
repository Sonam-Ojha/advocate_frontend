import { Circle, CircleCheck, UserCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink } from '@/components/ui'
import { cn } from '@/lib/cn'
import { DashboardWidget } from './DashboardWidget'
import type { AccountSetupData, Widget } from './types'

/** Account setup checklist built from the user's real profile, linking to Settings. */
export function AccountSetupWidget({
  widget,
  settingsTo,
  className,
}: {
  widget: Widget<AccountSetupData>
  settingsTo: string
  className?: string
}) {
  const { t } = useTranslation()
  if (widget.status !== 'ready') return null
  const { completed, total, items } = widget.data
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100)
  const progress = t('dashboard.setup.progress', { completed, total })

  return (
    <DashboardWidget
      icon={UserCheck}
      tone="success"
      title={t('dashboard.setup.title')}
      description={t('dashboard.setup.description')}
      className={className}
      testId="widget-account-setup"
    >
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-foreground">{progress}</span>
        <span className="text-muted">{percent}%</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-pill bg-surface-muted"
        role="progressbar"
        aria-label={t('dashboard.setup.title')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
        aria-valuetext={progress}
      >
        <div className="h-full rounded-pill bg-success" style={{ width: `${percent}%` }} />
      </div>

      <ul className="mt-4 flex flex-col gap-2.5">
        {items.map((item) => (
          <li key={item.key} className="flex items-center gap-2.5 text-sm">
            {item.done ? (
              <CircleCheck size={18} className="shrink-0 text-success-strong" aria-hidden />
            ) : (
              <Circle size={18} className="shrink-0 text-muted" aria-hidden />
            )}
            <span className={cn(item.done ? 'text-muted' : 'text-foreground')}>
              {t(`dashboard.setup.items.${item.key}`)}
            </span>
            <span className="sr-only">({item.done ? t('dashboard.setup.done') : t('dashboard.setup.todo')})</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-5">
        {completed < total ? (
          <ButtonLink to={settingsTo} variant="secondary" size="sm">
            {t('dashboard.setup.open')}
          </ButtonLink>
        ) : (
          <p className="text-sm font-medium text-success-strong">{t('dashboard.setup.complete')}</p>
        )}
      </div>
    </DashboardWidget>
  )
}
