import { Clock, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Card, IconTile, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { Widget } from './types'

interface DashboardWidgetProps {
  icon: LucideIcon
  tone?: Tone
  title: ReactNode
  description?: ReactNode
  /** Element on the right of the header (e.g. "Mark all as read"). */
  action?: ReactNode
  className?: string
  children: ReactNode
  testId?: string
}

/** Dashboard card: icon, title (plus a short live figure such as the unread count) and a body. Announced as a named region. */
export function DashboardWidget({ icon, tone = 'primary', title, description, action, className, children, testId }: DashboardWidgetProps) {
  const headingId = useId()
  return (
    <Card role="region" aria-labelledby={headingId} className={cn('flex min-w-0 flex-col transition-shadow duration-200 hover:shadow-raised', className)} data-testid={testId}>
      <div className="flex items-center gap-3 px-5 pt-5">
        <IconTile icon={icon} tone={tone} size="sm" />
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="flex flex-1 flex-col p-5">{children}</div>
    </Card>
  )
}

/** Honest notice for a widget whose module is not built yet. Never shows numbers. */
export function UnavailableNotice({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 rounded-control border border-dashed border-border bg-surface-muted p-4">
      <Badge icon={Clock}>{t('dashboard.unavailableLabel')}</Badge>
      <p className="text-sm text-muted-strong">{children}</p>
    </div>
  )
}

interface ModuleWidgetCardProps<T> {
  widget: Widget<T>
  /** Key under `dashboard.widgets.*` for the title, description and notice. */
  copyKey: string
  icon: LucideIcon
  tone?: Tone
  className?: string
  /** Renders real data once the module exists. */
  renderData?: (data: T) => ReactNode
  /** Element on the right of the header (e.g. "View all"). */
  action?: ReactNode
}

/** Widget backed by a product module: real content when ready, otherwise the notice. */
export function ModuleWidgetCard<T = Record<string, unknown>>({ widget, copyKey, icon, tone, className, renderData, action }: ModuleWidgetCardProps<T>) {
  const { t } = useTranslation()
  return (
    <DashboardWidget
      icon={icon}
      tone={tone}
      title={t(`dashboard.widgets.${copyKey}.title`)}
      className={className}
      action={widget.status === 'ready' ? action : undefined}
      testId={`widget-${copyKey}`}
    >
      {widget.status === 'ready' ? (
        (renderData?.(widget.data) ?? null)
      ) : (
        <UnavailableNotice>{t(`dashboard.widgets.${copyKey}.unavailable`)}</UnavailableNotice>
      )}
    </DashboardWidget>
  )
}
