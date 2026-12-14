import { ArrowLeft, Flag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Breadcrumbs, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, QueryStates, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { formatDateTime } from '@/features/dashboard/format'
import { ActionForm, SnapshotView, UserRecordView } from '@/features/moderation/components'
import { reportStatusTone } from '@/features/moderation/format'
import { useModReport, useReportAction } from '@/features/moderation/queries'
import { PriorityBadge, QueueCard } from '@/features/moderation/queue'
import { DetailList } from '@/features/practice/components'
import { paths } from '@/routes/paths'

/** One report: the copy of the reported item, who reported it and why, the author's record and the decision. */
export function ModerationReportPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useModReport(uuid)
  const act = useReportAction(uuid)
  const report = query.data
  const toast = useToast()
  const { can } = useAdminAccess()
  const crumbs = [
    { label: t('nav.dashboard'), to: paths.admin.root },
    { label: t('nav.moderation'), to: paths.admin.moderation() },
    { label: t('moderation.tabs.reports'), to: paths.admin.moderation('reports') },
  ]
  if (!report) {
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        {query.isError ? (
          <Card>
            <EmptyState
              icon={Flag}
              tone="neutral"
              title={t('moderation.reports.notFound')}
              action={
                <ButtonLink to={paths.admin.moderation('reports')} variant="secondary" icon={ArrowLeft}>
                  {t('moderation.reports.back')}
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
  const language = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-6" data-testid="moderation-report">
      <PageHeader
        breadcrumbs={crumbs}
        title={t('moderation.reports.title', { type: t(`moderation.subjects.${report.type}`) })}
        meta={
          <>
            <Badge tone={reportStatusTone(report.status)}>{t(`moderation.statuses.${report.status}`)}</Badge>
            <PriorityBadge priority={report.priority} />
          </>
        }
        actions={
          <ButtonLink to={paths.admin.moderation('reports')} variant="ghost" icon={ArrowLeft}>
            {t('moderation.reports.back')}
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t('moderation.reports.details')} />
            <CardBody className="flex flex-col gap-4">
              <SnapshotView report={report} />
              <DetailList
                items={[
                  { label: t('moderation.reports.reason'), value: t(`chat.report.reasons.${report.reason}`, { defaultValue: report.reason }) },
                  { label: t('moderation.reports.reportedAt'), value: report.created_at ? formatDateTime(report.created_at, language) : '—' },
                  { label: t('moderation.reports.reporter'), value: report.reporter?.name ?? '—' },
                  { label: t('moderation.reports.subjectState'), value: report.subject_state ? t(`moderation.states.${report.subject_state}`, { defaultValue: report.subject_state }) : '—' },
                  { label: t('moderation.reports.otherReports'), value: String(report.other_reports) },
                  ...(report.details ? [{ label: t('moderation.reports.reporterDetails'), value: report.details, wide: true }] : []),
                  ...(report.resolution ? [{ label: t('moderation.reports.resolution'), value: `${report.resolution}${report.handled_by ? ` (${report.handled_by})` : ''}`, wide: true }] : []),
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t('moderation.reports.decide')} />
            <CardBody>
              {report.status === 'open' && !can('moderation.edit') ? (
                <Alert tone="info">{t('adminModerationQueue.readOnly')}</Alert>
              ) : report.status === 'open' ? (
                <ActionForm actions={report.subject_user ? undefined : ['dismiss', 'remove_content']} pending={act.isPending} error={act.error} onSubmit={(input) => act.mutate(input, { onSuccess: () => void toast.show({ title: t('ui.feedback.done'), tone: 'success' }) })} />
              ) : (
                <Alert tone="info">{t('moderation.reports.closed')}</Alert>
              )}
            </CardBody>
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          {report.priority !== undefined ? <QueueCard key={`${report.priority}-${report.assigned_to?.uuid ?? ''}`} report={report} /> : null}
          {report.subject_user ? (
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 basis-full sm:flex-1">
                <p className="text-xs text-muted">{t('moderation.reports.author')}</p>
                <p className="text-sm font-semibold text-foreground">{report.subject_user.name}</p>
              </div>
              <ButtonLink to={paths.admin.moderationUser(report.subject_user.uuid)} size="sm" variant="secondary">
                {t('moderation.users.open')}
              </ButtonLink>
            </Card>
          ) : null}
          {report.author_record ? <UserRecordView record={report.author_record} /> : null}
        </div>
      </div>
    </div>
  )
}
