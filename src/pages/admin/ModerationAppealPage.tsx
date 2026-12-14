import { ArrowLeft, Gavel, Scale } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Breadcrumbs, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, QueryStates, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors } from '@/features/auth/formErrors'
import { errorText } from '@/features/chat/format'
import { formatDateTime } from '@/features/dashboard/format'
import { SnapshotView } from '@/features/moderation/components'
import { useDecideAppeal, useModAppeal } from '@/features/moderation/queries'
import { APPEAL_TONE, actionLabel, subjectLine } from '@/features/moderation/format'
import type { ModAppeal, ModAppealRemoval, ModAppealRestriction, ModSubject } from '@/features/moderation/types'
import { DetailList } from '@/features/practice/components'
import { paths } from '@/routes/paths'

/**
 * One moderation appeal (Phase 16): the person's statement, the decision it is about and, for removed content, the
 * report's own copy of the item — never a private conversation. A moderator upholds or overturns it with a reason
 * (overturning lifts the restriction or restores the content); nobody decides their own appeal (the server refuses).
 */
export function ModerationAppealPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useModAppeal(uuid)
  const { can } = useAdminAccess()
  const appeal = query.data
  const crumbs = [
    { label: t('nav.dashboard'), to: paths.admin.root },
    { label: t('nav.moderation'), to: paths.admin.moderation() },
    { label: t('adminModerationQueue.appeals.title'), to: paths.admin.moderation('appeals') },
  ]
  if (!appeal) {
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        {query.isError ? (
          <Card>
            <EmptyState
              icon={Scale}
              tone="neutral"
              title={t('adminModerationQueue.appeal.notFound')}
              action={
                <ButtonLink to={paths.admin.moderation('appeals')} variant="secondary" icon={ArrowLeft}>
                  {t('adminModerationQueue.appeal.back')}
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
  const date = (value: string | null | undefined) => (value ? formatDateTime(value, language) : '—')
  return (
    <div className="flex flex-col gap-6" data-testid="moderation-appeal">
      <PageHeader
        breadcrumbs={crumbs}
        title={t('adminModerationQueue.appeal.title', { name: appeal.appellant?.name ?? t('adminModerationQueue.appeals.unknown') })}
        meta={<Badge tone={APPEAL_TONE[appeal.status]}>{t(`adminModerationQueue.appealStatuses.${appeal.status}`)}</Badge>}
        actions={
          <ButtonLink to={paths.admin.moderation('appeals')} variant="ghost" icon={ArrowLeft}>
            {t('adminModerationQueue.appeal.back')}
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t('adminModerationQueue.appeal.statement')} description={t('adminModerationQueue.appeal.sentAt', { date: date(appeal.created_at) })} />
            <CardBody>
              <p className="text-sm break-words whitespace-pre-line text-foreground" data-testid="appeal-statement">
                {appeal.statement}
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={subjectLine(t, appeal)} description={t('adminModerationQueue.appeal.subjectHint')} />
            <CardBody className="flex flex-col gap-4">
              <SubjectDetails appeal={appeal} />
            </CardBody>
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t('adminModerationQueue.appeal.decision')} />
            <CardBody>
              {appeal.status !== 'pending' ? (
                <DetailList
                  items={[
                    { label: t('adminModerationQueue.appeals.status'), value: t(`adminModerationQueue.appealStatuses.${appeal.status}`) },
                    ...(appeal.decided_by ? [{ label: t('adminModerationQueue.appeal.decidedBy'), value: appeal.decided_by.name }] : []),
                    ...(appeal.decided_at ? [{ label: t('adminModerationQueue.appeal.decidedAt'), value: date(appeal.decided_at) }] : []),
                    ...(appeal.withdrawn_at ? [{ label: t('adminModerationQueue.appeal.withdrawnAt'), value: date(appeal.withdrawn_at) }] : []),
                    ...(appeal.decision_reason ? [{ label: t('adminModerationQueue.appeal.reason'), value: appeal.decision_reason, wide: true }] : []),
                  ]}
                />
              ) : can('moderation.edit') ? (
                <DecideForm uuid={appeal.uuid} />
              ) : (
                <Alert tone="info">{t('adminModerationQueue.readOnly')}</Alert>
              )}
            </CardBody>
          </Card>
          {appeal.appellant ? (
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 basis-full sm:flex-1">
                <p className="text-xs text-muted">{t('adminModerationQueue.appeals.appellant')}</p>
                <p className="text-sm font-semibold break-words text-foreground">{appeal.appellant.name}</p>
                {appeal.earlier_appeals !== undefined ? <p className="text-xs text-muted">{t('adminModerationQueue.appeal.earlier', { count: appeal.earlier_appeals })}</p> : null}
              </div>
              <ButtonLink to={paths.admin.moderationUser(appeal.appellant.uuid)} size="sm" variant="secondary">
                {t('moderation.users.open')}
              </ButtonLink>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function SubjectDetails({ appeal }: { appeal: ModAppeal }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const date = (value: string | null | undefined) => (value ? formatDateTime(value, language) : '—')
  if (!appeal.subject) return <Alert tone="warning">{t('adminModerationQueue.appeal.subjectGone')}</Alert>
  if (appeal.subject_type === 'restriction') {
    const restriction = appeal.subject as ModAppealRestriction
    return (
      <DetailList
        items={[
          { label: t('adminModerationQueue.appeal.kind'), value: t(`moderation.restrictionKinds.${restriction.kind}`) },
          { label: t('adminModerationQueue.appeal.state'), value: restriction.active ? t('adminModerationQueue.appeal.inForce') : t('adminModerationQueue.appeal.ended') },
          { label: t('adminModerationQueue.appeal.since'), value: date(restriction.starts_at) },
          { label: t('adminModerationQueue.appeal.until'), value: restriction.ends_at ? date(restriction.ends_at) : t('moderation.record.untilLifted') },
          ...(restriction.restricted_by ? [{ label: t('adminModerationQueue.appeal.decidedOriginally'), value: restriction.restricted_by }] : []),
          ...(restriction.reason ? [{ label: t('adminModerationQueue.appeal.originalReason'), value: restriction.reason, wide: true }] : []),
        ]}
      />
    )
  }
  const removal = appeal.subject as ModAppealRemoval
  return (
    <>
      {removal.report?.snapshot ? <SnapshotView report={{ type: (removal.content_type ?? 'post') as ModSubject, snapshot: removal.report.snapshot }} /> : null}
      <DetailList
        items={[
          { label: t('adminModerationQueue.appeal.action'), value: actionLabel(t, removal.action) },
          { label: t('adminModerationQueue.appeal.removedAt'), value: date(removal.created_at) },
          ...(removal.moderator ? [{ label: t('adminModerationQueue.appeal.decidedOriginally'), value: removal.moderator }] : []),
          ...(removal.content_state ? [{ label: t('moderation.reports.subjectState'), value: t(`moderation.states.${removal.content_state}`, { defaultValue: removal.content_state }) }] : []),
          ...(removal.report ? [{ label: t('moderation.reports.reason'), value: t(`chat.report.reasons.${removal.report.reason}`, { defaultValue: removal.report.reason }) }] : []),
          ...(removal.reason ? [{ label: t('adminModerationQueue.appeal.originalReason'), value: removal.reason, wide: true }] : []),
        ]}
      />
    </>
  )
}

function DecideForm({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const decide = useDecideAppeal(uuid)
  const toast = useToast()
  const [decision, setDecision] = useState<'upheld' | 'overturned'>('upheld')
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const errors = fieldErrors(decide.error)
  const general = errorText(decide.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (reason.trim().length < 3) {
      setMissing(true)
      return
    }
    if (!confirming) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    decide.mutate({ decision, reason: reason.trim() }, { onSuccess: () => void toast.show({ title: t('adminModerationQueue.appeal.decided'), tone: 'success' }) })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="appeal-decide">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-foreground">{t('adminModerationQueue.appeal.choose')}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(['upheld', 'overturned'] as const).map((value) => (
            <label key={value} className="flex cursor-pointer items-start gap-2 rounded-control border border-border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary-soft">
              <input
                type="radio"
                name="appeal-decision"
                value={value}
                checked={decision === value}
                onChange={() => {
                  setDecision(value)
                  setConfirming(false)
                }}
                className="mt-1 accent-primary"
              />
              <span className="flex flex-col">
                <span className="font-medium text-foreground">{t(`adminModerationQueue.appeal.options.${value}`)}</span>
                <span className="text-xs text-muted">{t(`adminModerationQueue.appeal.optionHints.${value}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Textarea
        label={t('adminModerationQueue.appeal.reason')}
        hint={t('adminModerationQueue.appeal.reasonHint')}
        required
        rows={3}
        maxLength={1000}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value)
          setMissing(false)
        }}
        error={missing ? t('moderation.action.reasonRequired') : errors.reason}
      />
      {general ? (
        <Alert tone="danger" role="alert">
          {general}
        </Alert>
      ) : null}
      {confirming ? (
        <Alert tone="warning" role="alert" title={t('moderation.action.confirmTitle')}>
          {t(`adminModerationQueue.appeal.confirm.${decision}`)}
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {confirming ? (
          <Button variant="secondary" onClick={() => setConfirming(false)}>
            {t('chat.cancel')}
          </Button>
        ) : null}
        <Button type="submit" icon={Gavel} variant={decision === 'overturned' ? 'primary' : 'secondary'} loading={decide.isPending}>
          {confirming ? t('moderation.action.confirmSubmit') : t('adminModerationQueue.appeal.submit')}
        </Button>
      </div>
    </form>
  )
}
