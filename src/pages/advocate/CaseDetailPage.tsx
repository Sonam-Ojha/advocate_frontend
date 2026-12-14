import { Archive, ArchiveRestore, CalendarClock, Pencil, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'
import { Alert, ButtonLink, Card, CardBody, CardHeader, PageHeader, TabPanel, Tabs, useToast } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { CaseTeamCard } from '@/features/chambers/Assignment'
import { CaseChatButton } from '@/features/chat/CaseChatButton'
import { useCurrentPractice } from '@/features/chambers/practice'
import { CaseDocumentsPanel } from '@/features/documents/CaseDocumentsPanel'
import { CaseMoneyCard } from '@/features/finance/PracticeLinks'
import { CaseCourtPanel } from '@/features/courts/CaseCourtPanel'
import { CaseHearingsPanel } from '@/features/hearings/CaseHearingsPanel'
import { ArchivedBadge, CaseStatusBadge, ConfirmAction, DetailList, PriorityBadge, QueryState } from '@/features/practice/components'
import { daysUntil, formatDate, relativeDay } from '@/features/practice/format'
import { NotesPanel } from '@/features/practice/NotesPanel'
import { useCase, useCaseArchive } from '@/features/practice/queries'
import { TimelinePanel } from '@/features/practice/Timeline'
import { CaseTasksPanel } from '@/features/tasks/CaseTasksPanel'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

type Tab = 'overview' | 'hearings' | 'court' | 'tasks' | 'documents' | 'notes' | 'timeline'
const TABS: Tab[] = ['overview', 'hearings', 'court', 'tasks', 'documents', 'notes', 'timeline']

/** Advocate: case details, hearings, tasks, documents, notes and timeline. The tab is kept in the URL (?tab=documents). */
export function CaseDetailPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useCase(uuid)
  const archive = useCaseArchive(uuid)
  const { can } = useCurrentPractice()
  const { hasPermission } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'overview'
  const setTab = (value: Tab) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === 'overview') next.delete('tab')
        else next.set('tab', value)
        return next
      },
      { replace: true },
    )
  const data = query.data

  if (!data) return <QueryState skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  const record = data.case
  const lang = i18n.resolvedLanguage
  const overdue = record.next_hearing_date && record.status !== 'closed' && daysUntil(record.next_hearing_date) < 0
  const tabsLabel = t('practice.cases.detailSections')
  // Phase 08: actions follow the member's permissions in the selected practice.
  const manage = can('cases.manage')

  return (
    <div className="flex flex-col gap-6" data-testid="case-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('nav.dashboard'), to: paths.advocate.root },
          { label: t('practice.cases.title'), to: paths.advocate.cases },
        ]}
        title={record.title}
        meta={
          <>
            <CaseStatusBadge status={record.status} />
            <PriorityBadge priority={record.priority} />
            {record.archived ? <ArchivedBadge /> : null}
            {record.case_number || record.cnr_number ? (
              <span className="min-w-0 break-words">{[record.case_number, record.cnr_number].filter(Boolean).join(' · ')}</span>
            ) : null}
          </>
        }
        actions={
          <>
            <CaseChatButton caseUuid={record.uuid} portal="advocate" />
            {hasPermission('ai.assistant.use') ? (
              <ButtonLink to={paths.advocate.aiAboutCase(record.uuid)} variant="secondary" icon={Sparkles} data-testid="ask-ai-case">
                {t('ai.entry.case')}
              </ButtonLink>
            ) : null}
            {!manage ? null : !record.archived ? (
              <>
                <ButtonLink to={paths.advocate.editCase(record.uuid)} icon={Pencil}>
                  {t('practice.edit')}
                </ButtonLink>
                <ConfirmAction
                  label={t('practice.archive')}
                  question={t('practice.cases.archiveConfirm')}
                  confirmLabel={t('practice.archive')}
                  icon={Archive}
                  variant="danger"
                  pending={archive.isPending}
                  onConfirm={() => archive.mutate(true, { onSuccess: () => toast.show({ title: t('ui.feedback.archived'), tone: 'success' }) })}
                />
              </>
            ) : (
              <ConfirmAction
                label={t('practice.restore')}
                question={t('practice.cases.restoreConfirm')}
                confirmLabel={t('practice.restore')}
                icon={ArchiveRestore}
                pending={archive.isPending}
                onConfirm={() => archive.mutate(false, { onSuccess: () => toast.show({ title: t('ui.feedback.restored'), tone: 'success' }) })}
              />
            )}
          </>
        }
      />
      {record.archived ? <Alert tone="warning">{t('practice.cases.archivedNotice')}</Alert> : null}

      <Card className={cn('flex items-center gap-3 p-4', overdue && 'border-danger/30')} data-testid="next-hearing">
        <CalendarClock size={20} className={overdue ? 'text-danger-strong' : 'text-primary'} aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="font-medium text-foreground">{t('practice.cases.nextHearing')}</p>
          <p className={overdue ? 'font-medium text-danger-strong' : 'text-muted'}>
            {record.next_hearing_date
              ? `${formatDate(record.next_hearing_date, lang)} · ${relativeDay(record.next_hearing_date, t)}${overdue ? ` · ${t('practice.cases.overdueHint')}` : ''}`
              : t('practice.cases.noHearing')}
          </p>
        </div>
      </Card>

      <Tabs
        label={tabsLabel}
        value={tab}
        onChange={setTab}
        items={[
          { value: 'overview', label: t('practice.cases.tabOverview') },
          { value: 'hearings', label: t('hearings.case.tab'), count: data.counts.hearings },
          { value: 'court', label: t('courts.record.tab') },
          { value: 'tasks', label: t('tasks.case.tab'), count: data.counts.tasks },
          { value: 'documents', label: t('documents.case.tab'), count: data.counts.documents },
          { value: 'notes', label: t('practice.cases.tabNotes'), count: data.counts.notes },
          { value: 'timeline', label: t('practice.cases.tabTimeline'), count: data.counts.timeline },
        ]}
      />

      <TabPanel label={tabsLabel} value={tab}>
        {tab === 'overview' ? (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="flex flex-col gap-6 xl:col-span-2">
              <Card>
                <CardHeader title={t('practice.cases.sectionCase')} />
                <CardBody>
                  <DetailList
                    items={[
                      { label: t('practice.cases.caseNumber'), value: record.case_number },
                      { label: t('practice.cases.cnr'), value: record.cnr_number },
                      { label: t('practice.cases.category'), value: t(`practice.category.${record.category}`) },
                      { label: t('practice.cases.caseType'), value: record.case_type },
                      { label: t('practice.cases.filingYear'), value: record.filing_year },
                      { label: t('practice.cases.filedOn'), value: formatDate(record.filed_on, lang) },
                      { label: t('practice.cases.court'), value: record.court_name },
                      { label: t('practice.cases.courtLocation'), value: record.court_location },
                      { label: t('practice.cases.judge'), value: record.judge_name },
                      { label: t('practice.cases.advocate'), value: record.advocate?.name },
                    ]}
                  />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={t('practice.cases.sectionParties')} />
                <CardBody>
                  <DetailList
                    items={[
                      { label: t('practice.cases.petitioner'), value: record.petitioner },
                      { label: t('practice.cases.respondent'), value: record.respondent },
                      { label: t('practice.cases.clientSide'), value: record.client_side ? t(`practice.clientSide.${record.client_side}`) : null },
                      { label: t('practice.cases.opposingAdvocate'), value: record.opposing_advocate },
                    ]}
                  />
                </CardBody>
              </Card>
              {record.description ? (
                <Card>
                  <CardHeader title={t('practice.cases.descriptionLabel')} />
                  <CardBody>
                    <p className="text-sm whitespace-pre-line text-foreground">{record.description}</p>
                  </CardBody>
                </Card>
              ) : null}
            </div>
            <div className="flex flex-col gap-6">
              <CaseTeamCard record={record} />
              <CaseMoneyCard caseUuid={record.uuid} archived={record.archived} />
              <Card data-testid="case-clients">
                <CardHeader title={t('practice.cases.sectionClients')} />
                <CardBody>
                  <ul className="flex flex-col gap-2">
                    {(record.clients ?? []).map((client) => (
                      <li key={client.uuid} className="flex items-center justify-between gap-2">
                        <Link to={paths.advocate.client(client.uuid)} className="truncate text-sm font-medium text-primary hover:underline">
                          {client.name}
                        </Link>
                        {client.archived ? <ArchivedBadge /> : <span className="text-xs text-muted">{client.phone ?? ''}</span>}
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
              <Card data-testid="case-acts">
                <CardHeader title={t('practice.cases.sectionActs')} />
                <CardBody>
                  {(record.acts ?? []).length === 0 ? (
                    <p className="text-sm text-muted">{t('practice.cases.noActs')}</p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {(record.acts ?? []).map((act, index) => (
                        <li key={index} className="text-sm">
                          <p className="font-medium text-foreground">{act.act}</p>
                          {act.sections ? <p className="text-muted">{t('practice.cases.sectionsValue', { sections: act.sections })}</p> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
        ) : null}
        {tab === 'hearings' ? <CaseHearingsPanel caseUuid={record.uuid} readOnly={record.archived || !can('hearings.manage')} /> : null}
        {tab === 'court' ? <CaseCourtPanel caseUuid={record.uuid} /> : null}
        {tab === 'tasks' ? <CaseTasksPanel caseUuid={record.uuid} readOnly={record.archived} /> : null}
        {tab === 'documents' ? (
          <CaseDocumentsPanel caseUuid={record.uuid} readOnly={record.archived || !can('documents.upload')} total={data.counts.documents} />
        ) : null}
        {tab === 'notes' ? <NotesPanel caseUuid={record.uuid} readOnly={record.archived || !manage} /> : null}
        {tab === 'timeline' ? <TimelinePanel caseUuid={record.uuid} readOnly={record.archived || !manage} /> : null}
      </TabPanel>
    </div>
  )
}
