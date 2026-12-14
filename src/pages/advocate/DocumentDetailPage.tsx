import { Archive, ArchiveRestore, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, ButtonLink, Card, CardBody, PageHeader, TabPanel, Tabs, useToast } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { useCurrentPractice } from '@/features/chambers/practice'
import { AccessBadge, CategoryBadge, TextStatusBadge } from '@/features/documents/components'
import { DocumentPreview, DownloadButton } from '@/features/documents/DocumentPreview'
import { ActivityPanel, DocumentEditPanel, DocumentTextPanel, SharePanel, VersionsPanel } from '@/features/documents/DocumentPanels'
import { formatBytes } from '@/features/documents/format'
import { useDocument, useDocumentArchive, useFolders } from '@/features/documents/queries'
import { ArchivedBadge, ConfirmAction, QueryState } from '@/features/practice/components'
import { paths } from '@/routes/paths'

type Tab = 'preview' | 'details' | 'versions' | 'sharing' | 'activity'

/** Advocate: one document — preview, details and text, versions, sharing and activity. */
export function DocumentDetailPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useDocument(uuid)
  const archive = useDocumentArchive(uuid)
  const { can } = useCurrentPractice()
  const { hasPermission } = useAuth()
  const toast = useToast()
  const folders = useFolders(query.data?.document.case.uuid ?? '').data ?? []
  const [tab, setTab] = useState<Tab>('preview')
  const data = query.data

  if (!data) return <QueryState skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  const doc = data.document
  const file = doc.file
  // Phase 08: editing, versions and archiving need documents.upload; sharing needs documents.share.
  const upload = can('documents.upload')
  const readOnly = Boolean(doc.archived_at) || doc.case.archived || !upload
  const tabsLabel = t('documents.detail.sections')
  const fallbackName = file ? `${doc.title}.${file.extension}` : doc.title

  return (
    <div className="flex flex-col gap-6" data-testid="document-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('practice.cases.title'), to: paths.advocate.cases },
          { label: doc.case.title, to: `${paths.advocate.case(doc.case.uuid)}?tab=documents` },
        ]}
        title={doc.title}
        meta={
          <>
            <CategoryBadge category={doc.category} />
            <AccessBadge level={doc.access_level} />
            {doc.text ? <TextStatusBadge status={doc.text.status} /> : null}
            {doc.archived_at ? <ArchivedBadge /> : null}
            {file ? (
              <span>
                {[
                  file.extension.toUpperCase(),
                  formatBytes(file.size_bytes, i18n.resolvedLanguage),
                  file.page_count ? t('documents.pages', { count: file.page_count }) : null,
                  t('documents.versions.label', { number: file.version_number }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            {hasPermission('ai.assistant.use') ? (
              <ButtonLink to={paths.advocate.aiAboutDocument(doc.uuid)} variant="secondary" icon={Sparkles} data-testid="ask-ai-document">
                {t('ai.entry.document')}
              </ButtonLink>
            ) : null}
            {file ? <DownloadButton path={`/documents/${doc.uuid}/download`} fallbackName={fallbackName} /> : null}
            {!doc.case.archived && upload ? (
              doc.archived_at ? (
                <ConfirmAction
                  label={t('practice.restore')}
                  question={t('documents.detail.restoreConfirm')}
                  confirmLabel={t('practice.restore')}
                  icon={ArchiveRestore}
                  pending={archive.isPending}
                  onConfirm={() => archive.mutate(false, { onSuccess: () => toast.show({ title: t('ui.feedback.restored'), tone: 'success' }) })}
                />
              ) : (
                <ConfirmAction
                  label={t('practice.archive')}
                  question={t('documents.detail.archiveConfirm')}
                  confirmLabel={t('practice.archive')}
                  icon={Archive}
                  variant="danger"
                  pending={archive.isPending}
                  onConfirm={() => archive.mutate(true, { onSuccess: () => toast.show({ title: t('ui.feedback.archived'), tone: 'success' }) })}
                />
              )
            ) : null}
          </>
        }
      />
      {doc.archived_at ? <Alert tone="warning">{t('documents.detail.archivedNotice')}</Alert> : null}
      {doc.case.archived ? <Alert tone="warning">{t('documents.detail.caseArchivedNotice')}</Alert> : null}

      <Tabs
        label={tabsLabel}
        value={tab}
        onChange={setTab}
        items={[
          { value: 'preview', label: t('documents.detail.tabPreview') },
          { value: 'details', label: t('documents.detail.tabDetails') },
          { value: 'versions', label: t('documents.detail.tabVersions'), count: data.versions.length },
          { value: 'sharing', label: t('documents.detail.tabSharing'), count: doc.shared_with.length },
          { value: 'activity', label: t('documents.detail.tabActivity') },
        ]}
      />

      <TabPanel label={tabsLabel} value={tab}>
        {tab === 'preview' ? (
          <Card>
            <CardBody>
              {file ? (
                <DocumentPreview
                  previewPath={`/documents/${doc.uuid}/preview?version=${file.uuid}`}
                  downloadPath={`/documents/${doc.uuid}/download`}
                  previewable={file.previewable}
                  mimeType={file.mime_type}
                  title={doc.title}
                  fallbackName={fallbackName}
                />
              ) : null}
            </CardBody>
          </Card>
        ) : null}
        {tab === 'details' ? (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <DocumentEditPanel key={doc.updated_at} detail={data} folders={folders} readOnly={readOnly} />
            </div>
            <div className="xl:col-span-2">
              <DocumentTextPanel detail={data} readOnly={readOnly} />
            </div>
          </div>
        ) : null}
        {tab === 'versions' ? <VersionsPanel detail={data} readOnly={readOnly} /> : null}
        {tab === 'sharing' ? <SharePanel key={doc.shared_with.map((c) => c.uuid).join()} detail={data} readOnly={doc.case.archived || !can('documents.share')} /> : null}
        {tab === 'activity' ? <ActivityPanel uuid={doc.uuid} /> : null}
      </TabPanel>
    </div>
  )
}
