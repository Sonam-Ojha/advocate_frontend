import { Check, RotateCcw, Save } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Select } from '@/components/ui'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { permissionDescription, permissionLabel, roleLabel } from './format'
import { chamberCan } from './permissions'
import { useChamberRoles, useRoleMutations } from './queries'
import type { Chamber, ChamberRoles, MembershipRole } from './types'

/**
 * Roles tab: permission matrix (permission × role) from 768 px up; on phones
 * one role at a time (role picker + permission list), so the editable roles
 * are not hidden in a sideways-scrolling table. Members with members.manage
 * edit it and reset a role to the defaults; others read it.
 */
export function RolesPanel({ chamber }: { chamber: Chamber }) {
  const { t } = useTranslation()
  const query = useChamberRoles(chamber.uuid)
  const [notice, setNotice] = useState<string | null>(null)
  const data = query.data

  return (
    <Card data-testid="chamber-roles">
      <CardHeader title={t('chambers.roles.title')} description={t('chambers.roles.description')} />
      <CardBody className="flex flex-col gap-4">
        {notice ? (
          <Alert tone="success" role="status">
            {notice}
          </Alert>
        ) : null}
        {!data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <RolesMatrix
            key={JSON.stringify(data.roles)}
            chamber={chamber}
            data={data}
            editable={chamberCan(chamber, 'members.manage')}
            onDone={setNotice}
          />
        )}
      </CardBody>
    </Card>
  )
}

