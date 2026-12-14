import { History } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardBody, CardHeader, EmptyState, Pagination, Select } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { describeAuditEntry } from './format'
import { useChamberAudit, useChamberMembers } from './queries'
import { CHAMBER_ACTIVITY_TYPES, type Chamber } from './types'

/** Audit tab (audit.view): filter by activity type and member, 25 per page. */
export function AuditPanel({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation()
  const [type, setType] = useState('')
  const [member, setMember] = useState('')
  const [page, setPage] = useState(1)
  const members = useChamberMembers(chamber.uuid).data?.items ?? []
  const query = useChamberAudit(chamber.uuid, { type: type || undefined, member: member || undefined, page })
  const data = query.data

  return (
    <Card data-testid="chamber-audit">
      <CardHeader title={t('chambers.audit.title')} description={t('chambers.audit.description')} />
      <CardBody className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
          <Select
            label={t('chambers.audit.type')}
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setPage(1)
            }}
          >
            <option value="">{t('chambers.audit.allTypes')}</option>
            {CHAMBER_ACTIVITY_TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`chambers.auditTypes.${value}`)}
              </option>
            ))}
          </Select>
          <Select
            label={t('chambers.audit.member')}
            value={member}
            onChange={(e) => {
              setMember(e.target.value)
              setPage(1)
            }}
          >
            <option value="">{t('chambers.audit.allMembers')}</option>
            {members.map((m) => (
              <option key={m.uuid} value={m.uuid}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
        {!data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : data.items.length === 0 ? (
          <EmptyState icon={History} title={t('chambers.audit.empty')} as="h3" />
        ) : (
          <>
            <ol className="flex flex-col divide-y divide-border" aria-label={t('chambers.audit.title')}>
              {data.items.map((entry) => (
                <li key={entry.uuid} className="py-3 first:pt-0 last:pb-0" data-testid="audit-entry">
                  <p className="text-sm text-foreground">{describeAuditEntry(entry, t)}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {[formatDateTime(entry.created_at, i18n.resolvedLanguage), entry.actor ? t('chambers.audit.by', { name: entry.actor.name }) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </li>
              ))}
            </ol>
            <Pagination
              page={data.pagination.page}
              lastPage={data.pagination.last_page}
              total={data.pagination.total}
              perPage={data.pagination.per_page}
              onChange={setPage}
            />
          </>
        )}
      </CardBody>
    </Card>
  )
}
