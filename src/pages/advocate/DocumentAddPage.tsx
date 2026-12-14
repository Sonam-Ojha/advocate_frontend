import { ArrowLeft, Briefcase, ScanLine, Upload, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Alert, Badge, Card, CardBody, CardHeader, PageHeader, SearchField, SegmentedControl, useToast } from '@/components/ui'
import { useFolders } from '@/features/documents/queries'
import { ScanPanel } from '@/features/documents/ScanPanel'
import { UploadPanel } from '@/features/documents/UploadPanel'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useCase, useCases } from '@/features/practice/queries'
import { paths } from '@/routes/paths'

/** Search the advocate's open cases and pick one (documents always belong to a case). */
function CaseChooser({ onPick }: { onPick: (uuid: string) => void }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search, 250)
  const results = useCases({ q, state: 'active', sort: 'recent', per_page: 8 })
  const items = results.data?.items ?? []

  return (
    <div className="flex flex-col gap-3">
      <SearchField showLabel label={t('documents.addPage.findCase')} placeholder={t('practice.cases.searchPlaceholder')} value={search} onChange={setSearch} />
      <ul className="flex flex-col divide-y divide-border rounded-control border border-border" aria-label={t('documents.addPage.caseResults')}>
        {items.length === 0 ? (
          <li className="px-3 py-2.5 text-sm text-muted">{results.isFetching ? t('practice.loading') : t('documents.addPage.noCases')}</li>
        ) : (
          items.map((item) => (
            <li key={item.uuid}>
              <button
                type="button"
                onClick={() => onPick(item.uuid)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none"
              >
                <Briefcase size={16} className="shrink-0 text-muted" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{item.title}</span>
                  <span className="block truncate text-xs text-muted">{[item.case_number, item.court_name].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}

/**
 * Advocate: add documents to a case by uploading files or scanning pages
 * (camera or images). Opened from the documents list, a case's Documents tab
 * (?case=…&folder=…) or the dashboard's quick action.
 */
export function DocumentAddPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const caseUuid = params.get('case') ?? ''
  const initialFolder = params.get('folder') ?? ''
  const mode = params.get('mode') === 'scan' ? 'scan' : 'upload'
  const record = useCase(caseUuid)
  const folders = useFolders(caseUuid).data ?? []

  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        if (key === 'case') next.delete('folder')
        return next
      },
      { replace: true },
    )

  const backTo = caseUuid ? `${paths.advocate.case(caseUuid)}?tab=documents` : paths.advocate.documents
  const archived = record.data?.case.archived ?? false

  return (
    <div className="flex flex-col gap-6" data-testid="document-add-page">
      <Link to={backTo} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft size={16} aria-hidden />
        {caseUuid ? t('documents.addPage.backToCase') : t('documents.title')}
      </Link>
      <PageHeader title={t('documents.addPage.title')} description={t('documents.addPage.description')} />

      <Card>
        <CardHeader title={t('documents.addPage.case')} />
        <CardBody>
          {caseUuid ? (
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone="primary" className="gap-1.5 py-1 pr-1 text-sm">
                <Briefcase size={14} aria-hidden />
                {record.data?.case.title ?? t('practice.loading')}
                <button
                  type="button"
                  aria-label={t('documents.addPage.changeCase')}
                  className="inline-flex size-6 items-center justify-center rounded-sm hover:bg-primary/10"
                  onClick={() => setParam('case', '')}
                >
                  <X size={14} aria-hidden />
                </button>
              </Badge>
              {record.data?.case.case_number ? <span className="text-sm text-muted">{record.data.case.case_number}</span> : null}
            </div>
          ) : (
            <CaseChooser onPick={(uuid) => setParam('case', uuid)} />
          )}
          {record.isError ? (
            <Alert tone="danger" role="alert" className="mt-3">
              {t('documents.addPage.caseNotFound')}
            </Alert>
          ) : null}
        </CardBody>
      </Card>

      {caseUuid && record.data && !archived ? (
        <Card>
          <CardBody className="flex flex-col gap-5">
            <SegmentedControl
              label={t('documents.addPage.how')}
              value={mode}
              onChange={(value) => setParam('mode', value === 'scan' ? 'scan' : '')}
              options={[
                { value: 'upload', label: t('documents.addPage.upload'), icon: Upload },
                { value: 'scan', label: t('documents.addPage.scan'), icon: ScanLine },
              ]}
            />
            {mode === 'upload' ? (
              <UploadPanel
                key={`upload-${caseUuid}`}
                caseUuid={caseUuid}
                folders={folders}
                initialFolder={initialFolder}
                onDone={(items) => {
                  if (items.length > 0) toast.show({ title: t('ui.feedback.uploaded'), tone: 'success' })
                  if (items.length === 1) navigate(paths.advocate.document(items[0].uuid))
                }}
              />
            ) : (
              <ScanPanel
                key={`scan-${caseUuid}`}
                caseUuid={caseUuid}
                folders={folders}
                initialFolder={initialFolder}
                onDone={(detail) => {
                  toast.show({ title: t('ui.feedback.uploaded'), tone: 'success' })
                  navigate(paths.advocate.document(detail.document.uuid))
                }}
              />
            )}
          </CardBody>
        </Card>
      ) : null}
      {archived ? <Alert tone="warning">{t('documents.addPage.caseArchived')}</Alert> : null}
    </div>
  )
}
