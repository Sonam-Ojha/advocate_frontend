import { ArrowLeft, ArrowRight, CalendarClock, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, ButtonLink, Card, CardBody, CardHeader, PageHeader } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { formatDateTime } from '@/features/dashboard/format'
import { HearingStatusBadge, OverdueBadge } from '@/features/hearings/components'
import { formatLongDate, formatTime, isHearingOverdue } from '@/features/hearings/format'
import { OutcomePanel } from '@/features/hearings/OutcomePanel'
import { useHearing } from '@/features/hearings/queries'
import { RemindersPanel } from '@/features/hearings/RemindersPanel'
import type { HearingLink } from '@/features/hearings/types'
import { DetailList, QueryState } from '@/features/practice/components'
import { formatDate, relativeDay } from '@/features/practice/format'
import { paths } from '@/routes/paths'

/** Advocate: one hearing with its outcome, adjournment chain and reminders. */
export function HearingDetailPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useHearing(uuid)
  const { can } = useCurrentPractice()
  if (!query.data) return <QueryState skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  const hearing = query.data.hearing
  const lang = i18n.resolvedLanguage
  const overdue = isHearingOverdue(hearing)
  const scheduled = hearing.status === 'scheduled'
  const manage = can('hearings.manage')

  return (
    <div className="flex flex-col gap-6" data-testid="hearing-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('nav.dashboard'), to: paths.advocate.root },
          { label: t('hearings.title'), to: paths.advocate.hearings },
        ]}
        title={
          <>
            {formatLongDate(hearing.hearing_date, lang)}
            {hearing.hearing_time ? `, ${formatTime(hearing.hearing_time, lang)}` : ''}
          </>
        }
        meta={
          <>
            <HearingStatusBadge status={hearing.status} />
            {overdue ? <OverdueBadge /> : null}
            {scheduled ? <span>{relativeDay(hearing.hearing_date, t)}</span> : null}
            {hearing.case ? (
              <Link to={paths.advocate.case(hearing.case.uuid)} className="min-w-0 font-medium break-words text-primary hover:underline">
                {[hearing.case.title, hearing.case.case_number].filter(Boolean).join(' · ')}
              </Link>
            ) : null}
          </>
        }
        actions={
          manage ? (
            <ButtonLink to={paths.advocate.editHearing(hearing.uuid)} icon={Pencil}>
              {t('practice.edit')}
            </ButtonLink>
          ) : undefined
        }
      />
      {overdue ? <Alert tone="warning">{t('hearings.detail.overdueNotice')}</Alert> : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <Card>
            <CardHeader title={t('hearings.detail.sectionDetails')} />
            <CardBody>
              <DetailList
                items={[
                  { label: t('hearings.form.date'), value: formatDate(hearing.hearing_date, lang) },
                  { label: t('hearings.form.time'), value: formatTime(hearing.hearing_time, lang) },
                  { label: t('practice.cases.court'), value: hearing.court_name },
                  { label: t('hearings.form.courtroom'), value: hearing.courtroom },
                  { label: t('practice.cases.judge'), value: hearing.judge_name },
                  { label: t('hearings.form.purpose'), value: hearing.purpose },
                  ...(hearing.assignee !== undefined ? [{ label: t('chambers.assign.assignedTo'), value: hearing.assignee?.name ?? t('chambers.assign.notAssigned') }] : []),
                  { label: t('hearings.form.notes'), value: hearing.notes, wide: true },
                ]}
              />
            </CardBody>
          </Card>

          {!scheduled ? (
            <Card data-testid="hearing-outcome">
              <CardHeader title={t('hearings.detail.sectionOutcome')} />
              <CardBody>
                <DetailList
                  items={[
                    { label: t('hearings.detail.result'), value: t(`hearings.status.${hearing.status}`) },
                    { label: t('hearings.detail.recordedAt'), value: formatDateTime(hearing.outcome_recorded_at, lang) },
                    { label: t('hearings.outcome.outcome'), value: hearing.outcome, wide: true },
                    ...(hearing.status === 'adjourned' ? [{ label: t('hearings.outcome.reason'), value: hearing.adjournment_reason, wide: true }] : []),
                  ]}
                />
              </CardBody>
            </Card>
          ) : manage ? (
            <OutcomePanel key={hearing.uuid} hearing={hearing} />
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          <Card data-testid="hearing-chain">
            <CardHeader title={t('hearings.detail.chain')} description={t('hearings.detail.chainHint')} />
            <CardBody className="flex flex-col gap-3">
              <ChainLink label={t('hearings.detail.previous')} link={hearing.previous} icon="previous" />
              <ChainLink label={t('hearings.detail.next')} link={hearing.next} icon="next" />
            </CardBody>
          </Card>
          <RemindersPanel hearingUuid={hearing.uuid} />
        </div>
      </div>
    </div>
  )
}

function ChainLink({ label, link, icon }: { label: string; link: HearingLink | null; icon: 'previous' | 'next' }) {
  const { t, i18n } = useTranslation()
  const Icon = icon === 'previous' ? ArrowLeft : ArrowRight
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted">{label}</span>
      {link ? (
        <Link to={paths.advocate.hearing(link.uuid)} className="inline-flex flex-wrap items-center gap-2 text-sm font-medium text-primary hover:underline">
          <Icon size={16} aria-hidden />
          {formatDate(link.hearing_date, i18n.resolvedLanguage)}
          <HearingStatusBadge status={link.status} />
        </Link>
      ) : (
        <span className="inline-flex items-center gap-2 text-sm text-muted">
          <CalendarClock size={16} aria-hidden />
          {t('hearings.detail.none')}
        </span>
      )}
    </div>
  )
}
