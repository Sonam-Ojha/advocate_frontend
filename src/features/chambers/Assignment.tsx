import { Pencil, Save, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, Select, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import type { LegalCase } from '@/features/practice/types'
import { requestError } from '@/features/tasks/errors'
import { RoleBadge } from './components'
import { memberOptionLabel } from './format'
import { useAssignableMembers } from './practice'
import { useAssignCase, useAssignClient } from './queries'
import type { PracticeMember } from './types'

/** Case overview: responsible advocate and case team, with a change form for work.assign. */
export function CaseTeamCard({ record }: { record: LegalCase }) {
  const { t } = useTranslation()
  const { members, canAssign } = useAssignableMembers()
  const [editing, setEditing] = useState(false)
  const team = record.team ?? []
  const others = team.filter((member) => member.uuid !== record.advocate?.uuid)

  return (
    <Card data-testid="case-team">
      <CardHeader
        title={t('chambers.assign.caseTeam')}
        description={t('chambers.assign.caseTeamHint')}
        action={
          canAssign && !record.archived && !editing ? (
            <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
              {t('chambers.assign.change')}
            </Button>
          ) : undefined
        }
      />
      <CardBody>
        {editing ? (
          <CaseTeamForm record={record} members={members} onDone={() => setEditing(false)} />
        ) : (
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <p className="text-xs font-medium text-muted">{t('chambers.assign.responsible')}</p>
              <p className="mt-0.5 flex items-center gap-2 font-medium text-foreground">
                <UserRound size={16} aria-hidden className="text-muted" />
                {record.advocate?.name ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">{t('chambers.assign.team')}</p>
              {others.length === 0 ? (
                <p className="mt-0.5 text-muted">{t('chambers.assign.noTeam')}</p>
              ) : (
                <ul className="mt-1 flex flex-col gap-2" aria-label={t('chambers.assign.team')}>
                  {others.map((member) => (
                    <li key={member.uuid} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate text-foreground">{member.name}</span>
                      {member.role ? <RoleBadge role={member.role} /> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

function CaseTeamForm({ record, members, onDone }: { record: LegalCase; members: PracticeMember[]; onDone: () => void }) {
  const { t } = useTranslation()
  const assign = useAssignCase(record.uuid)
  const toast = useToast()
  const [responsible, setResponsible] = useState(record.advocate?.uuid ?? members.find((m) => m.me)?.uuid ?? members[0]?.uuid ?? '')
  const [team, setTeam] = useState<string[]>((record.team ?? []).map((m) => m.uuid).filter((uuid) => uuid !== record.advocate?.uuid))
  const errors = fieldErrors(assign.error)
  const message = requestError(assign.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    assign.mutate(
      { advocate_id: responsible, team: team.filter((uuid) => uuid !== responsible) },
      {
        onSuccess: () => {
          toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
          onDone()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate aria-label={t('chambers.assign.caseTeam')} className="flex flex-col gap-4">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <Select label={t('chambers.assign.responsible')} value={responsible} onChange={(e) => setResponsible(e.target.value)} error={errors.advocate_id}>
        {members.map((member) => (
          <option key={member.uuid} value={member.uuid}>
            {memberOptionLabel(member, t)}
          </option>
        ))}
      </Select>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-foreground">{t('chambers.assign.team')}</legend>
        {members
          .filter((member) => member.uuid !== responsible)
          .map((member) => (
            <Checkbox
              key={member.uuid}
              label={memberOptionLabel(member, t)}
              checked={team.includes(member.uuid)}
              onChange={(e) => setTeam((list) => (e.target.checked ? [...list, member.uuid] : list.filter((uuid) => uuid !== member.uuid)))}
            />
          ))}
        {errors.team ? <p className="text-xs font-medium text-danger-strong">{errors.team}</p> : null}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" icon={Save} loading={assign.isPending}>
          {t('chambers.assign.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </form>
  )
}

/** Client profile: responsible advocate, with a change form for work.assign. */
export function ClientAdvocateCard({ clientUuid, advocate, archived }: { clientUuid: string; advocate: { uuid: string; name: string } | null; archived: boolean }) {
  const { t } = useTranslation()
  const { members, canAssign } = useAssignableMembers()
  const assign = useAssignClient(clientUuid)
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(advocate?.uuid ?? '')
  const errors = fieldErrors(assign.error)
  const message = requestError(assign.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    assign.mutate(
      { advocate_id: value },
      {
        onSuccess: () => {
          toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
          setEditing(false)
        },
      },
    )
  }

  return (
    <Card data-testid="client-advocate">
      <CardHeader
        title={t('chambers.assign.clientAdvocate')}
        description={t('chambers.assign.clientAdvocateHint')}
        action={
          canAssign && !archived && !editing ? (
            <Button
              variant="ghost"
              size="sm"
              icon={Pencil}
              onClick={() => {
                setValue(advocate?.uuid ?? members[0]?.uuid ?? '')
                setEditing(true)
              }}
            >
              {t('chambers.assign.change')}
            </Button>
          ) : undefined
        }
      />
      <CardBody>
        {editing ? (
          <form onSubmit={submit} noValidate aria-label={t('chambers.assign.clientAdvocate')} className="flex flex-col gap-4">
            {message ? (
              <Alert tone="danger" role="alert">
                {message}
              </Alert>
            ) : null}
            <Select label={t('chambers.assign.responsible')} value={value} onChange={(e) => setValue(e.target.value)} error={errors.advocate_id}>
              {members.map((member) => (
                <option key={member.uuid} value={member.uuid}>
                  {memberOptionLabel(member, t)}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" icon={Save} loading={assign.isPending}>
                {t('chambers.assign.save')}
              </Button>
              <Button variant="ghost" onClick={() => setEditing(false)}>
                {t('practice.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <UserRound size={16} aria-hidden className="text-muted" />
            {advocate?.name ?? '—'}
          </p>
        )}
      </CardBody>
    </Card>
  )
}
