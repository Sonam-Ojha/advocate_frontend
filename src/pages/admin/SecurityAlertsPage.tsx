import { AlertTriangle, BellRing, CheckCircle2, Search, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Card, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, Select, StatCard, Table, type TableColumn, useFilterPanel } from '@/components/ui'
import { AlertStatusBadge, SeverityBadge } from '@/features/admin/security/components'
import { useSecurityLabel } from '@/features/admin/security/format'
import { useSecurityAlerts, type AlertFilters } from '@/features/admin/security/queries'
import { ALERT_RULES, ALERT_SEVERITIES, ALERT_STATUSES, type AlertRule, type AlertSeverity, type AlertStatus, type SecurityAlert } from '@/features/admin/security/types'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: suspicious sign-in alerts (Phase 19, D4; docs/SECURITY_CENTER.md §3). New devices, repeated failed sign-ins
 * (per account and per network), console sign-ins from a new device. Only the masked network
 * and the device label are shown. `security.view`; acknowledging and resolving (`security.edit`) happen on the alert's page.
 */
export function SecurityAlertsPage() {
  const filterPanel = useFilterPanel('security-alerts-page-filters')
  const { t, i18n } = useTranslation()
  const label = useSecurityLabel()
  const [filters, setFilters] = useState<AlertFilters>({ status: 'open', severity: '', rule: '', page: 1 })
  const query = useSecurityAlerts(filters)
  const language = i18n.resolvedLanguage
  const filtered = Boolean(filters.status || filters.severity || filters.rule)
  const set = (change: Partial<AlertFilters>) => setFilters((current) => ({ ...current, ...change, page: 1 }))

  const columns: TableColumn<SecurityAlert>[] = [
    {
      key: 'rule',
      header: t('adminSecurity.alerts.table.alert'),
      cell: (alert) => (
        <div className="min-w-48">
          <Link to={paths.admin.securityAlert(alert.uuid)} className="font-medium text-primary hover:underline">
            {label('rules', alert.rule)}
          </Link>
          <p className="text-xs break-words text-muted">
            {alert.user ? [alert.user.name, alert.user.email].filter(Boolean).join(' · ') : t('adminSecurity.alerts.noAccount')}
          </p>
        </div>
      ),
    },
    { key: 'severity', header: t('adminSecurity.alerts.table.severity'), cell: (alert) => <SeverityBadge severity={alert.severity} /> },
    { key: 'status', header: t('adminSecurity.alerts.table.status'), cell: (alert) => <AlertStatusBadge status={alert.status} /> },
    {
      key: 'where',
      header: t('adminSecurity.alerts.table.where'),
      hideBelow: 'lg',
      cell: (alert) => <span className="break-words text-muted">{[alert.device, alert.network].filter(Boolean).join(' · ') || '—'}</span>,
    },
    { key: 'count', header: t('adminSecurity.alerts.table.occurrences'), hideBelow: 'md', align: 'right', cell: (alert) => alert.occurrences },
    {
      key: 'last',
      header: t('adminSecurity.alerts.table.lastSeen'),
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (alert) => <span className="text-muted">{formatDateTime(alert.last_seen_at, language) || '—'}</span>,
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="security-alerts">
      <PageHeader actions={filterPanel.button} title={t('adminSecurity.alerts.title')} />

      {query.data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" data-testid="security-alert-counts">
          <StatCard label={t('adminSecurity.alerts.counts.open')} value={query.data.counts.open} icon={BellRing} tone="danger" />
          <StatCard label={t('adminSecurity.alerts.counts.openHigh')} value={query.data.counts.open_high} icon={AlertTriangle} tone="warning" />
          <StatCard label={t('adminSecurity.alerts.counts.acknowledged')} value={query.data.counts.acknowledged} icon={CheckCircle2} tone="primary" />
        </div>
      ) : null}

      {filterPanel.wrap(
        <FilterBar label={t('adminSecurity.alerts.filters')}>
          <Select label={t('adminSecurity.alerts.table.status')} value={filters.status} onChange={(e) => set({ status: e.target.value as AlertStatus | '' })}>
            <option value="">{t('adminSecurity.alerts.anyStatus')}</option>
            {ALERT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {label('statuses', value)}
              </option>
            ))}
          </Select>
          <Select label={t('adminSecurity.alerts.table.severity')} value={filters.severity} onChange={(e) => set({ severity: e.target.value as AlertSeverity | '' })}>
            <option value="">{t('adminSecurity.alerts.anySeverity')}</option>
            {ALERT_SEVERITIES.map((value) => (
              <option key={value} value={value}>
                {label('severities', value)}
              </option>
            ))}
          </Select>
          <Select label={t('adminSecurity.alerts.rule')} value={filters.rule} onChange={(e) => set({ rule: e.target.value as AlertRule | '' })}>
            <option value="">{t('adminSecurity.alerts.anyRule')}</option>
            {ALERT_RULES.map((value) => (
              <option key={value} value={value}>
                {label('rules', value)}
              </option>
            ))}
          </Select>
        </FilterBar>
      )}

      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : ShieldCheck}
            title={t(filtered ? 'adminSecurity.alerts.noMatchTitle' : 'adminSecurity.alerts.emptyTitle')}
            description={t(filtered ? 'adminSecurity.alerts.noMatch' : 'adminSecurity.alerts.empty')}
          />
        </Card>
      ) : (
        <Table<SecurityAlert>
          caption={t('adminSecurity.alerts.title')}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination
              page={query.data.pagination.page}
              lastPage={query.data.pagination.last_page}
              total={query.data.pagination.total}
              perPage={query.data.pagination.per_page}
              onChange={(page) => setFilters((current) => ({ ...current, page }))}
            />
          }
        />
      )}
    </div>
  )
}
