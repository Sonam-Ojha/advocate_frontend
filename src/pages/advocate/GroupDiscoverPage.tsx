import { Check, Compass, LogIn, MailOpen, MessageSquare, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, Pagination, SearchField, SkeletonRows } from '@/components/ui'
import { ChatAvatar } from '@/features/chat/components'
import { errorText } from '@/features/chat/format'
import { useAnswerInvitation, useDiscoverGroups, useGroupInvitations, useJoinGroup } from '@/features/chat/queries'
import type { PublicGroup } from '@/features/chat/types'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** Public groups to join (or ask to join) and my pending group invitations. */
export function GroupDiscoverPage() {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const term = useDebouncedValue(q)
  const groups = useDiscoverGroups(term, page)
  const join = useJoinGroup()
  const items = groups.data?.items ?? []

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t('chat.title'), to: paths.advocate.chat },
          { label: t('chat.tabs.groups'), to: paths.advocate.chatTab('groups') },
        ]}
        title={t('chat.groups.discoverTitle')}
        description={t('chat.groups.discoverDescription')}
        actions={
          <ButtonLink to={paths.advocate.newGroup} icon={Plus}>
            {t('chat.groups.create')}
          </ButtonLink>
        }
      />
      <Invitations />
      <Card>
        <CardHeader title={t('chat.groups.publicGroups')} />
        <CardBody className="flex flex-col gap-4">
          <SearchField
            label={t('chat.search.groups')}
            placeholder={t('chat.search.groups')}
            value={q}
            onChange={(value) => {
              setQ(value)
              setPage(1)
            }}
          />
          {errorText(join.error, t) ? (
            <Alert tone="danger" role="alert">
              {errorText(join.error, t)}
            </Alert>
          ) : null}
          {groups.isPending ? (
            <SkeletonRows rows={4} label={t('chat.loading')} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Compass}
              title={term ? t('chat.groups.noMatch') : t('chat.groups.noPublic')}
              as="h3"
              action={
                term ? undefined : (
                  <ButtonLink to={paths.advocate.newGroup} variant="secondary" icon={Plus}>
                    {t('chat.groups.create')}
                  </ButtonLink>
                )
              }
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {items.map((group) => (
                <GroupRow key={group.uuid} group={group} onJoin={() => join.mutate({ group: group.uuid })} joining={join.isPending && join.variables?.group === group.uuid} />
              ))}
            </ul>
          )}
          {groups.data && groups.data.pagination.last_page > 1 ? (
            <Pagination page={groups.data.pagination.page} lastPage={groups.data.pagination.last_page} total={groups.data.pagination.total} perPage={groups.data.pagination.per_page} onChange={setPage} />
          ) : null}
        </CardBody>
      </Card>
    </div>
  )
}

function GroupRow({ group, onJoin, joining }: { group: PublicGroup; onJoin: () => void; joining: boolean }) {
  const { t } = useTranslation()
  return (
    <li className="flex flex-wrap items-center gap-3 py-3" data-testid="public-group">
      <ChatAvatar initials={group.initials} group={group} groupUuid={group.uuid} />
      <div className="min-w-0 basis-full sm:flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
          <span className="min-w-0 break-words">{group.name}</span>
          {group.join_approval ? <Badge tone="neutral">{t('chat.groups.approvalNeeded')}</Badge> : null}
        </p>
        <p className="text-xs text-muted">{t('chat.conversation.members', { count: group.member_count })}</p>
        {group.description ? <p className="mt-1 line-clamp-2 text-sm break-words text-muted">{group.description}</p> : null}
      </div>
      {group.my_status === 'member' ? (
        <ButtonLink to={paths.advocate.conversation(group.uuid)} size="sm" variant="secondary" icon={MessageSquare}>
          {t('chat.groups.openChat')}
        </ButtonLink>
      ) : group.my_status === 'requested' ? (
        <Badge tone="warning">{t('chat.groups.requested')}</Badge>
      ) : group.my_status === 'invited' ? (
        <Badge tone="primary">{t('chat.groups.invitedBadge')}</Badge>
      ) : (
        <Button size="sm" icon={LogIn} loading={joining} onClick={onJoin}>
          {group.join_approval ? t('chat.groups.requestJoin') : t('chat.groups.join')}
        </Button>
      )}
    </li>
  )
}

function Invitations() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const invitations = useGroupInvitations()
  const answer = useAnswerInvitation()
  const items = invitations.data?.items ?? []
  if (invitations.isPending || items.length === 0) return null
  return (
    <Card role="region" aria-label={t('chat.groups.invitations')}>
      <CardHeader title={t('chat.groups.invitations')} />
      <CardBody>
        {errorText(answer.error, t) ? (
          <Alert tone="danger" role="alert" className="mb-3">
            {errorText(answer.error, t)}
          </Alert>
        ) : null}
        <ul className="flex flex-col divide-y divide-border">
          {items.map((invitation) => (
            <li key={invitation.uuid} className="flex flex-wrap items-center gap-3 py-3" data-testid="group-invitation">
              <MailOpen size={20} aria-hidden className="shrink-0 text-primary" />
              <div className="min-w-0 basis-full sm:flex-1">
                <p className="text-sm font-semibold break-words text-foreground">{invitation.group.name}</p>
                <p className="text-xs text-muted">
                  {invitation.invited_by ? t('chat.groups.invitedBy', { name: invitation.invited_by.name }) : t('chat.conversation.members', { count: invitation.group.member_count })}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  icon={Check}
                  onClick={() =>
                    answer.mutate(
                      { invitation: invitation.uuid, accept: true },
                      { onSuccess: (result) => result.conversation && navigate(paths.advocate.conversation(result.conversation)) },
                    )
                  }
                >
                  {t('chat.groups.accept')}
                </Button>
                <Button size="sm" variant="secondary" icon={X} onClick={() => answer.mutate({ invitation: invitation.uuid, accept: false })}>
                  {t('chat.groups.decline')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  )
}