function RolesMatrix({
  chamber,
  data,
  editable,
  onDone,
}: {
  chamber: Chamber
  data: ChamberRoles
  editable: boolean
  onDone: (message: string | null) => void
}) {
  const { t } = useTranslation()
  const { save, reset } = useRoleMutations(chamber.uuid)
  const initial = Object.fromEntries(data.roles.map((r) => [r.role, r.permissions]))
  const [draft, setDraft] = useState<Record<string, string[]>>(initial)
  const [saving, setSaving] = useState(false)
  const assignable = new Set<string>(data.assignable_roles)
  const canEdit = (role: string) => editable && assignable.has(role)
  const fixed = (role: string) => role === 'owner' || role === 'admin'
  const dirty = data.roles.filter(
    (r) => canEdit(r.role) && (draft[r.role].length !== r.permissions.length || draft[r.role].some((p) => !r.permissions.includes(p))),
  )
  const message = requestError(save.error ?? reset.error, t)
  // Phones: one role at a time (the owner and administrator always have every permission).
  const wide = useMediaQuery('(min-width: 768px)')
  const pickable = data.roles.filter((r) => !fixed(r.role))
  const [picked, setPicked] = useState<MembershipRole | undefined>(pickable[0]?.role)
  const current = pickable.find((r) => r.role === picked) ?? pickable[0]

  const toggle = (role: string, permission: string, on: boolean) =>
    setDraft((existing) => ({
      ...existing,
      [role]: on ? [...existing[role], permission] : existing[role].filter((p) => p !== permission),
    }))

  const saveAll = async () => {
    onDone(null)
    setSaving(true)
    try {
      for (const r of dirty) {
        // Keep the API's permission order.
        await save.mutateAsync({ role: r.role, permissions: data.permissions.filter((p) => draft[r.role].includes(p)) })
      }
      onDone(t('chambers.roles.saved'))
    } catch {
      // Shown from save.error.
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {!editable ? <Alert tone="info">{t('chambers.roles.readOnly')}</Alert> : null}
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {!wide && current ? (
        <div className="flex flex-col gap-3" data-testid="role-permissions-list">
          <Select
            label={t('chambers.roles.rolePicker')}
            hint={t('chambers.roles.rolePickerHint')}
            value={current.role}
            onChange={(event) => setPicked(pickable.find((r) => r.role === event.target.value)?.role)}
          >
            {pickable.map((r) => (
              <option key={r.role} value={r.role}>
                {r.customized ? `${roleLabel(r.role, t)} (${t('chambers.roles.customized')})` : roleLabel(r.role, t)}
              </option>
            ))}
          </Select>
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
            {data.permissions.map((permission) => {
              const id = `role-${current.role}-${permission}`
              return (
                <li key={permission} className="flex items-start gap-3 px-3 py-2.5">
                  <input
                    id={id}
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 rounded-sm border-border accent-primary focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
                    aria-label={t('chambers.roles.checkbox', { permission: permissionLabel(permission, t), role: roleLabel(current.role, t) })}
                    checked={draft[current.role]?.includes(permission) ?? false}
                    disabled={!canEdit(current.role)}
                    onChange={(event) => toggle(current.role, permission, event.target.checked)}
                  />
                  <label htmlFor={id} className="min-w-0 text-sm">
                    <span className="block font-medium text-foreground">{permissionLabel(permission, t)}</span>
                    <span className="block text-xs text-muted">{permissionDescription(permission, t)}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <div className="-mx-5 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <caption className="sr-only">{t('chambers.roles.title')}</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="sticky left-0 z-10 bg-surface px-5 py-2 text-left text-xs font-medium text-muted sm:pl-0">
                  {t('chambers.roles.permission')}
                </th>
                {data.roles.map((r) => (
                  <th key={r.role} scope="col" className="px-2 py-2 text-center align-bottom text-xs font-semibold text-foreground">
                    <span className="flex flex-col items-center gap-1">
                      {roleLabel(r.role, t)}
                      {r.customized ? <Badge tone="warning">{t('chambers.roles.customized')}</Badge> : null}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.permissions.map((permission) => (
                <tr key={permission} className="border-b border-border last:border-0">
                  <th scope="row" className="sticky left-0 z-10 max-w-64 bg-surface px-5 py-2.5 text-left font-normal sm:pl-0">
                    <span className="block font-medium text-foreground">{permissionLabel(permission, t)}</span>
                    <span className="block text-xs text-muted">{permissionDescription(permission, t)}</span>
                  </th>
                  {data.roles.map((r) => (
                    <td key={r.role} className="px-2 py-2.5 text-center">
                      {fixed(r.role) ? (
                        <span className="inline-flex items-center justify-center text-success-strong" title={t('chambers.roles.allPermissions')}>
                          <Check size={18} aria-hidden />
                          <span className="sr-only">{t('chambers.roles.allPermissions')}</span>
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          className="size-4 rounded-sm border-border accent-primary focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
                          aria-label={t('chambers.roles.checkbox', { permission: permissionLabel(permission, t), role: roleLabel(r.role, t) })}
                          checked={draft[r.role]?.includes(permission) ?? false}
                          disabled={!canEdit(r.role)}
                          onChange={(event) => toggle(r.role, permission, event.target.checked)}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editable ? (
        <div className="flex flex-col gap-3">
          <Button icon={Save} className="self-start" disabled={dirty.length === 0} loading={saving} onClick={() => void saveAll()}>
            {t('chambers.roles.save')}
          </Button>
          <ul className="flex flex-wrap gap-2">
            {data.roles
              .filter((r) => r.customized && canEdit(r.role))
              .map((r) => (
                <li key={r.role}>
                  <ConfirmAction
                    label={t('chambers.roles.reset', { role: roleLabel(r.role, t) })}
                    question={t('chambers.roles.resetConfirm', { role: roleLabel(r.role, t) })}
                    confirmLabel={t('chambers.roles.reset', { role: roleLabel(r.role, t) })}
                    icon={RotateCcw}
                    pending={reset.isPending && reset.variables === r.role}
                    onConfirm={() => {
                      onDone(null)
                      reset.mutate(r.role, { onSuccess: () => onDone(t('chambers.roles.resetDone', { role: roleLabel(r.role, t) })) })
                    }}
                  />
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
