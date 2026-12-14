import { Archive, ArchiveRestore, Briefcase, FolderPlus, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Avatar, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, useToast } from '@/components/ui'
import { ClientAdvocateCard } from '@/features/chambers/Assignment'
import { useCurrentPractice } from '@/features/chambers/practice'
import { ClientMoneyCard } from '@/features/finance/PracticeLinks'
import { ArchivedBadge, CaseStatusBadge, ConfirmAction, DetailList, PortalBadge, QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { InvitationPanel } from '@/features/practice/InvitationPanel'
import { useClient, useClientArchive } from '@/features/practice/queries'
import { getLocale } from '@/config/locales'
import { paths } from '@/routes/paths'

/** Advocate: client profile, case history and client portal access. */
export function ClientDetailPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useClient(uuid)
  const archive = useClientArchive(uuid)
  const { can } = useCurrentPractice()
  const toast = useToast()
  const data = query.data

  if (!data) return <QueryState skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  const { client, cases, invitations } = data
  const address = [client.address, client.city, client.state, client.pincode].filter(Boolean).join(', ')

  return (
    <div className="flex flex-col gap-6" data-testid="client-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('nav.dashboard'), to: paths.advocate.root },
          { label: t('practice.clients.title'), to: paths.advocate.clients },
        ]}
        title={
          <span className="flex min-w-0 items-center gap-4">
            <Avatar name={client.name} size="lg" />
            <span className="min-w-0 break-words">{client.name}</span>
          </span>
        }
        meta={
          <>
            <span>{t(`practice.clientType.${client.type}`)}</span>
            <PortalBadge status={client.portal.status} />
            {client.archived ? <ArchivedBadge /> : null}
          </>
        }
        actions={
          !can('cases.manage') ? undefined : !client.archived ? (
            <>
              <ButtonLink to={`${paths.advocate.newCase}?client=${client.uuid}`} icon={FolderPlus}>
                {t('practice.cases.add')}
              </ButtonLink>
              <ButtonLink to={paths.advocate.editClient(client.uuid)} variant="secondary" icon={Pencil}>
                {t('practice.edit')}
              </ButtonLink>
              <ConfirmAction
                label={t('practice.archive')}
                question={t('practice.clients.archiveConfirm')}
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
              question={t('practice.clients.restoreConfirm')}
              confirmLabel={t('practice.restore')}
              icon={ArchiveRestore}
              pending={archive.isPending}
              onConfirm={() => archive.mutate(false, { onSuccess: () => toast.show({ title: t('ui.feedback.restored'), tone: 'success' }) })}
            />
          )
        }
      />
      {client.archived ? <Alert tone="warning">{t('practice.clients.archivedNotice')}</Alert> : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <Card>
            <CardHeader title={t('practice.clients.sectionContact')} />
            <CardBody>
              <DetailList
                items={[
                  { label: t('practice.clients.phone'), value: client.phone },
                  { label: t('practice.clients.alternatePhone'), value: client.alternate_phone },
                  { label: t('practice.clients.email'), value: client.email },
                  { label: t('practice.clients.language'), value: getLocale(client.preferred_locale).nativeName },
                  { label: t('practice.clients.address'), value: address, wide: true },
                  { label: t('practice.clients.advocate'), value: client.advocate?.name },
                  { label: t('practice.clients.added'), value: formatDate(client.created_at, i18n.resolvedLanguage) },
                ]}
              />
            </CardBody>
          </Card>

          <Card data-testid="case-history">
            <CardHeader title={t('practice.clients.caseHistory')} description={t('practice.clients.caseHistoryHint', { count: cases.length })} />
            {cases.length === 0 ? (
              <EmptyState icon={Briefcase} title={t('practice.clients.noCasesTitle')} description={t('practice.clients.noCases')} as="h3" />
            ) : (
              <ul className="mt-4 divide-y divide-border border-t border-border">
                {cases.map((item) => (
                  <li key={item.uuid}>
                    <Link
                      to={paths.advocate.case(item.uuid)}
                      className="flex flex-col gap-1 px-5 py-3 transition-colors hover:bg-surface-muted sm:flex-row sm:items-center sm:justify-between sm:px-6"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-foreground">{item.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {[item.case_number, item.court_name].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-muted">
                        {item.next_hearing_date ? t('practice.cases.nextOn', { date: formatDate(item.next_hearing_date, i18n.resolvedLanguage) }) : null}
                        <CaseStatusBadge status={item.status} />
                        {item.archived ? <ArchivedBadge /> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <ClientAdvocateCard clientUuid={client.uuid} advocate={client.advocate} archived={client.archived} />
          <InvitationPanel client={client} invitations={invitations} />
          <ClientMoneyCard clientUuid={client.uuid} archived={client.archived} />
          <Card>
            <CardHeader title={t('practice.clients.internalNotes')} description={t('practice.clients.internalNotesHint')} />
            <CardBody>
              <p className="text-sm whitespace-pre-line text-foreground">{client.internal_notes || '—'}</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
