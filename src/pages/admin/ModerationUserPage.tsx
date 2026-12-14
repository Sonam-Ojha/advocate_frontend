import { ArrowLeft, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Breadcrumbs, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, QueryStates, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { ActionForm, UserRecordView } from '@/features/moderation/components'
import { useModUser, useUserAction } from '@/features/moderation/queries'
import type { UserActionInput } from '@/features/moderation/types'
import { paths } from '@/routes/paths'

/** A person's moderation record with warn / restrict / suspend and Lift. */
export function ModerationUserPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const query = useModUser(uuid)
  const act = useUserAction(uuid)
  const record = query.data
  const toast = useToast()
  const { can } = useAdminAccess()
  const crumbs = [
    { label: t('nav.dashboard'), to: paths.admin.root },
    { label: t('nav.moderation'), to: paths.admin.moderation() },
    { label: t('moderation.tabs.users'), to: paths.admin.moderation('users') },
  ]
  if (!record) {
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        {query.isError ? (
          <Card>
            <EmptyState
              icon={UserRound}
              tone="neutral"
              title={t('moderation.users.notFound')}
              action={
                <ButtonLink to={paths.admin.moderation('users')} variant="secondary" icon={ArrowLeft}>
                  {t('moderation.users.back')}
                </ButtonLink>
              }
            />
          </Card>
        ) : (
          <QueryStates isPending isError={false} skeleton="detail" loadingLabel={t('chat.loading')} />
        )}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-6" data-testid="moderation-user">
      <PageHeader
        breadcrumbs={crumbs}
        title={record.name}
        meta={
          <>
            {record.role ? <Badge tone="primary">{t(`moderation.roles.${record.role}`, { defaultValue: record.role })}</Badge> : null}
            <Badge tone={record.status === 'active' ? 'success' : 'danger'}>{t(`moderation.states.${record.status}`, { defaultValue: record.status })}</Badge>
          </>
        }
        actions={
          <ButtonLink to={paths.admin.moderation('users')} variant="ghost" icon={ArrowLeft}>
            {t('moderation.users.back')}
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('moderation.users.act')} />
          <CardBody>
            {!can('moderation.suspend') ? (
              <Alert tone="info">{t('adminModerationQueue.suspendOnly')}</Alert>
            ) : (
            <ActionForm actions={['warn', 'restrict', 'suspend']} pending={act.isPending} error={act.error} onSubmit={(input) => act.mutate(input as UserActionInput, { onSuccess: () => void toast.show({ title: t('ui.feedback.done'), tone: 'success' }) })} />
            )}
          </CardBody>
        </Card>
        <UserRecordView record={record} />
      </div>
    </div>
  )
}
