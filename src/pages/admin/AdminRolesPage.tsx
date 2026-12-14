import { KeyRound, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, ConfirmDialog, Dialog, EmptyState, Input, PageHeader, QueryStates, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useAdminRoles, useAdminWrite } from '@/features/admin/queries'
import type { AdminRole, AdminRolesPayload } from '@/features/admin/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'

/**
 * Super Admin: admin roles and their permissions (Phase 16). Built-in roles keep their name but their permissions may be
 * adjusted; custom roles can be created and deleted when unused. Nobody can grant or remove a permission they lack.
 */
export function AdminRolesPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const query = useAdminRoles()
  const [editing, setEditing] = useState<AdminRole | 'new' | null>(null)
  const [deleting, setDeleting] = useState<AdminRole | null>(null)
  const remove = useAdminWrite((uuid: string) => ({ path: `/admin/roles/${uuid}`, method: 'DELETE' }))
  const toast = useToast()
  const editable = can('roles.edit')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-roles">
      <PageHeader
        title={t('adminConsole.roles.title')}
        description={t('adminConsole.roles.description')}
        actions={
          editable ? (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              {t('adminConsole.roles.create')}
            </Button>
          ) : null
        }
      />
      {!query.data ? (
        <QueryStates skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.roles.length === 0 ? (
        <Card>
          <EmptyState icon={KeyRound} title={t('adminConsole.roles.emptyTitle')} description={t('adminConsole.roles.empty')} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {query.data.roles.map((role) => (
            <Card key={role.uuid} data-testid={`role-${role.key}`}>
              <CardHeader
                as="h2"
                title={role.name}
                description={role.description ?? undefined}
                action={
                  <div className="flex flex-wrap justify-end gap-1">
                    {role.is_preset ? (
                      <Badge tone="neutral" icon={Lock}>
                        {t('adminConsole.roles.builtIn')}
                      </Badge>
                    ) : (
                      <Badge tone="primary">{t('adminConsole.roles.custom')}</Badge>
                    )}
                  </div>
                }
              />
              <CardBody className="flex flex-col gap-3">
                <p className="text-sm text-muted-strong">
                  {t('adminConsole.roles.summary', { permissions: role.permissions.length, admins: role.admins_count })}
                </p>
                <ModuleSummary role={role} payload={query.data} />
                {editable ? (
                  <div className="flex flex-wrap justify-end gap-2">
                    {!role.is_preset ? (
                      <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setDeleting(role)} disabled={role.admins_count > 0}>
                        {t('adminConsole.roles.delete')}
                      </Button>
                    ) : null}
                    <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(role)}>
                      {t('adminConsole.roles.edit')}
                    </Button>
                  </div>
                ) : null}
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {editing && query.data ? <RoleDialog role={editing === 'new' ? null : editing} payload={query.data} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        title={t('adminConsole.roles.deleteTitle', { name: deleting?.name ?? '' })}
        description={t('adminConsole.roles.deleteHelp')}
        confirmLabel={t('adminConsole.roles.delete')}
        tone="danger"
        loading={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.uuid, {
            onSuccess: (message) => {
              toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
              setDeleting(null)
            },
            onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' }),
          })
        }
      />
    </div>
  )
}

/** Modules the role can use, with the actions it holds in each. */
function ModuleSummary({ role, payload }: { role: AdminRole; payload: AdminRolesPayload }) {
  const { t } = useTranslation()
  const held = payload.modules
    .map((module) => ({ module: module.key, actions: module.actions.filter((action) => role.permissions.includes(`${module.key}.${action}`)) }))
    .filter((entry) => entry.actions.length > 0)
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t('adminConsole.roles.modules')}>
      {held.map((entry) => (
        <li key={entry.module}>
          <Badge tone="neutral">
            {t(`adminConsole.modules.${entry.module}`)}
            <span className="sr-only">: {entry.actions.map((action) => t(`adminConsole.actions.${action}`)).join(', ')}</span>
          </Badge>
        </li>
      ))}
    </ul>
  )
}

function RoleDialog({ role, payload, onClose }: { role: AdminRole | null; payload: AdminRolesPayload; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.is_preset ? '' : (role?.description ?? ''))
  const [permissions, setPermissions] = useState<string[]>(role?.permissions ?? ['dashboard.view'])
  const write = useAdminWrite(() =>
    role
      ? { path: `/admin/roles/${role.uuid}`, method: 'PATCH', body: role.is_preset ? { permissions } : { name, description: description || null, permissions } }
      : { path: '/admin/roles', method: 'POST', body: { name, description: description || null, permissions } },
  )
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))

  const toggle = (permission: string, on: boolean) =>
    setPermissions((current) => (on ? [...new Set([...current, permission])] : current.filter((value) => value !== permission)))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(undefined, {
      onSuccess: (message) => {
        toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
        onClose()
      },
    })
  }

  return (
    <Dialog open size="lg" title={role ? t('adminConsole.roles.editTitle', { name: role.name }) : t('adminConsole.roles.create')} description={t('adminConsole.roles.grantHelp')} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="role-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {role?.is_preset ? null : (
          <>
            <Input label={t('adminConsole.roles.name')} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required maxLength={100} />
            <Textarea label={t('adminConsole.roles.descriptionLabel')} value={description} onChange={(e) => setDescription(e.target.value)} error={errors.description} rows={2} maxLength={255} />
          </>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold text-foreground">{t('adminConsole.roles.permissions')}</legend>
          {errors.permissions ? <p className="text-sm text-danger-strong">{errors.permissions}</p> : null}
          <div className="divide-y divide-border rounded-card border border-border">
            {payload.modules.map((module) => (
              <div key={module.key} className="grid grid-cols-1 gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:items-center">
                <p className="text-sm font-medium text-foreground">{t(`adminConsole.modules.${module.key}`)}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {module.actions.map((action) => {
                    const permission = `${module.key}.${action}`
                    const allowed = payload.grantable.includes(permission)
                    return (
                      <Checkbox
                        key={permission}
                        label={t(`adminConsole.actions.${action}`)}
                        checked={permissions.includes(permission)}
                        disabled={!allowed}
                        onChange={(e) => toggle(permission, e.target.checked)}
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={write.isPending} disabled={permissions.length === 0 || (!role?.is_preset && name.trim().length < 2)}>
            {t('adminConsole.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
