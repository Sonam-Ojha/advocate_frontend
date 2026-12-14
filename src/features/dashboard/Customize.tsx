import { ArrowDown, ArrowUp, GripVertical, Lock, RotateCcw, Save, X } from 'lucide-react'
import { useId, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, IconButton } from '@/components/ui'
import { formError } from '@/features/auth/formErrors'
import type { QuickActionPrefKey, WidgetPreference } from '@/features/preferences/types'
import { cn } from '@/lib/cn'
import { move, moveTo, type QuickActionDraftItem } from './layout'
import { quickActionIcons } from './quickActionIcons'
import { widgetIcons } from './registry'

interface SortableListProps<T> {
  label: string
  items: T[]
  itemKey: (item: T) => string
  itemLabel: (item: T) => string
  onReorder: (items: T[]) => void
  /** Only these indexes can move (e.g. selected quick actions). */
  movable?: (item: T) => boolean
  render: (item: T) => ReactNode
  testId: string
}

/**
 * Reorderable list: drag a row by its handle (native HTML5 drag and drop) or use the Move up / Move down
 * buttons, which work with keyboard and screen readers. Every move is announced.
 */
function SortableList<T>({ label, items, itemKey, itemLabel, onReorder, movable = () => true, render, testId }: SortableListProps<T>) {
  const { t } = useTranslation()
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const reorder = (next: T[], item: T) => {
    onReorder(next)
    const position = next.indexOf(item) + 1
    setAnnouncement(t('customize.moved', { name: itemLabel(item), position, total: next.length }))
  }

  const onDrop = (event: DragEvent<HTMLLIElement>, index: number) => {
    event.preventDefault()
    if (dragging !== null && movable(items[dragging]) && movable(items[index])) reorder(moveTo(items, dragging, index), items[dragging])
    setDragging(null)
    setOver(null)
  }

  return (
    <>
      <ol aria-label={label} className="flex flex-col gap-2" data-testid={testId}>
        {items.map((item, index) => {
          const canMove = movable(item)
          const name = itemLabel(item)
          const canUp = canMove && index > 0 && movable(items[index - 1])
          const canDown = canMove && index < items.length - 1 && movable(items[index + 1])
          return (
            <li
              key={itemKey(item)}
              draggable={canMove}
              onDragStart={(event) => {
                setDragging(index)
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', itemKey(item))
              }}
              onDragOver={(event) => {
                if (dragging === null) return
                event.preventDefault()
                setOver(index)
              }}
              onDragLeave={() => setOver((current) => (current === index ? null : current))}
              onDragEnd={() => {
                setDragging(null)
                setOver(null)
              }}
              onDrop={(event) => onDrop(event, index)}
              className={cn(
                'flex min-h-14 flex-wrap items-center gap-2 rounded-control border bg-surface px-2 py-2 transition-colors sm:flex-nowrap',
                over === index && dragging !== index ? 'border-primary bg-primary-soft' : 'border-border',
                dragging === index && 'opacity-60',
              )}
              data-testid={`${testId}-item`}
              data-key={itemKey(item)}
            >
              <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-sm text-muted', canMove ? 'cursor-grab' : 'opacity-30')}>
                <GripVertical size={18} />
              </span>
              <div className="flex min-w-0 basis-full items-center gap-2 sm:flex-1 sm:basis-auto">{render(item)}</div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <IconButton icon={ArrowUp} label={t('customize.moveUp', { name })} disabled={!canUp} onClick={() => reorder(move(items, index, -1), item)} className="size-9 disabled:opacity-30" />
                <IconButton icon={ArrowDown} label={t('customize.moveDown', { name })} disabled={!canDown} onClick={() => reorder(move(items, index, 1), item)} className="size-9 disabled:opacity-30" />
              </div>
            </li>
          )
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  )
}

function ReasonBadge({ reason }: { reason: string | null }) {
  const { t } = useTranslation()
  return (
    <Badge icon={Lock} className="shrink-0">
      {t(`customize.reasons.${reason ?? 'unavailable'}`, { defaultValue: t('customize.reasons.unavailable') })}
    </Badge>
  )
}

interface CustomizePanelProps {
  widgets: WidgetPreference[]
  onWidgetsChange: (widgets: WidgetPreference[]) => void
  /** Advocates only: the quick action picker. */
  quickActions?: QuickActionDraftItem[]
  onQuickActionsChange?: (items: QuickActionDraftItem[]) => void
  onSave: () => void
  onCancel: () => void
  onReset: (section: 'dashboard' | 'quick_actions') => void
  saving: boolean
  resetting: boolean
  error: unknown
}

/**
 * "Customize" mode of the dashboards (Phase 15, D3/D4): order and show / hide widgets, pick and order
 * quick actions, reset to the default. The dashboard below previews the draft; nothing is saved until
 * "Save". Widgets the account may not use stay in the list, marked with the server's reason.
 */
export function CustomizePanel({ widgets, onWidgetsChange, quickActions, onQuickActionsChange, onSave, onCancel, onReset, saving, resetting, error }: CustomizePanelProps) {
  const { t } = useTranslation()
  const headingId = useId()
  const message = error ? formError(error, t('customize.saveFailed'), t('auth.networkError')) : null

  return (
    <Card role="region" aria-labelledby={headingId} className="border-primary/40 ring-1 ring-primary/20" data-testid="customize-panel">
      <CardHeader
        id={headingId}
        title={t('customize.title')}
        description={t('customize.description')}
        action={<IconButton icon={X} label={t('customize.cancel')} onClick={onCancel} className="-mt-2 -mr-2" />}
      />
      <CardBody className="flex flex-col gap-6">
        <section className="flex flex-col gap-3" aria-labelledby={`${headingId}-widgets`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={`${headingId}-widgets`} className="text-sm font-semibold text-foreground">
              {t('customize.widgetsTitle')}
            </h3>
            <Button size="sm" variant="ghost" icon={RotateCcw} loading={resetting} onClick={() => onReset('dashboard')}>
              {t('customize.resetWidgets')}
            </Button>
          </div>
          <p className="text-xs text-muted">{t('customize.dragHint')}</p>
          <SortableList
            label={t('customize.widgetsTitle')}
            items={widgets}
            itemKey={(widget) => widget.key}
            itemLabel={(widget) => t(`customize.widgets.${widget.key}`)}
            onReorder={onWidgetsChange}
            testId="customize-widgets"
            render={(widget) => {
              const Icon = widgetIcons[widget.key]
              const name = t(`customize.widgets.${widget.key}`)
              return (
                <>
                  {Icon ? <Icon size={18} aria-hidden className="shrink-0 text-primary" /> : null}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{name}</span>
                  {!widget.available ? <ReasonBadge reason={widget.reason} /> : null}
                  <Checkbox
                    label={t('customize.show')}
                    aria-label={t('customize.showWidget', { name })}
                    checked={widget.visible}
                    onChange={() => onWidgetsChange(widgets.map((item) => (item.key === widget.key ? { ...item, visible: !item.visible } : item)))}
                  />
                </>
              )
            }}
          />
        </section>

        {quickActions && onQuickActionsChange ? (
          <section className="flex flex-col gap-3" aria-labelledby={`${headingId}-actions`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`${headingId}-actions`} className="text-sm font-semibold text-foreground">
                {t('customize.actionsTitle')}
              </h3>
              <Button size="sm" variant="ghost" icon={RotateCcw} loading={resetting} onClick={() => onReset('quick_actions')}>
                {t('customize.resetActions')}
              </Button>
            </div>
            <p className="text-xs text-muted">{t('customize.actionsHint')}</p>
            <SortableList<QuickActionDraftItem>
              label={t('customize.actionsTitle')}
              items={quickActions}
              itemKey={(item) => item.key}
              itemLabel={(item) => t(`dashboard.quickActions.${item.key}`)}
              movable={(item) => item.selected}
              onReorder={onQuickActionsChange}
              testId="customize-actions"
              render={(item) => {
                const Icon = quickActionIcons[item.key as QuickActionPrefKey]
                const name = t(`dashboard.quickActions.${item.key}`)
                return (
                  <>
                    {Icon ? <Icon size={18} aria-hidden className="shrink-0 text-primary" /> : null}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{name}</span>
                    {!item.available ? <ReasonBadge reason={item.reason} /> : null}
                    <Checkbox
                      label={t('customize.include')}
                      aria-label={t('customize.includeAction', { name })}
                      checked={item.selected}
                      onChange={() => {
                        const toggled = quickActions.map((entry) => (entry.key === item.key ? { ...entry, selected: !entry.selected } : entry))
                        // Selected actions stay together at the top, in their order.
                        onQuickActionsChange([...toggled.filter((entry) => entry.selected), ...toggled.filter((entry) => !entry.selected)])
                      }}
                    />
                  </>
                )
              }}
            />
          </section>
        ) : null}

        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button variant="secondary" onClick={onCancel}>
            {t('customize.cancel')}
          </Button>
          <Button icon={Save} loading={saving} onClick={onSave}>
            {t('customize.save')}
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}
