import { Lock } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Card, CardBody, CardHeader, IconTile } from '@/components/ui'
import { quickActionIcons } from './quickActionIcons'
import type { QuickAction, QuickActionKey } from './types'


// Compact on phones; taller tiles with the label at the bottom from 640px.
const tileBase =
  'flex h-full w-full flex-col items-start gap-2 rounded-control border p-3 text-left text-sm font-medium sm:min-h-28 sm:justify-between sm:gap-3 sm:p-4'
const activeTile = `${tileBase} border-border bg-surface text-foreground transition-colors hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none`

/**
 * Shortcut tiles (Phase 04; Phase 15: the user's own selection and order, D4). An action that cannot be
 * used is shown disabled with the reason the server gave (permission, subscription, feature) or, for a
 * module that is not built, a "Later phase" badge; it never opens a non-working form. Keys this client
 * does not know (a newer API) are skipped. An action with a handler (e.g. "Add case note", which first
 * asks for the case) is a button.
 */
export function QuickActions({
  actions,
  routes,
  handlers = {},
}: {
  actions: QuickAction[]
  routes: Partial<Record<QuickActionKey, string>>
  handlers?: Partial<Record<QuickActionKey, () => void>>
}) {
  const { t } = useTranslation()
  const headingId = useId()

  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader id={headingId} title={t('dashboard.quickActions.title')} description={t('dashboard.quickActions.description')} />
      <CardBody>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
          {actions.filter((action) => Object.hasOwn(quickActionIcons, action.key)).map((action) => {
            const Icon = quickActionIcons[action.key]
            const label = t(`dashboard.quickActions.${action.key}`)
            const to = routes[action.key]
            const handler = handlers[action.key]
            return (
              <li key={action.key}>
                {action.available && handler ? (
                  <button type="button" onClick={handler} className={activeTile}>
                    <IconTile icon={Icon} size="sm" />
                    {label}
                  </button>
                ) : action.available && to ? (
                  <Link to={to} className={activeTile}>
                    <IconTile icon={Icon} size="sm" />
                    {label}
                  </Link>
                ) : (
                  <div aria-disabled="true" className={`${tileBase} border-dashed border-border bg-surface-muted text-muted-strong`}>
                    <IconTile icon={action.reason ? Lock : Icon} tone="neutral" size="sm" />
                    <span className="flex flex-col items-start gap-1">
                      {label}
                      {action.reason ? (
                        <span className="text-xs font-normal text-muted-strong">{t(`customize.reasons.${action.reason}`, { defaultValue: t('customize.reasons.unavailable') })}</span>
                      ) : (
                        <Badge>{t('dashboard.laterBadge')}</Badge>
                      )}
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </CardBody>
    </Card>
  )
}
