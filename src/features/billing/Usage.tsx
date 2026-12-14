import { useTranslation } from 'react-i18next'
import { Alert, Badge, ButtonLink, Card, CardBody, CardHeader, ProgressBar } from '@/components/ui'
import { QueryState } from '@/features/practice/components'
import { paths } from '@/routes/paths'
import { formatCount, limitValue, orderedLimits } from './format'
import { useUsage } from './queries'
import type { UsageEntry } from './types'

/** Share of a limit from which the row says "near the limit" and offers the plans. */
export const NEAR_LIMIT = 0.8

const GROUPS: { key: 'ai' | 'storage' | 'practice'; limits: string[] }[] = [
  { key: 'ai', limits: ['ai_daily_requests', 'ai_monthly_requests', 'ai_monthly_tokens'] },
  { key: 'storage', limits: ['storage_mb', 'upload_mb'] },
]

/**
 * Usage against the plan's limits (Phase 17): used / limit / remaining per limit, counts only. Unlimited limits say
 * so; a limit close to its end offers the plans. The server enforces the limits; this only shows them.
 */
export function UsagePanel({ canUpgrade }: { canUpgrade: boolean }) {
  const { t, i18n } = useTranslation()
  const usage = useUsage()
  if (!usage.data) return <QueryState isPending={usage.isPending} isError={usage.isError} error={usage.error} onRetry={() => void usage.refetch()} skeleton="cards" />

  const entries = usage.data.usage as Record<string, UsageEntry | undefined>
  const known = orderedLimits(Object.keys(entries)).filter((key) => i18n.exists(`billing.limits.${key}`))
  const grouped = new Set(GROUPS.flatMap((group) => group.limits))
  const groups = [...GROUPS, { key: 'practice' as const, limits: known.filter((key) => !grouped.has(key)) }]
    .map((group) => ({ ...group, limits: group.limits.filter((key) => known.includes(key)) }))
    .filter((group) => group.limits.length > 0)
  const near = known.some((key) => isNear(entries[key]))

  return (
    <div className="flex flex-col gap-6" data-testid="usage-panel">
      {!usage.data.enforced ? <Alert tone="info">{t('billing.usage.notEnforced')}</Alert> : null}
      {near && canUpgrade ? (
        <Alert tone="warning" title={t('billing.usage.nearTitle')}>
          <p>{t('billing.usage.nearBody')}</p>
          <ButtonLink to={paths.advocate.subscription('plans')} size="sm" className="mt-2">
            {t('billing.usage.upgrade')}
          </ButtonLink>
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {groups.map((group) => (
          <Card key={group.key} role="region" aria-labelledby={`usage-${group.key}-heading`}>
            <CardHeader id={`usage-${group.key}-heading`} title={t(`billing.usage.groups.${group.key}`)} />
            <CardBody>
              <ul className="flex flex-col gap-5">
                {group.limits.map((key) => (
                  <UsageRow key={key} limit={key} entry={entries[key]} language={i18n.resolvedLanguage} />
                ))}
              </ul>
            </CardBody>
          </Card>
        ))}
      </div>
      <p className="text-xs text-muted">{t('billing.usage.privacy')}</p>
    </div>
  )
}

function isNear(entry: UsageEntry | undefined): boolean {
  return !!entry && entry.limit !== null && entry.used !== null && entry.limit > 0 && entry.used / entry.limit >= NEAR_LIMIT
}

function UsageRow({ limit, entry, language }: { limit: string; entry: UsageEntry | undefined; language: string | undefined }) {
  const { t } = useTranslation()
  const label = t(`billing.limits.${limit}`)
  if (!entry) return null
  const value = (n: number | null) => limitValue(limit, n, t, language)
  // The upload limit is a size per file, not something that is used up.
  const perFile = limit === 'upload_mb' || entry.used === null

  return (
    <li className="flex flex-col gap-2" data-testid={`usage-${limit}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 basis-full text-sm font-medium text-foreground sm:flex-1 sm:basis-0">{label}</span>
        {isNear(entry) ? <Badge tone="warning">{t('billing.usage.near')}</Badge> : null}
        <span className="text-sm text-foreground">
          {perFile
            ? entry.limit === null
              ? t('billing.limits.unlimited')
              : value(entry.limit)
            : entry.limit === null
              ? t('billing.usage.usedUnlimited', { used: value(entry.used) })
              : t('billing.usage.usedOf', { used: value(entry.used), limit: value(entry.limit) })}
        </span>
      </div>
      {!perFile && entry.limit !== null && entry.used !== null ? (
        <>
          <ProgressBar value={Math.min(entry.used, entry.limit)} max={entry.limit} label={t('billing.usage.progress', { name: label, used: formatCount(entry.used, language), limit: formatCount(entry.limit, language) })} />
          <span className="text-xs text-muted">{t('billing.usage.remaining', { count: entry.remaining ?? 0, value: value(entry.remaining ?? 0) })}</span>
        </>
      ) : null}
    </li>
  )
}
