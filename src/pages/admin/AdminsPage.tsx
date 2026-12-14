import { Crown, MailPlus, MoreHorizontal, Search, ShieldCheck, UserPlus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Dialog,
  EmptyState,
  FilterBar,
  Input,
  Menu,
  PageHeader,
  Pagination,
  QueryStates,
  SearchField,
  Select,
  Table,
  Textarea,
  useToast,
  type TableColumn,
  type Tone,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import { useAdminRoles, useAdmins, useAdminWrite } from '@/features/admin/queries'
import { TwoFactorBadge } from '@/features/admin/security/components'
import { ADMIN_STATUSES, type AdminAccount, type AdminStatus } from '@/features/admin/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'

const STATUS_TONE: Record<AdminStatus, Tone> = { active: 'success', suspended: 'warning', revoked: 'neutral' }

type Action =
  | { kind: 'create' }
  | { kind: 'invite' }
  | { kind: 'role'; admin: AdminAccount }
  | { kind: 'status'; admin: AdminAccount; status: AdminStatus }
  | { kind: 'transfer'; admin: AdminAccount }
  | { kind: 'resetTwoFactor'; admin: AdminAccount }

/**
 * Super Admin: who may use the console (Phase 16). The Owner Admin is listed first and cannot be changed here; nobody
 * changes their own access; a role can only be given by an admin who holds all of its permissions (the server checks).
 * Sensitive changes ask for the password again.
 */
export function AdminsPage() {
  const { t, i18n } = useTranslation()
  const { can, isOwner } = useAdminAccess()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<Action | null>(null)
  const q = useDebouncedValue(search.trim())
  const roles = useAdminRoles(can('roles.view') || can('admins.create') || can('admins.edit'))
  const query = useAdmins({ search: q, status, role, page })
  const cancelInvitation = useAdminWrite((uuid: string) => ({ path: `/admin/admins/invitations/${uuid}`, method: 'DELETE' }))
  const toast = useToast()
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || status || role)

  const columns: TableColumn<AdminAccount>[] = [
    {
      key: 'name',
      header: t('adminConsole.admins.table.admin'),
      cell: (admin) => (
        <div className="min-w-48">
          <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
            {admin.user.name ?? '—'}
            {admin.is_owner ? (
              <Badge tone="accent" icon={Crown}>
                {t('adminConsole.admins.owner')}
              </Badge>
            ) : null}
            {admin.is_me ? <Badge tone="primary">{t('adminConsole.admins.you')}</Badge> : null}
          </p>
          <p className="text-xs break-words text-muted">{admin.user.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: t('adminConsole.admins.table.role'),
      cell: (admin) => <span className="text-muted-strong">{admin.is_owner ? t('adminConsole.admins.allPermissions') : (admin.role?.name ?? '—')}</span>,
    },
    {
      key: 'kind',
      header: t('adminConsole.admins.table.account'),
      hideBelow: 'lg',
      cell: (admin) => <span className="text-muted">{admin.user.is_advocate ? t('adminConsole.admins.advocateAccount') : t('adminConsole.admins.adminAccount')}</span>,
    },
    {
      key: 'last',
      header: t('adminConsole.admins.table.lastSignIn'),
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (admin) => <span className="text-muted">{formatDateTime(admin.user.last_login_at, language) || '—'}</span>,
    },
    {
      // Phase 19 (D1): two-factor is required for every admin; the Owner Admin can reset another admin's.
      key: 'twoFactor',
      header: t('adminSecurity.admins.twoFactor'),
      hideBelow: 'md',
      cell: (admin) => (admin.two_factor ? <TwoFactorBadge enabled={admin.two_factor.enabled} /> : <span className="text-muted">—</span>),
    },
    {
      key: 'status',
      header: t('adminConsole.admins.table.status'),
      cell: (admin) => <Badge tone={STATUS_TONE[admin.status]}>{t(`adminConsole.admins.statuses.${admin.status}`)}</Badge>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminConsole.admins.table.actions')}</span>,
      align: 'right',
      cell: (admin) => {
        if (admin.is_me || (admin.is_owner && !isOwner)) return null
        if (admin.is_owner) return null
        const items = [
          can('admins.edit') && admin.status === 'active' ? { key: 'role', label: t('adminConsole.admins.changeRole'), onSelect: () => setAction({ kind: 'role', admin }) } : null,
          can('admins.suspend') && admin.status === 'active'
            ? { key: 'suspend', label: t('adminConsole.admins.suspend'), onSelect: () => setAction({ kind: 'status', admin, status: 'suspended' }) }
            : null,
          can('admins.suspend') && admin.status !== 'active'
            ? { key: 'restore', label: t('adminConsole.admins.restore'), onSelect: () => setAction({ kind: 'status', admin, status: 'active' }) }
            : null,
          can('admins.suspend') && admin.status !== 'revoked'
            ? { key: 'revoke', label: t('adminConsole.admins.revoke'), danger: true, onSelect: () => setAction({ kind: 'status', admin, status: 'revoked' }) }
            : null,
          isOwner && admin.two_factor?.enabled
            ? { key: 'reset-two-factor', label: t('adminSecurity.admins.reset'), danger: true, onSelect: () => setAction({ kind: 'resetTwoFactor', admin }) }
            : null,
          isOwner && admin.status === 'active'
            ? { key: 'transfer', label: t('adminConsole.admins.transfer'), icon: Crown, onSelect: () => setAction({ kind: 'transfer', admin }) }
            : null,
        ]
        if (!items.some(Boolean)) return null
        return <Menu label={t('adminConsole.admins.actionsFor', { name: admin.user.name ?? '' })} trigger={<MoreHorizontal size={18} aria-hidden />} items={items} align="right" />
      },
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-admins">
      <PageHeader
        title={t('adminConsole.admins.title')}
        description={t('adminConsole.admins.description')}
        actions={
          can('admins.create') ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={MailPlus} onClick={() => setAction({ kind: 'invite' })}>
                {t('adminConsole.admins.invite')}
              </Button>
              <Button icon={UserPlus} onClick={() => setAction({ kind: 'create' })}>
                {t('adminConsole.admins.create')}
              </Button>
            </div>
          ) : null
        }
      />

      <FilterBar label={t('adminConsole.admins.filters')}>
        <SearchField
          label={t('adminConsole.admins.search')}
          showLabel
          value={search}
          placeholder={t('adminConsole.admins.searchPlaceholder')}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          className="sm:col-span-2 lg:w-80"
        />
        <Select
          label={t('adminConsole.admins.table.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminConsole.anyStatus')}</option>
          {ADMIN_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`adminConsole.admins.statuses.${value}`)}
            </option>
          ))}
        </Select>
        {roles.data ? (
          <Select
            label={t('adminConsole.admins.table.role')}
            value={role}
            onChange={(e) => {
              setRole(e.target.value)
              setPage(1)
            }}
          >
            <option value="">{t('adminConsole.admins.anyRole')}</option>
            {roles.data.roles.map((item) => (
              <option key={item.uuid} value={item.uuid}>
                {item.name}
              </option>
            ))}
          </Select>
        ) : null}
      </FilterBar>

      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.invitations.length > 0 ? (
            <Card data-testid="admin-invitations">
              <CardHeader title={t('adminConsole.admins.pendingInvitations')} />
              <CardBody>
                <ul className="flex flex-col divide-y divide-border">
                  {query.data.invitations.map((invitation) => (
                    <li key={invitation.uuid} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 basis-full sm:flex-1">
                        <p className="font-medium text-foreground">{invitation.name ?? invitation.email}</p>
                        <p className="text-xs text-muted">
                          {invitation.role.name} · {t('adminConsole.admins.expires', { date: formatDateTime(invitation.expires_at, language) })}
                        </p>
                      </div>
                      {can('admins.create') ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={X}
                          loading={cancelInvitation.isPending && cancelInvitation.variables === invitation.uuid}
                          onClick={() =>
                            cancelInvitation.mutate(invitation.uuid, {
                              onSuccess: (message) => toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' }),
                              onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' }),
                            })
                          }
                        >
                          {t('adminConsole.admins.cancelInvitation')}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          {query.data.items.length === 0 ? (
            <Card>
              <EmptyState icon={filtered ? Search : ShieldCheck} title={t(filtered ? 'adminConsole.noMatchTitle' : 'adminConsole.admins.emptyTitle')} description={t(filtered ? 'adminConsole.noMatch' : 'adminConsole.admins.empty')} />
            </Card>
          ) : (
            <Table<AdminAccount>
              caption={t('adminConsole.admins.title')}
              columns={columns}
              rows={query.data.items}
              rowKey={(row) => row.uuid}
              footer={
                <Pagination
                  page={query.data.pagination.page}
                  lastPage={query.data.pagination.last_page}
                  total={query.data.pagination.total}
                  perPage={query.data.pagination.per_page}
                  onChange={setPage}
                />
              }
            />
          )}
        </>
      )}

      {action?.kind === 'resetTwoFactor' ? (
        <ResetTwoFactorDialog admin={action.admin} onClose={() => setAction(null)} />
      ) : action ? (
        <ActionDialog action={action} roles={roles.data?.roles ?? []} grantable={roles.data?.grantable ?? []} onClose={() => setAction(null)} />
      ) : null}
    </div>
  )
}

/**
 * Phase 19 (D1): the Owner Admin resets another admin's two-factor (reason, password again, audited). The admin's website
 * sessions end and they set two-factor up again at their next console sign-in.
 */
function ResetTwoFactorDialog({ admin, onClose }: { admin: AdminAccount; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const reset = useAdminWrite((reason: string) => ({ path: `/admin/admins/${admin.uuid}/reset-two-factor`, method: 'POST', body: { reason } }))
  return (
    <ReasonDialog
      open
      title={t('adminSecurity.admins.resetTitle', { name: admin.user.name ?? '' })}
      description={t('adminSecurity.admins.resetHelp')}
      confirmLabel={t('adminSecurity.admins.reset')}
      tone="danger"
      loading={reset.isPending}
      error={reset.error}
      onCancel={onClose}
      onConfirm={(reason) =>
        reset.mutate(reason, {
          onSuccess: (message) => {
            toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
            onClose()
          },
        })
      }
    />
  )
}

function ActionDialog({
  action,
  roles,
  grantable,
  onClose,
}: {
  action: Exclude<Action, { kind: 'resetTwoFactor' }>
  roles: { uuid: string; name: string; permissions: string[] }[]
  grantable: string[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const current = 'admin' in action ? action.admin : null
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [reason, setReason] = useState('')
  // Only roles the admin could give (all of their permissions held), as the server requires.
  const assignable = roles.filter((role) => role.permissions.every((permission) => grantable.includes(permission)))
  const [role, setRole] = useState(current?.role?.uuid ?? assignable[0]?.uuid ?? '')

  const write = useAdminWrite(() => {
    switch (action.kind) {
      case 'create':
        return { path: '/admin/admins', method: 'POST', body: { name, email, role } }
      case 'invite':
        return { path: '/admin/admins/invitations', method: 'POST', body: { email, role, message: message || null } }
      case 'role':
        return { path: `/admin/admins/${action.admin.uuid}/role`, method: 'PATCH', body: { role } }
      case 'status':
        return { path: `/admin/admins/${action.admin.uuid}/status`, method: 'POST', body: { status: action.status, reason } }
      case 'transfer':
        return { path: `/admin/admins/${action.admin.uuid}/transfer-ownership`, method: 'POST', body: { reason } }
    }
  })
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(undefined, {
      onSuccess: (text) => {
        toast.show({ title: text ?? t('adminConsole.saved'), tone: 'success' })
        onClose()
      },
    })
  }

  const who = current?.user.name ?? ''
  const title =
    action.kind === 'create'
      ? t('adminConsole.admins.create')
      : action.kind === 'invite'
        ? t('adminConsole.admins.invite')
        : action.kind === 'role'
          ? t('adminConsole.admins.changeRoleOf', { name: who })
          : action.kind === 'transfer'
            ? t('adminConsole.admins.transferTo', { name: who })
            : t(`adminConsole.admins.statusTitle.${action.status}`, { name: who })
  const description =
    action.kind === 'create'
      ? t('adminConsole.admins.createHelp')
      : action.kind === 'invite'
        ? t('adminConsole.admins.inviteHelp')
        : action.kind === 'transfer'
          ? t('adminConsole.admins.transferHelp')
          : action.kind === 'status'
            ? t(`adminConsole.admins.statusHelp.${action.status}`)
            : undefined
  const needsRole = action.kind === 'create' || action.kind === 'invite' || action.kind === 'role'
  const needsReason = action.kind === 'status' || action.kind === 'transfer'
  const danger = (action.kind === 'status' && action.status !== 'active') || action.kind === 'transfer'

  return (
    <Dialog open title={title} description={description} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="admin-action-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {action.kind === 'create' ? <Input label={t('adminConsole.admins.name')} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required /> : null}
        {action.kind === 'create' || action.kind === 'invite' ? (
          <Input label={t('auth.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
        ) : null}
        {needsRole ? (
          <Select label={t('adminConsole.admins.table.role')} value={role} onChange={(e) => setRole(e.target.value)} error={errors.role} required>
            {assignable.map((item) => (
              <option key={item.uuid} value={item.uuid}>
                {item.name}
              </option>
            ))}
          </Select>
        ) : null}
        {action.kind === 'invite' ? (
          <Textarea label={t('adminConsole.admins.inviteMessage')} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3} error={errors.message} />
        ) : null}
        {needsReason ? (
          <Textarea label={t('adminConsole.reason')} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} error={errors.reason} required />
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={write.isPending} disabled={(needsReason && reason.trim().length < 3) || (needsRole && !role)}>
            {t('adminConsole.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
