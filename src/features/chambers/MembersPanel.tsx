import { LogOut, Mail, Phone, Save, Send, Settings2, UserMinus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Alert, Avatar, Badge, Button, Card, CardBody, CardHeader, EmptyState, Input, Select, Textarea } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { getSelectedPractice, setSelectedPractice } from '@/lib/api/practice'
import { paths } from '@/routes/paths'
import { PermissionChecklist, RoleBadge } from './components'
import { roleLabel } from './format'
import { chamberCan } from './permissions'
import { useResetPracticeData } from './practice'
import { useChamberMembers, useInviteMember, useLeaveChamber, useRemoveMember, useUpdateMember } from './queries'
import { ASSIGNABLE_ROLES, type AssignableRole, type Chamber, type ChamberMember } from './types'

/** Members tab: list, invite form, per-member role / permissions / removal, and leaving. */
export function MembersPanel({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation()
  const query = useChamberMembers(chamber.uuid)
  const [open, setOpen] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const manage = chamberCan(chamber, 'members.manage')
  const members = query.data?.items ?? []

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3" data-testid="chamber-members">
      <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
        <Card>
          <CardHeader title={t('chambers.members.title')} description={t('chambers.members.description')} />
          <CardBody className="flex flex-col gap-4">
            {notice ? (
              <Alert tone="success" role="status">
                {notice}
              </Alert>
            ) : null}
            {!query.data ? (
              <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
            ) : members.length === 0 ? (
              <EmptyState icon={Users} title={t('chambers.workload.empty')} as="h3" />
            ) : (
              <ul className="flex flex-col divide-y divide-border" aria-label={t('chambers.members.title')}>
                {members.map((member) => {
                  const editable = manage && !member.is_owner && !member.me
                  const expanded = open === member.uuid
                  return (
                    <li key={member.uuid} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-testid="member-row">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={member.name} size="md" />
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-2">
                              <Link to={paths.advocate.chamberMember(chamber.uuid, member.uuid)} className="truncate font-medium text-primary hover:underline">
                                {member.name}
                              </Link>
                              {member.me ? <Badge tone="primary">{t('chambers.members.you')}</Badge> : null}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                              <RoleBadge role={member.role} />
                              {member.custom_permissions ? <Badge tone="warning">{t('chambers.members.custom')}</Badge> : null}
                              {member.joined_at ? <span>{t('chambers.members.joined', { date: formatDate(member.joined_at, i18n.resolvedLanguage) })}</span> : null}
                            </p>
                            {member.email || member.phone ? (
                              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                                {member.phone ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Phone size={12} aria-hidden />
                                    {member.phone}
                                  </span>
                                ) : null}
                                {member.email ? (
                                  <span className="inline-flex items-center gap-1 break-all">
                                    <Mail size={12} aria-hidden />
                                    {member.email}
                                  </span>
                                ) : null}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        {editable ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={Settings2}
                            aria-expanded={expanded}
                            aria-label={`${t(expanded ? 'chambers.members.close' : 'chambers.members.manage')}: ${member.name}`}
                            onClick={() => {
                              setNotice(null)
                              setOpen(expanded ? null : member.uuid)
                            }}
                          >
                            {t(expanded ? 'chambers.members.close' : 'chambers.members.manage')}
                          </Button>
                        ) : null}
                      </div>
                      {editable && expanded ? (
                        <MemberManager
                          key={member.uuid}
                          chamber={chamber}
                          member={member}
                          members={members}
                          onRemoved={(text) => {
                            setOpen(null)
                            setNotice(text)
                          }}
                        />
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </CardBody>
        </Card>
        {chamber.role !== 'owner' ? <LeaveChamber chamber={chamber} /> : null}
      </div>
      {chamberCan(chamber, 'members.invite') ? <InviteForm chamber={chamber} /> : null}
    </div>
  )
}

/** Inline editor for one member: role, custom permissions, removal with reassignment. */
function MemberManager({
  chamber,
  member,
  members,
  onRemoved,
}: {
  chamber: Chamber
  member: ChamberMember
  members: ChamberMember[]
  onRemoved: (message: string) => void
}) {
  const { t } = useTranslation()
  const update = useUpdateMember(chamber.uuid)
  const remove = useRemoveMember(chamber.uuid)
  const [role, setRole] = useState<string>(member.role)
  const [permissions, setPermissions] = useState<string[]>(member.permissions)
  // Follow the server after a save (e.g. "use the role's permissions" returns the role's list).
  const serverState = `${member.role}|${member.permissions.join()}`
  const [synced, setSynced] = useState(serverState)
  if (synced !== serverState) {
    setSynced(serverState)
    setRole(member.role)
    setPermissions(member.permissions)
  }
  const [saved, setSaved] = useState<string | null>(null)
  const others = members.filter((m) => m.uuid !== member.uuid)
  const owner = others.find((m) => m.is_owner)
  const [reassignTo, setReassignTo] = useState(owner?.uuid ?? others[0]?.uuid ?? '')
  const errors = fieldErrors(update.error)
  const message = requestError(update.error ?? remove.error, t)

  const patch = (input: { role?: string; permissions?: string[] | null }, done: string) => {
    setSaved(null)
    update.mutate({ user: member.uuid, ...input }, { onSuccess: () => setSaved(done) })
  }

  return (
    <div className="flex flex-col gap-5 rounded-control border border-border bg-background p-4" data-testid="member-manager">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {saved ? (
        <Alert tone="success" role="status">
          {saved}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Select label={t('chambers.members.role')} value={role} onChange={(e) => setRole(e.target.value)} error={errors.role} className="sm:w-64">
          {ASSIGNABLE_ROLES.map((value) => (
            <option key={value} value={value}>
              {roleLabel(value, t)}
            </option>
          ))}
        </Select>
        <Button
          variant="secondary"
          icon={Save}
          disabled={role === member.role}
          loading={update.isPending && update.variables?.role !== undefined}
          onClick={() => patch({ role }, t('chambers.members.roleSaved'))}
        >
          {t('chambers.members.saveRole')}
        </Button>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-semibold text-foreground">{t('chambers.members.permissions')}</legend>
        <p className="-mt-1 text-xs text-muted">{t('chambers.members.permissionsHint')}</p>
        <PermissionChecklist value={permissions} onChange={setPermissions} />
        {errors.permissions ? <p className="text-xs font-medium text-danger-strong">{errors.permissions}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button
            icon={Save}
            loading={update.isPending && Array.isArray(update.variables?.permissions)}
            onClick={() => patch({ permissions }, t('chambers.members.permissionsSaved'))}
          >
            {t('chambers.members.savePermissions')}
          </Button>
          {member.custom_permissions ? (
            <Button
              variant="ghost"
              loading={update.isPending && update.variables?.permissions === null}
              onClick={() => patch({ permissions: null }, t('chambers.members.permissionsSaved'))}
            >
              {t('chambers.members.useRole')}
            </Button>
          ) : null}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <p className="text-sm font-semibold text-foreground">{t('chambers.members.remove')}</p>
        <p className="text-xs text-muted">{t('chambers.members.removeHint')}</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Select label={t('chambers.members.reassignTo')} value={reassignTo} onChange={(e) => setReassignTo(e.target.value)} className="sm:w-72">
            {others.map((m) => (
              <option key={m.uuid} value={m.uuid}>
                {m.is_owner ? t('chambers.members.reassignOwner', { name: m.name }) : `${m.name} (${roleLabel(m.role, t)})`}
              </option>
            ))}
          </Select>
          <ConfirmAction
            label={t('chambers.members.remove')}
            question={t('chambers.members.removeConfirm', { name: member.name })}
            confirmLabel={t('chambers.members.remove')}
            icon={UserMinus}
            variant="danger"
            pending={remove.isPending}
            onConfirm={() =>
              remove.mutate(
                { user: member.uuid, reassign_to: reassignTo || null },
                { onSuccess: (data) => onRemoved(t('chambers.members.removed', { name: member.name, ...data.reassigned })) },
              )
            }
          />
        </div>
      </div>
    </div>
  )
}

/** Invite an advocate by mobile number or email. */
function InviteForm({ chamber }: { chamber: Chamber }) {
  const { t } = useTranslation()
  const invite = useInviteMember(chamber.uuid)
  const manage = chamberCan(chamber, 'members.manage')
  const roles = ASSIGNABLE_ROLES.filter((role) => manage || role !== 'senior_advocate')
  const [contact, setContact] = useState('')
  const [role, setRole] = useState<AssignableRole>('junior_advocate')
  const [note, setNote] = useState('')
  const [local, setLocal] = useState<Record<string, string>>({})
  const [sent, setSent] = useState<string | null>(null)
  const errors = { ...fieldErrors(invite.error), ...local }
  const message = requestError(invite.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSent(null)
    const value = contact.trim()
    setLocal(value === '' ? { contact: t('chambers.invite.contactRequired') } : {})
    if (value === '') return
    invite.mutate(
      { contact: value, role, message: note.trim() || null },
      {
        onSuccess: () => {
          setSent(t('chambers.invite.sent', { contact: value }))
          setContact('')
          setNote('')
        },
      },
    )
  }

  return (
    <Card className="self-start" data-testid="chamber-invite-form">
      <CardHeader title={t('chambers.invite.title')} description={t('chambers.invite.description')} />
      <CardBody>
        <form onSubmit={submit} noValidate aria-label={t('chambers.invite.title')} className="flex flex-col gap-4">
          {sent ? (
            <Alert tone="success" role="status">
              {sent}
            </Alert>
          ) : null}
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          <Input
            label={t('chambers.invite.contact')}
            hint={t('chambers.invite.contactHint')}
            value={contact}
            autoComplete="off"
            onChange={(e) => setContact(e.target.value)}
            error={errors.contact}
            required
          />
          <Select
            label={t('chambers.invite.role')}
            value={role}
            onChange={(e) => setRole(e.target.value as AssignableRole)}
            error={errors.role}
            hint={manage ? undefined : t('chambers.invite.seniorNeedsManage')}
          >
            {roles.map((value) => (
              <option key={value} value={value}>
                {roleLabel(value, t)}
              </option>
            ))}
          </Select>
          <Textarea label={t('chambers.invite.message')} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} error={errors.message} />
          <Button type="submit" icon={Send} loading={invite.isPending} className="self-start">
            {t('chambers.invite.send')}
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}

/** A member (not the owner) leaves; their work goes to the owner. */
function LeaveChamber({ chamber }: { chamber: Chamber }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const leave = useLeaveChamber(chamber.uuid)
  const reset = useResetPracticeData()
  const message = requestError(leave.error, t)
  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        <div>
          <ConfirmAction
            label={t('chambers.members.leave')}
            question={t('chambers.members.leaveConfirm')}
            confirmLabel={t('chambers.members.leave')}
            icon={LogOut}
            variant="danger"
            pending={leave.isPending}
            onConfirm={() =>
              leave.mutate(undefined, {
                onSuccess: () => {
                  if (getSelectedPractice() === chamber.uuid) {
                    setSelectedPractice(null)
                    reset()
                  }
                  void navigate(paths.advocate.chambers, { replace: true })
                },
              })
            }
          />
        </div>
      </CardBody>
    </Card>
  )
}
