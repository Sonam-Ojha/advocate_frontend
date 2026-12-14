import type { TFunction } from 'i18next'
import type { AdminAuditEntry } from '../adminTypes'
import { formatDay } from '../format'

/** Plain facts of an audit entry: the plan, the kind of access and its end, what changed and the reason (never practice data). */
export function auditFacts(entry: AdminAuditEntry, t: TFunction, language?: string): string[] {
  const p = entry.properties ?? {}
  const facts: string[] = []
  if (typeof p.plan === 'string') facts.push(t('adminBilling.audit.plan', { plan: p.plan }))
  if (p.type === 'lifetime' || p.type === 'temporary') facts.push(t(`billing.status.complimentary_${p.type}`))
  if (p.type === 'temporary' && typeof p.expires_at === 'string') facts.push(t('adminBilling.audit.until', { date: formatDay(p.expires_at, language) }))
  if (p.changes && typeof p.changes === 'object') {
    facts.push(
      t('adminBilling.audit.changed', {
        fields: Object.keys(p.changes)
          .map((key) => t(`adminBilling.audit.fields.${key}`, { defaultValue: key }))
          .join(', '),
      }),
    )
  }
  if (typeof p.reason === 'string' && p.reason !== '') facts.push(t('adminBilling.audit.reason', { reason: p.reason }))
  return facts
}
