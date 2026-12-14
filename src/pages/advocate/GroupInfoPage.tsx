import { ArrowLeft, Camera, Check, Crown, Flag, LogOut, MessageSquare, ShieldCheck, ShieldOff, Trash2, UserMinus, UserPlus, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Badge, Breadcrumbs, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, EmptyState, Input, PageHeader, SegmentedControl, SkeletonProfile, SkeletonRows, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { useAuth } from '@/features/auth/context'
import { ChatAvatar } from '@/features/chat/components'
import { ReportDialog } from '@/features/chat/Dialogs'
import { errorText, presenceText } from '@/features/chat/format'
import {
  useContacts,
  useConversation,
  useDecideRequest,
  useGroupPhotoUpload,
  useGroupRequests,
  useInviteMembers,
  useMemberActions,
  useUpdateGroup,
} from '@/features/chat/queries'
import type { ConversationDetail, ConversationMember, GroupPosting, GroupVisibility } from '@/features/chat/types'
import { ConfirmAction } from '@/features/practice/components'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** Group info (advocates): photo, details, members and roles, invitations, join requests, leave, transfer, report. */
export function GroupInfoPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const { user } = useAuth()
  const query = useConversation(uuid)
  const [reporting, setReporting] = useState(false)
  const data = query.data

  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <GroupCrumbs />
        {query.isError ? (
          <Card>
            <EmptyState
              icon={MessageSquare}
              tone="neutral"
              title={t('chat.conversation.notFound')}
              description={t('chat.conversation.notFoundHint')}
              action={
                <ButtonLink to={paths.advocate.chatTab('groups')} variant="secondary" icon={ArrowLeft}>
                  {t('chat.groups.back')}
                </ButtonLink>
              }
            />
          </Card>
        ) : (
          <SkeletonProfile label={t('chat.loading')} />
        )}
      </div>
    )
  }
  if (data.type !== 'group' || !data.group)
    return (
      <div className="flex flex-col gap-6">
        <GroupCrumbs />
        <Card>
          <EmptyState icon={MessageSquare} tone="neutral" title={t('chat.conversation.notFound')} />
        </Card>
      </div>
    )
  const me = user?.uuid ?? null
  const role = data.group.my_role
  const admin = data.can.manage

  return (
    <div className="flex flex-col gap-6" data-testid="group-info">
      <GroupCrumbs />
      <div className="flex min-w-0 items-start gap-4">
        <ChatAvatar initials={data.initials} size="lg" group={data.group} groupUuid={uuid} />
        <PageHeader
          className="min-w-0 flex-1"
          title={data.title}
          meta={
            <>
              <Badge tone={data.group.visibility === 'public' ? 'primary' : 'neutral'}>{t(`chat.groups.${data.group.visibility === 'public' ? 'public' : 'private'}`)}</Badge>
              {data.group.chamber ? <Badge tone="accent">{t('chat.groups.chamberGroup', { name: data.group.chamber.name })}</Badge> : null}
              {data.closed ? <Badge tone="danger">{t('chat.groups.closed')}</Badge> : null}
              <span>{t('chat.conversation.members', { count: data.group.member_count })}</span>
            </>
          }
          actions={
            <>
              <ButtonLink to={paths.advocate.conversation(uuid)} icon={MessageSquare} variant="secondary">
                {t('chat.groups.openChat')}
              </ButtonLink>
              <Button variant="ghost" icon={Flag} onClick={() => setReporting(true)}>
                {t('chat.report.group')}
              </Button>
            </>
          }
        />
      </div>
      {data.group.description ? (
        <Card>
          <CardBody>
            <p className="max-w-3xl text-sm break-words whitespace-pre-line text-foreground">{data.group.description}</p>
          </CardBody>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          {admin ? <PhotoCard data={data} /> : null}
          {admin ? <DetailsCard key={`${data.title}-${data.group.description}-${data.group.visibility}-${data.group.posting}-${data.group.join_approval}`} data={data} /> : null}
          {admin ? <RequestsCard uuid={uuid} /> : null}
          {admin ? <InviteCard data={data} /> : null}
        </div>
        <div className="flex flex-col gap-6">
          <MembersCard data={data} me={me} />
          <LeaveCard uuid={uuid} owner={role === 'owner'} />
        </div>
      </div>
      <ReportDialog target={reporting ? { type: 'group', id: uuid, name: data.title } : null} onClose={() => setReporting(false)} />
    </div>
  )
}

/** Chat › Groups (the group's own chat is the "Open chat" action). */
function GroupCrumbs() {
  const { t } = useTranslation()
  return (
    <Breadcrumbs
      items={[
        { label: t('chat.title'), to: paths.advocate.chat },
        { label: t('chat.tabs.groups'), to: paths.advocate.chatTab('groups') },
      ]}
    />
  )
}

function PhotoCard({ data }: { data: ConversationDetail }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const { upload, remove } = useGroupPhotoUpload(data.uuid)
  const error = errorText(upload.error ?? remove.error, t) ?? fieldErrors(upload.error).photo
  return (
    <Card>
      <CardHeader title={t('chat.groups.photo')} description={t('chat.groups.photoHint')} />
      <CardBody className="flex flex-wrap items-center gap-3">
        <ChatAvatar initials={data.initials} size="lg" group={data.group} groupUuid={data.uuid} />
        <input
          ref={input}
          type="file"
          accept=".jpg,.jpeg,.png,.webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) upload.mutate(file)
            event.target.value = ''
          }}
        />
        <Button variant="secondary" icon={Camera} loading={upload.isPending} onClick={() => input.current?.click()}>
          {data.group?.has_photo ? t('chat.groups.changePhoto') : t('chat.groups.addPhoto')}
        </Button>
        {data.group?.has_photo ? (
          <ConfirmAction label={t('chat.groups.removePhoto')} question={t('chat.groups.removePhotoConfirm')} confirmLabel={t('chat.groups.removePhoto')} icon={Trash2} variant="danger" pending={remove.isPending} onConfirm={() => remove.mutate()} />
        ) : null}
        {error ? (
          <p role="alert" className="basis-full text-sm text-danger-strong">
            {error}
          </p>
        ) : null}
      </CardBody>
    </Card>
  )
}

