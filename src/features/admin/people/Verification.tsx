import { ArrowLeft, BadgeCheck, CircleHelp, ExternalLink, ShieldQuestion, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import {
  Alert,
  Breadcrumbs,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  PageHeader,
  QueryStates,
} from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { VerificationDocumentList } from '@/features/people/FileViewer'
import { formatDate } from '@/features/practice/format'
import { paths } from '@/routes/paths'
import { useAdminAccess } from '../access'
import { AdminActionDialog, Facts, RequestStatusBadge, VerificationBadge, type ActionField } from './components'
import { reasonField } from './format'
import { useVerificationRequest } from './queries'
import type { AdminVerificationRequest } from './types'

/** The review is done by hand; the console never claims an automatic Bar Council check. */
function ManualNotice() {
  const { t } = useTranslation()
  return <Alert tone="info">{t('adminPeople.verification.manualNotice')}</Alert>
}

type Decision = 'approve' | 'reject' | 'info'

/** Super Admin: one verification request — the advocate's roll details and documents, approve / reject / ask for more. */
export function VerificationRequestView() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const query = useVerificationRequest(uuid)
  const [decision, setDecision] = useState<Decision | null>(null)
  const request = query.data
  const language = i18n.resolvedLanguage
  const crumbs = [
    { label: t('adminNav.dashboard'), to: paths.admin.root },
    { label: t('adminNav.advocates'), to: paths.admin.verification },
  ]

  if (!request) {
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        <QueryStates isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.verification} skeleton="detail" />
      </div>
    )
  }

  const open = request.status === 'submitted' || request.status === 'needs_info'
  const decide = can('verification.approve') && open
  const advocate = request.advocate

  return (
    <div className="flex flex-col gap-6" data-testid="admin-verification-request">
      <PageHeader
        breadcrumbs={crumbs}
        title={advocate?.name ?? t('adminPeople.verification.request')}
        meta={<RequestStatusBadge status={request.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={paths.admin.verification} variant="ghost" icon={ArrowLeft}>
              {t('adminPeople.verification.back')}
            </ButtonLink>
            {decide ? (
              <>
                <Button variant="secondary" icon={CircleHelp} onClick={() => setDecision('info')}>
                  {t('adminPeople.verification.requestInfo')}
                </Button>
                <Button variant="danger" icon={XCircle} onClick={() => setDecision('reject')}>
                  {t('adminPeople.verification.reject')}
                </Button>
                <Button icon={BadgeCheck} onClick={() => setDecision('approve')}>
                  {t('adminPeople.verification.approve')}
                </Button>
              </>
            ) : null}
          </div>
        }
      />
      <ManualNotice />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card role="region" aria-labelledby="verification-details">
            <CardHeader id="verification-details" title={t('adminPeople.verification.details')} />
            <CardBody className="flex flex-col gap-4">
              <Facts
                testId="verification-facts"
                items={[
                  [t('peopleAccount.verification.barCouncil'), request.bar_council],
                  [t('peopleAccount.verification.enrollmentNumber'), request.enrollment_number],
                  [t('peopleAccount.verification.enrollmentDate'), request.enrollment_date ? formatDate(request.enrollment_date, language) : null],
                  [t('peopleAccount.verification.nameOnRoll'), request.name_on_roll],
                  [t('peopleAccount.verification.advocateNote'), request.note],
                  [t('adminPeople.verification.submitted'), formatDateTime(request.submitted_at, language)],
                  [t('adminPeople.verification.infoRequest'), request.info_request],
                  [t('adminPeople.verification.infoRequestedAt'), request.info_requested_at ? formatDateTime(request.info_requested_at, language) : null],
                  [t('adminPeople.verification.decisionReason'), request.decision_reason],
                  [t('adminPeople.verification.decidedAt'), request.decided_at ? formatDateTime(request.decided_at, language) : null],
                  [t('adminPeople.verification.decidedByLabel'), request.decided_by?.name ?? null],
                  [t('adminPeople.verification.cancelledAt'), request.cancelled_at ? formatDateTime(request.cancelled_at, language) : null],
                ]}
              />
            </CardBody>
          </Card>
          <Card role="region" aria-labelledby="verification-documents">
            <CardHeader id="verification-documents" title={t('adminPeople.verification.documents')} description={t('adminPeople.verification.documentsHelp')} />
            <CardBody>
              <VerificationDocumentList documents={request.documents ?? []} pathOf={(document) => `/admin/verification/${request.uuid}/documents/${document.uuid}`} />
            </CardBody>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {advocate ? (
            <Card role="region" aria-labelledby="verification-advocate">
              <CardHeader
                id="verification-advocate"
                title={t('adminPeople.verification.advocate')}
                action={
                  can('advocates.view') ? (
                    <ButtonLink to={paths.admin.advocate(advocate.uuid)} variant="ghost" size="sm" icon={ExternalLink}>
                      {t('adminPeople.verification.openAdvocate')}
                    </ButtonLink>
                  ) : null
                }
              />
              <CardBody>
                <Facts
                  items={[
                    [t('adminPeople.detail.email'), advocate.email],
                    [t('adminPeople.detail.phone'), advocate.phone],
                    [t('adminPeople.list.verification'), <VerificationBadge key="v" status={advocate.verification_status} />],
                    [t('adminPeople.verification.profileEnrollment'), advocate.profile_enrollment_number],
                    [t('adminPeople.verification.profileBarCouncil'), advocate.profile_bar_council],
                    [t('adminPeople.list.joined'), formatDateTime(advocate.created_at, language)],
                  ]}
                />
              </CardBody>
            </Card>
          ) : null}
          <Card role="region" aria-labelledby="verification-history">
            <CardHeader id="verification-history" title={t('adminPeople.verification.history')} />
            <CardBody>
              {request.history.length === 0 ? (
                <EmptyState icon={ShieldQuestion} title={t('adminPeople.verification.noHistory')} as="h3" className="py-6" />
              ) : (
                <ul className="flex flex-col divide-y divide-border" data-testid="verification-history">
                  {request.history.map((item) => (
                    <li key={item.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <div className="min-w-0 basis-full sm:flex-1">
                        <Link to={paths.admin.verificationRequest(item.uuid)} className="font-medium text-primary hover:underline">
                          {item.enrollment_number ?? t('adminPeople.verification.request')}
                        </Link>
                        <p className="text-xs text-muted">{t('adminPeople.verification.submittedOn', { date: formatDateTime(item.submitted_at, language) })}</p>
                        {item.decision_reason ? <p className="text-xs break-words text-muted-strong">{item.decision_reason}</p> : null}
                      </div>
                      <RequestStatusBadge status={item.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {decision ? <DecisionDialog uuid={request.uuid} decision={decision} request={request} onClose={() => setDecision(null)} /> : null}
    </div>
  )
}

function DecisionDialog({ uuid, decision, request, onClose }: { uuid: string; decision: Decision; request: AdminVerificationRequest; onClose: () => void }) {
  const { t } = useTranslation()
  const fields: Record<Decision, ActionField[]> = {
    approve: [
      { name: 'enrollment_number', label: t('adminPeople.verification.correctEnrollment'), type: 'text', maxLength: 50, hint: t('adminPeople.verification.correctHint', { value: request.enrollment_number ?? '—' }) },
      { name: 'bar_council', label: t('adminPeople.verification.correctBarCouncil'), type: 'text', maxLength: 120, hint: t('adminPeople.verification.correctHint', { value: request.bar_council ?? '—' }) },
      { name: 'note', label: t('adminPeople.verification.approveNote'), hint: t('adminPeople.verification.approveNoteHint') },
    ],
    reject: [{ ...reasonField(t), hint: t('adminPeople.verification.rejectHint') }],
    info: [{ name: 'message', label: t('adminPeople.verification.message'), required: true, minLength: 3, hint: t('adminPeople.verification.messageHint') }],
  }
  const path = { approve: 'approve', reject: 'reject', info: 'request-info' }[decision]
  return (
    <AdminActionDialog
      title={t(`adminPeople.verification.decisionTitles.${decision}`)}
      description={t(`adminPeople.verification.decisionHelp.${decision}`)}
      path={`/admin/verification/${uuid}/${path}`}
      fields={fields[decision]}
      danger={decision === 'reject'}
      onClose={onClose}
    />
  )
}
