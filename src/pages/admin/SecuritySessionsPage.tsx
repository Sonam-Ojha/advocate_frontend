import { Crown, LogOut, MonitorCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, QueryStates, Table, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import { TwoFactorBadge } from '@/features/admin/security/components'
import { useAdminSessions, useSecurityWrite } from '@/features/admin/security/queries'
import type { AdminSessionItem } from '@/features/admin/security/types'
import { formatDateTime } from '@/features/dashboard/format'

/**
 * Super Admin: who is in the console (Phase 19, D3). Open website sessions in which the console was opened: the admin (masked
 * email), two-factor, device label, masked network, when the console was opened and the last activity. `security.edit` ends
 * another admin's console session (reason, password again; never your own, the Owner Admin's only by the owner).
 */
export function SecuritySessionsPage() {
  const { t, i18n } = useTranslation()
  const { can, isOwner } = useAdminAccess()
  const toast = useToast()
  const query = useAdminSessions()
  const [ending, setEnding] = useState<AdminSessionItem | null>(null)
  const end = useSecurityWrite((vars: { uuid: string; reason: string }) => ({ path: `/admin/security/sessions/${vars.uuid}/end`, body: { reason: vars.reason } }))
  const language = i18n.resolvedLanguage
  const canEnd = (item: AdminSessionItem) => can('security.edit') && !item.admin.is_me && (!item.admin.is_owner || isOwner)

  const columns: TableColumn<AdminSessionItem>[] = [
    {
      key: 'admin',
      header: t('adminSecurity.sessions.table.admin'),
      cell: (item) => (
        <div className="min-w-48">
          <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
            {item.admin.name ?? '—'}
            {item.admin.is_owner ? (
              <Badge tone="accent" icon={Crown}>
                {t('adminConsole.admins.owner')}
              </Badge>
            ) : null}
            {item.admin.is_me ? <Badge tone="primary">{t('adminSecurity.sessions.you')}</Badge> : null}
          </p>
          <p className="text-xs break-words text-muted">{item.admin.email}</p>
        </div>
      ),
    },
    { key: 'twoFactor', header: t('adminSecurity.sessions.table.twoFactor'), hideBelow: 'md', cell: (item) => <TwoFactorBadge enabled={item.admin.two_factor_enabled} /> },
    {
      key: 'device',
      header: t('adminSecurity.sessions.table.device'),
      cell: (item) => (
        <div>
          <p className="break-words text-foreground">{item.device || t('adminSecurity.unknownDevice')}</p>
          {item.network ? <p className="text-xs text-muted">{t('adminSecurity.network', { network: item.network })}</p> : null}
        </div>
      ),
    },
    {
      key: 'opened',
      header: t('adminSecurity.sessions.table.opened'),
      hideBelow: 'lg',
      className: 'whitespace-nowrap',
      cell: (item) => <span className="text-muted">{formatDateTime(item.console_opened_at, language) || '—'}</span>,
    },
    {
      key: 'last',
      header: t('adminSecurity.sessions.table.lastSeen'),
      cell: (item) => (
        <div className="flex flex-col items-start gap-1">
          <span className="whitespace-nowrap text-muted">{formatDateTime(item.last_seen_at, language) || '—'}</span>
          {item.recently_active ? <Badge tone="success">{t('adminSecurity.sessions.active')}</Badge> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminSecurity.sessions.table.actions')}</span>,
      align: 'right',
      cell: (item) =>
        canEnd(item) ? (
          <Button variant="secondary" size="sm" icon={LogOut} onClick={() => setEnding(item)} aria-label={t('adminSecurity.sessions.endLabel', { name: item.admin.name ?? '' })}>
            {t('adminSecurity.sessions.end')}
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="security-sessions">
      <PageHeader title={t('adminSecurity.sessions.title')} description={t('adminSecurity.sessions.description')} />
      <Alert tone="info">{t('adminSecurity.sessions.notice')}</Alert>
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={MonitorCheck} title={t('adminSecurity.sessions.emptyTitle')} description={t('adminSecurity.sessions.empty')} />
        </Card>
      ) : (
        <Table<AdminSessionItem> caption={t('adminSecurity.sessions.title')} columns={columns} rows={query.data.items} rowKey={(row) => row.uuid} />
      )}

      {ending ? (
        <ReasonDialog
          open
          title={t('adminSecurity.sessions.endTitle', { name: ending.admin.name ?? '' })}
          description={t('adminSecurity.sessions.endHelp')}
          confirmLabel={t('adminSecurity.sessions.end')}
          tone="danger"
          loading={end.isPending}
          error={end.error}
          onCancel={() => {
            setEnding(null)
            end.reset()
          }}
          onConfirm={(reason) =>
            end.mutate(
              { uuid: ending.uuid, reason },
              {
                onSuccess: (message) => {
                  toast.show({ title: message ?? t('adminSecurity.sessions.ended'), tone: 'success' })
                  setEnding(null)
                },
              },
            )
          }
        />
      ) : null}
    </div>
  )
}