function DetailsCard({ data }: { data: ConversationDetail }) {
  const { t } = useTranslation()
  const update = useUpdateGroup(data.uuid)
  const [name, setName] = useState(data.title)
  const [description, setDescription] = useState(data.group?.description ?? '')
  const [visibility, setVisibility] = useState<GroupVisibility>(data.group?.visibility ?? 'private')
  const [joinApproval, setJoinApproval] = useState(Boolean(data.group?.join_approval))
  const [posting, setPosting] = useState<GroupPosting>(data.group?.posting ?? 'everyone')
  const [saved, setSaved] = useState(false)
  const errors = fieldErrors(update.error)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSaved(false)
    update.mutate({ name: name.trim(), description: description.trim() || null, visibility, join_approval: joinApproval, posting }, { onSuccess: () => setSaved(true) })
  }

  return (
    <Card>
      <CardHeader title={t('chat.groups.details')} />
      <CardBody>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Input label={t('chat.groups.name')} value={name} minLength={3} maxLength={80} onChange={(event) => setName(event.target.value)} error={errors.name} />
          <Textarea label={t('chat.groups.description')} value={description} maxLength={1000} onChange={(event) => setDescription(event.target.value)} error={errors.description} />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">{t('chat.groups.visibility')}</span>
            <SegmentedControl
              label={t('chat.groups.visibility')}
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: 'private', label: t('chat.groups.private') },
                { value: 'public', label: t('chat.groups.public') },
              ]}
            />
          </div>
          {visibility === 'public' ? <Checkbox label={t('chat.groups.joinApproval')} checked={joinApproval} onChange={(event) => setJoinApproval(event.target.checked)} /> : null}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">{t('chat.groups.posting')}</span>
            <SegmentedControl
              label={t('chat.groups.posting')}
              value={posting}
              onChange={setPosting}
              options={[
                { value: 'everyone', label: t('chat.groups.postingEveryone') },
                { value: 'admins', label: t('chat.groups.postingAdmins') },
              ]}
            />
          </div>
          {errorText(update.error, t) ? (
            <Alert tone="danger" role="alert">
              {errorText(update.error, t)}
            </Alert>
          ) : null}
          {saved ? (
            <Alert tone="success" role="status">
              {t('chat.groups.saved')}
            </Alert>
          ) : null}
          <div className="flex justify-end">
            <Button type="submit" loading={update.isPending}>
              {t('chat.save')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

function RequestsCard({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const requests = useGroupRequests(uuid, true)
  const decide = useDecideRequest(uuid)
  const items = (requests.data?.items ?? []).filter((item) => item.type === 'request')
  return (
    <Card>
      <CardHeader title={t('chat.groups.requests')} description={t('chat.groups.requestsHint')} />
      <CardBody>
        {requests.isPending ? (
          <SkeletonRows rows={2} label={t('chat.loading')} />
        ) : items.length === 0 ? (
          <p className="text-sm text-muted">{t('chat.groups.noRequests')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {items.map((item) => (
              <li key={item.uuid} className="flex flex-wrap items-center gap-3 py-3" data-testid="join-request">
                <ChatAvatar initials={item.user.initials} size="sm" />
                <div className="min-w-0 basis-full sm:flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{item.user.name}</p>
                  {item.message ? <p className="text-sm break-words text-muted">{item.message}</p> : null}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" icon={Check} loading={decide.isPending && decide.variables?.request === item.uuid && decide.variables.approve} onClick={() => decide.mutate({ request: item.uuid, approve: true })}>
                    {t('chat.groups.approve')}
                  </Button>
                  <Button size="sm" variant="secondary" icon={X} onClick={() => decide.mutate({ request: item.uuid, approve: false })}>
                    {t('chat.groups.decline')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {errorText(decide.error, t) ? (
          <Alert tone="danger" role="alert" className="mt-3">
            {errorText(decide.error, t)}
          </Alert>
        ) : null}
      </CardBody>
    </Card>
  )
}

function InviteCard({ data }: { data: ConversationDetail }) {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const contacts = useContacts(useDebouncedValue(q))
  const invite = useInviteMembers(data.uuid)
  const [selected, setSelected] = useState<string[]>([])
  const [done, setDone] = useState<number | null>(null)
  const memberIds = new Set(data.members.map((member) => member.uuid))
  const options = (contacts.data?.items ?? []).filter((contact) => contact.role === 'advocate' && !memberIds.has(contact.uuid))
  return (
    <Card>
      <CardHeader title={t('chat.groups.invite')} description={data.group?.chamber ? t('chat.groups.inviteChamberHint') : t('chat.groups.inviteHint')} />
      <CardBody className="flex flex-col gap-3">
        <Input label={t('chat.newChat.search')} hideLabel type="search" placeholder={t('chat.newChat.search')} value={q} onChange={(event) => setQ(event.target.value)} />
        {options.length === 0 ? (
          <p className="text-sm text-muted">{t('chat.groups.noContacts')}</p>
        ) : (
          <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {options.map((contact) => (
              <li key={contact.uuid} className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-surface-muted">
                <ChatAvatar initials={contact.initials} size="sm" />
                <Checkbox
                  className="min-w-0 flex-1"
                  label={contact.name}
                  checked={selected.includes(contact.uuid)}
                  onChange={(event) => setSelected((list) => (event.target.checked ? [...list, contact.uuid] : list.filter((uuid) => uuid !== contact.uuid)))}
                />
              </li>
            ))}
          </ul>
        )}
        {errorText(invite.error, t) ? (
          <Alert tone="danger" role="alert">
            {errorText(invite.error, t)}
          </Alert>
        ) : null}
        {done !== null ? (
          <Alert tone="success" role="status">
            {t('chat.groups.invited', { count: done })}
          </Alert>
        ) : null}
        <div className="flex justify-end">
          <Button
            icon={UserPlus}
            disabled={selected.length === 0}
            loading={invite.isPending}
            onClick={() =>
              invite.mutate(selected, {
                onSuccess: (result) => {
                  setDone(result.count)
                  setSelected([])
                },
              })
            }
          >
            {t('chat.groups.inviteSubmit', { count: selected.length })}
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}

function MembersCard({ data, me }: { data: ConversationDetail; me: string | null }) {
  const { t, i18n } = useTranslation()
  const actions = useMemberActions(data.uuid)
  const toast = useToast()
  const myRole = data.group?.my_role
  const error = errorText(actions.setRole.error ?? actions.remove.error ?? actions.transfer.error, t)
  const order = { owner: 0, admin: 1, member: 2 }
  const members = [...data.members].sort((a, b) => order[a.member_role] - order[b.member_role] || a.name.localeCompare(b.name))

  const controls = (member: ConversationMember) => {
    if (member.uuid === me || member.member_role === 'owner') return null
    const owner = myRole === 'owner'
    const canRemove = owner || (myRole === 'admin' && member.member_role === 'member')
    return (
      <div className="flex flex-wrap gap-2">
        {owner ? (
          member.member_role === 'admin' ? (
            <Button size="sm" variant="secondary" icon={ShieldOff} onClick={() => actions.setRole.mutate({ user: member.uuid, role: 'member' })}>
              {t('chat.groups.removeAdmin')}
            </Button>
          ) : (
            <Button size="sm" variant="secondary" icon={ShieldCheck} onClick={() => actions.setRole.mutate({ user: member.uuid, role: 'admin' })}>
              {t('chat.groups.makeAdmin')}
            </Button>
          )
        ) : null}
        {owner ? (
          <ConfirmAction label={t('chat.groups.transfer')} question={t('chat.groups.transferConfirm', { name: member.name })} confirmLabel={t('chat.groups.transfer')} icon={Crown} pending={actions.transfer.isPending} onConfirm={() => actions.transfer.mutate(member.uuid)} />
        ) : null}
        {canRemove ? (
          <ConfirmAction label={t('chat.groups.remove')} question={t('chat.groups.removeConfirm', { name: member.name })} confirmLabel={t('chat.groups.remove')} icon={UserMinus} variant="danger" pending={actions.remove.isPending} onConfirm={() => actions.remove.mutate(member.uuid, { onSuccess: () => toast.show({ title: t('ui.feedback.done'), tone: 'success' }) })} />
        ) : null}
      </div>
    )
  }

  return (
    <Card>
      <CardHeader title={t('chat.groups.membersTitle', { count: data.members.length })} />
      <CardBody>
        {error ? (
          <Alert tone="danger" role="alert" className="mb-3">
            {error}
          </Alert>
        ) : null}
        <ul className="flex flex-col divide-y divide-border">
          {members.map((member) => (
            <li key={member.uuid} className="flex flex-wrap items-center gap-3 py-3" data-testid="group-member">
              <ChatAvatar initials={member.initials} size="sm" online={Boolean(member.presence?.online)} />
              <div className="min-w-0 basis-full sm:flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                  <span className="min-w-0 truncate">{member.uuid === me ? t('chat.groups.youName', { name: member.name }) : member.name}</span>
                  {member.member_role !== 'member' ? <Badge tone={member.member_role === 'owner' ? 'accent' : 'primary'}>{t(`chat.groups.roles.${member.member_role}`)}</Badge> : null}
                </p>
                <p className="text-xs text-muted">{presenceText(member.presence, t, i18n.resolvedLanguage)}</p>
              </div>
              {controls(member)}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  )
}

function LeaveCard({ uuid, owner }: { uuid: string; owner: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { leave } = useMemberActions(uuid)
  const toast = useToast()
  return (
    <Card>
      <CardHeader title={t('chat.groups.leave')} description={owner ? t('chat.groups.ownerLeaveHint') : t('chat.groups.leaveHint')} />
      <CardBody className="flex flex-col gap-3">
        {errorText(leave.error, t) ? (
          <Alert tone="danger" role="alert">
            {errorText(leave.error, t)}
          </Alert>
        ) : null}
        <div>
          <ConfirmAction
            label={t('chat.groups.leave')}
            question={t('chat.groups.leaveConfirm')}
            confirmLabel={t('chat.groups.leave')}
            icon={LogOut}
            variant="danger"
            pending={leave.isPending}
            onConfirm={() =>
              leave.mutate(undefined, {
                onSuccess: () => {
                  toast.show({ title: t('ui.feedback.done'), tone: 'success' })
                  void navigate(paths.advocate.chatTab('groups'))
                },
              })
            }
          />
        </div>
      </CardBody>
    </Card>
  )
}
