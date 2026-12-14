import { UsersRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, FormActions, Input, PageHeader, SegmentedControl, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { useCurrentPractice } from '@/features/chambers/practice'
import { ChatAvatar } from '@/features/chat/components'
import { errorText } from '@/features/chat/format'
import { useContacts, useCreateGroup } from '@/features/chat/queries'
import type { GroupPosting, GroupVisibility } from '@/features/chat/types'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** New group (advocates): name, description, public / private, join approval, who may post, optional chamber, first members. */
export function GroupFormPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const create = useCreateGroup()
  const toast = useToast()
  const { practices } = useCurrentPractice()
  const chambers = practices.filter((practice) => practice.type === 'chamber' && (practice.role === 'owner' || practice.role === 'admin'))
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState<GroupVisibility>('private')
  const [joinApproval, setJoinApproval] = useState(true)
  const [posting, setPosting] = useState<GroupPosting>('everyone')
  const [chamber, setChamber] = useState('')
  const [members, setMembers] = useState<string[]>([])
  const [q, setQ] = useState('')
  const contacts = useContacts(useDebouncedValue(q))
  const advocates = (contacts.data?.items ?? []).filter((contact) => contact.role === 'advocate')
  const errors = fieldErrors(create.error)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    create.mutate(
      {
        name: name.trim(),
        description: description.trim() || null,
        visibility,
        join_approval: visibility === 'public' ? joinApproval : undefined,
        posting,
        chamber: chamber || null,
        members,
      },
      {
        onSuccess: (group) => {
          toast.show({ title: t('ui.feedback.created'), tone: 'success' })
          void navigate(paths.advocate.conversation(group.uuid))
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t('chat.title'), to: paths.advocate.chat },
          { label: t('chat.tabs.groups'), to: paths.advocate.chatTab('groups') },
        ]}
        title={t('chat.groups.createTitle')}
        description={t('chat.groups.createDescription')}
      />
      <form onSubmit={submit} className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2" noValidate>
        <Card>
          <CardHeader title={t('chat.groups.details')} />
          <CardBody className="flex flex-col gap-4">
            {errorText(create.error, t) ? (
              <Alert tone="danger" role="alert">
                {errorText(create.error, t)}
              </Alert>
            ) : null}
            <Input label={t('chat.groups.name')} required minLength={3} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} error={errors.name} />
            <Textarea label={t('chat.groups.description')} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} error={errors.description} />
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
              <p className="text-xs text-muted">{visibility === 'public' ? t('chat.groups.publicHint') : t('chat.groups.privateHint')}</p>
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
            {chambers.length > 0 ? (
              <Select label={t('chat.groups.chamber')} hint={t('chat.groups.chamberHint')} value={chamber} onChange={(event) => setChamber(event.target.value)} error={errors.chamber}>
                <option value="">{t('chat.groups.noChamber')}</option>
                {chambers.map((practice) => (
                  <option key={practice.uuid} value={practice.uuid}>
                    {practice.name}
                  </option>
                ))}
              </Select>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('chat.groups.addMembers')} description={t('chat.groups.addMembersHint')} />
          <CardBody className="flex flex-col gap-4">
            <Input label={t('chat.newChat.search')} hideLabel type="search" placeholder={t('chat.newChat.search')} value={q} onChange={(event) => setQ(event.target.value)} />
            {advocates.length === 0 ? (
              <p className="text-sm text-muted">{t('chat.groups.noContacts')}</p>
            ) : (
              <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
                {advocates.map((contact) => (
                  <li key={contact.uuid} className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-surface-muted">
                    <ChatAvatar initials={contact.initials} size="sm" />
                    <Checkbox
                      className="min-w-0 flex-1"
                      label={contact.name}
                      checked={members.includes(contact.uuid)}
                      onChange={(event) => setMembers((list) => (event.target.checked ? [...list, contact.uuid] : list.filter((uuid) => uuid !== contact.uuid)))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <FormActions sticky className="xl:col-span-2" note={members.length > 0 ? t('chat.groups.selected', { count: members.length }) : undefined}>
          <ButtonLink to={paths.advocate.chatTab('groups')} variant="secondary">
            {t('chat.cancel')}
          </ButtonLink>
          <Button type="submit" icon={UsersRound} loading={create.isPending} disabled={name.trim().length < 3}>
            {t('chat.groups.createSubmit')}
          </Button>
        </FormActions>
      </form>
    </div>
  )
}
