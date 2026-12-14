import { ArrowLeft, History, UserX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Avatar, Badge, Breadcrumbs, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, SkeletonRows } from '@/components/ui'
import { FigureGrid, RoleBadge } from '@/features/chambers/components'
import { describeMemberActivity, permissionLabel } from '@/features/chambers/format'
import { chamberCan } from '@/features/chambers/permissions'
import { useCurrentPractice } from '@/features/chambers/practice'
import { useChamber, useChamberDashboard, useChamberMembers, useMemberActivity } from '@/features/chambers/queries'
import type { Chamber, ChamberMember, Workload } from '@/features/chambers/types'
import { formatDateTime } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { paths } from '@/routes/paths'

/** Advocate: one chamber member — role, permissions, workload and activity history. */
export function ChamberMemberPage() {
  const { uuid = '', userUuid = '' } = useParams()
  const chamber = useChamber(uuid)
  const members = useChamberMembers(uuid)
  if (!chamber.data || !members.data) {
    const failed = chamber.isError ? chamber : members
    return (
      <QueryState
        skeleton="detail"
        isPending={!failed.isError}
        isError={failed.isError}
        error={failed.error}
        onRetry={() => {
          void chamber.refetch()
          void members.refetch()
        }}
      />
    )
  }
  return <MemberDetail chamber={chamber.data.chamber} member={members.data.items.find((m) => m.uuid === userUuid) ?? null} />
}

function MemberDetail({ chamber, member }: { chamber: Chamber; member: ChamberMember | null }) {
  const { t, i18n } = useTranslation()
  const statistics = chamberCan(chamber, 'chamber.statistics')
  const dashboard = useChamberDashboard(chamber.uuid, statistics && member !== null)
  const crumbs = (
    <Breadcrumbs
      items={[
        { label: t('chambers.title'), to: paths.advocate.chambers },
        { label: chamber.name, to: paths.advocate.chamber(chamber.uuid, 'members') },
      ]}
    />
  )

  if (!member) {
    return (
      <div className="flex flex-col gap-6" data-testid="member-detail">
        {crumbs}
        <Card>
          <EmptyState
            icon={UserX}
            tone="neutral"
            title={t('ui.notFound.title')}
            description={t('chambers.member.notMember')}
            action={
              <ButtonLink to={paths.advocate.chamber(chamber.uuid, 'members')} variant="secondary" icon={ArrowLeft}>
                {t('chambers.member.back')}
              </ButtonLink>
            }
          />
        </Card>
      </div>
    )
  }

  const workload = dashboard.data?.members.find((row) => row.user.uuid === member.uuid) ?? null
  const all = member.is_owner || member.role === 'admin'

  return (
    <div className="flex flex-col gap-6" data-testid="member-detail">
      <div className="flex flex-col gap-4">
        {crumbs}
        <div className="flex min-w-0 items-start gap-4">
          <Avatar name={member.name} size="lg" />
          <PageHeader
            className="min-w-0 flex-1"
            title={member.name}
            meta={
              <>
                <RoleBadge role={member.role} />
                {member.me ? <Badge tone="primary">{t('chambers.members.you')}</Badge> : null}
                {member.custom_permissions ? <Badge tone="warning">{t('chambers.members.custom')}</Badge> : null}
                {member.joined_at ? <span>{t('chambers.members.joined', { date: formatDate(member.joined_at, i18n.resolvedLanguage) })}</span> : null}
              </>
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          {statistics ? <WorkloadCard workload={workload} pending={dashboard.isPending} /> : null}
          <ActivityCard chamber={chamber} member={member} allowed={statistics || member.me} />
        </div>
        <Card className="self-start" data-testid="member-permissions">
          <CardHeader title={t('chambers.member.permissions')} />
          <CardBody>
            {all ? (
              <p className="text-sm text-muted">{t('chambers.roles.description')}</p>
            ) : member.permissions.length === 0 ? (
              <p className="text-sm text-muted">{t('chambers.member.noPermissions')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {member.permissions.map((permission) => (
                  <li key={permission}>
                    <Badge tone="primary">{permissionLabel(permission, t)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

function WorkloadCard({ workload, pending }: { workload: Workload | null; pending: boolean }) {
  const { t, i18n } = useTranslation()
  return (
    <Card data-testid="member-workload">
      <CardHeader
        title={t('chambers.member.workload')}
        description={
          workload
            ? workload.last_activity_at
              ? t('chambers.workload.lastActivity', { date: formatDateTime(workload.last_activity_at, i18n.resolvedLanguage) })
              : t('chambers.workload.noActivity')
            : undefined
        }
      />
      <CardBody>
        {workload ? (
          <FigureGrid
            items={(['active_cases', 'hearings_next_7_days', 'overdue_hearings', 'open_tasks', 'overdue_tasks', 'documents_30_days'] as const).map((key) => ({
              key,
              label: t(`chambers.workload.${key}`),
              value: workload[key],
              alert: key === 'overdue_hearings' || key === 'overdue_tasks',
            }))}
          />
        ) : (
          pending ? <SkeletonRows rows={3} avatar={false} label={t('practice.loading')} /> : null
        )}
      </CardBody>
    </Card>
  )
}

function ActivityCard({ chamber, member, allowed }: { chamber: Chamber; member: ChamberMember; allowed: boolean }) {
  const { t, i18n } = useTranslation()
  const query = useMemberActivity(chamber.uuid, member.uuid, allowed)
  // Case and document pages open in the selected practice, so link them only when it is this chamber.
  const linkable = useCurrentPractice().practice?.uuid === chamber.uuid
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const lang = i18n.resolvedLanguage

  return (
    <Card data-testid="member-activity">
      <CardHeader title={t('chambers.member.activity')} description={t('chambers.member.activityHint')} />
      <CardBody className="flex flex-col gap-4">
        {!allowed ? (
          <Alert tone="info">{t('chambers.member.activityHidden')}</Alert>
        ) : !query.data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState icon={History} title={t('chambers.member.activityEmpty')} as="h3" />
        ) : (
          <>
            <ol className="relative flex flex-col gap-4 border-l border-border pl-6" aria-label={t('chambers.member.activity')}>
              {items.map((item, index) => (
                <li key={`${item.created_at}-${index}`} className="relative" data-testid="member-activity-item">
                  <span aria-hidden className="absolute top-1 -left-[31px] size-3.5 rounded-full border-2 border-surface bg-border" />
                  <p className="text-sm text-foreground">{describeMemberActivity(item, t, lang, member.name)}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span>{t(`chambers.member.source.${item.source}`, { defaultValue: item.source })}</span>
                    {item.case ? (
                      linkable ? (
                        <Link to={paths.advocate.case(item.case.uuid)} className="text-primary hover:underline">
                          {item.case.title}
                        </Link>
                      ) : (
                        <span>{item.case.title}</span>
                      )
                    ) : null}
                    {item.document ? (
                      linkable ? (
                        <Link to={paths.advocate.document(item.document.uuid)} className="text-primary hover:underline">
                          {item.document.title}
                        </Link>
                      ) : (
                        <span>{item.document.title}</span>
                      )
                    ) : null}
                    <span>{formatDateTime(item.created_at, lang)}</span>
                  </p>
                </li>
              ))}
            </ol>
            {query.hasNextPage ? (
              <Button variant="secondary" className="self-start" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                {t('chambers.member.loadMore')}
              </Button>
            ) : null}
          </>
        )}
      </CardBody>
    </Card>
  )
}
