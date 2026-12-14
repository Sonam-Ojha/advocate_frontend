import { History, RefreshCw, RotateCcw, Save, ScanText, Share2, Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, Input, Pagination, useToast } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { ConfirmAction, DetailList, QueryState } from '@/features/practice/components'
import { DownloadButton } from './DocumentPreview'
import { TextStatusBadge } from './components'
import { describeDocumentActivity, extensionOf, fileProblem, formatBytes, formatDateTime } from './format'
import type { MetaValues } from './forms'
import { MetaFields } from './MetaFields'
import {
  useAddVersion,
  useDocumentActivity,
  useDocumentsConfig,
  useDocumentText,
  useRestoreVersion,
  useRetryText,
  useShareDocument,
  useUpdateDocument,
} from './queries'
import type { DocumentDetail, DocumentFolder } from './types'

const RETRYABLE = ['failed', 'unavailable', 'not_supported', 'no_text']

/** Rename and edit category, folder, visibility, tags and description. */
export function DocumentEditPanel({ detail, folders, readOnly }: { detail: DocumentDetail; folders: DocumentFolder[]; readOnly: boolean }) {
  const { t, i18n } = useTranslation()
  const doc = detail.document
  const save = useUpdateDocument(doc.uuid)
  const [title, setTitle] = useState(doc.title)
  const [meta, setMeta] = useState<MetaValues>({
    category: doc.category,
    folder: doc.folder?.uuid ?? '',
    access_level: doc.access_level,
    tags: doc.tags,
    description: doc.description ?? '',
  })
  const [saved, setSaved] = useState(false)
  const errors = fieldErrors(save.error)
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'))
  const lang = i18n.resolvedLanguage

  if (readOnly) {
    return (
      <Card>
        <CardHeader title={t('documents.detail.details')} />
        <CardBody>
          <DetailList
            items={[
              { label: t('documents.fields.category'), value: t(`documents.category.${doc.category}`) },
              { label: t('documents.fields.folder'), value: doc.folder?.name ?? t('documents.folders.unfiled') },
              { label: t('documents.fields.access'), value: t(`documents.access.${doc.access_level}`) },
              { label: t('documents.fields.tags'), value: doc.tags.join(', ') },
              { label: t('documents.fields.description'), value: doc.description, wide: true },
              { label: t('documents.detail.uploadedBy'), value: doc.uploaded_by?.name },
              { label: t('documents.detail.added'), value: formatDateTime(doc.created_at, lang) },
            ]}
          />
        </CardBody>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader title={t('documents.detail.details')} description={t('documents.detail.detailsHint')} />
      <CardBody>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            setSaved(false)
            save.mutate(
              {
                title: title.trim(),
                category: meta.category || undefined,
                folder: meta.folder || null,
                tags: meta.tags,
                description: meta.description.trim() || null,
                ...(doc.can_change_access ? { access_level: meta.access_level } : {}),
              },
              { onSuccess: () => setSaved(true) },
            )
          }}
        >
          <Input label={t('documents.fields.title')} value={title} maxLength={200} required onChange={(e) => setTitle(e.target.value)} error={errors.title} />
          <MetaFields values={meta} onChange={setMeta} folders={folders} errors={errors} canChangeAccess={doc.can_change_access} />
          {!doc.can_change_access ? <p className="text-xs text-muted">{t('documents.access.onlyUploader')}</p> : null}
          {meta.access_level === 'restricted' && doc.access_level !== 'restricted' && doc.shared_with.length > 0 ? (
            <Alert tone="warning">{t('documents.access.restrictRevokes')}</Alert>
          ) : null}
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          {saved && !save.isPending ? <Alert tone="success">{t('documents.detail.saved')}</Alert> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" icon={Save} loading={save.isPending}>
              {t('practice.saveChanges')}
            </Button>
            <span className="text-xs text-muted">
              {t('documents.detail.uploadedOn', { name: doc.uploaded_by?.name ?? '—', date: formatDateTime(doc.created_at, lang) })}
            </span>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

/** Searchable text: status, an excerpt, the full text on request and a retry for failures. */
export function DocumentTextPanel({ detail, readOnly }: { detail: DocumentDetail; readOnly: boolean }) {
  const { t } = useTranslation()
  const doc = detail.document
  const [showAll, setShowAll] = useState(false)
  const version = doc.file?.uuid ?? ''
  const full = useDocumentText(doc.uuid, version, showAll && version !== '')
  const retry = useRetryText(doc.uuid)
  const text = doc.text
  if (!text) return null
  const confidence = text.confidence !== null && text.confidence !== undefined ? Number(text.confidence) : null

  return (
    <Card data-testid="document-text">
      <CardHeader
        title={t('documents.text.title')}
        description={t('documents.text.description')}
        action={<TextStatusBadge status={text.status} />}
      />
      <CardBody className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t(`documents.text.explain_${text.status}`)}</p>
        {text.engine ? (
          <p className="text-xs text-muted">
            {t('documents.text.engine', {
              engine: t(`documents.text.engines.${text.engine}`, { defaultValue: text.engine }),
              languages: (text.languages ?? '').split('+').filter(Boolean).map((l) => t(`documents.text.lang_${l}`, { defaultValue: l })).join(', ') || '—',
            })}
            {confidence !== null ? ` · ${t('documents.text.confidence', { value: Math.round(confidence) })}` : ''}
          </p>
        ) : null}
        {text.excerpt && !showAll ? <p className="rounded-control bg-background p-3 text-sm whitespace-pre-line text-foreground">{text.excerpt}</p> : null}
        {showAll ? (
          full.data ? (
            <pre className="max-h-96 overflow-auto rounded-control bg-background p-3 font-sans text-sm whitespace-pre-wrap text-foreground">{full.data.text ?? ''}</pre>
          ) : (
            <QueryState inline isPending={full.isPending} isError={full.isError} error={full.error} onRetry={() => void full.refetch()} />
          )
        ) : null}
        <div className="flex flex-wrap gap-2">
          {text.status === 'completed' ? (
            <Button variant="secondary" size="sm" icon={ScanText} onClick={() => setShowAll((v) => !v)}>
              {showAll ? t('documents.text.hide') : t('documents.text.showAll')}
            </Button>
          ) : null}
          {!readOnly && RETRYABLE.includes(text.status) ? (
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={retry.isPending} onClick={() => retry.mutate()}>
              {t('documents.text.retry')}
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  )
}

/** Choose which of the case's clients can see the document in their portal. */
export function SharePanel({ detail, readOnly }: { detail: DocumentDetail; readOnly: boolean }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const doc = detail.document
  const share = useShareDocument(doc.uuid)
  const initial = doc.shared_with.map((c) => c.uuid)
  const [selected, setSelected] = useState<string[]>(initial)
  const message = formError(share.error, t('practice.saveError'), t('auth.networkError'))
  const changed = selected.length !== initial.length || selected.some((uuid) => !initial.includes(uuid))
  const blocked = doc.access_level === 'restricted' ? t('documents.share.restricted') : doc.archived_at ? t('documents.share.archived') : null

  return (
    <Card data-testid="share-panel">
      <CardHeader title={t('documents.share.title')} description={t('documents.share.description')} />
      <CardBody className="flex flex-col gap-4">
        {blocked ? <Alert tone="warning">{blocked}</Alert> : null}
        {detail.case_clients.length === 0 ? (
          <p className="text-sm text-muted">{t('documents.share.noClients')}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {detail.case_clients.map((client) => {
              const current = doc.shared_with.find((c) => c.uuid === client.uuid)
              return (
                <li key={client.uuid} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <Checkbox
                    label={client.name}
                    checked={selected.includes(client.uuid)}
                    disabled={readOnly || Boolean(blocked)}
                    onChange={(event) =>
                      setSelected((list) => (event.target.checked ? [...list, client.uuid] : list.filter((uuid) => uuid !== client.uuid)))
                    }
                  />
                  <span className="flex flex-wrap items-center gap-2 pl-6 text-xs text-muted sm:pl-0">
                    {current ? t('documents.share.sharedOn', { date: formatDateTime(current.shared_at, i18n.resolvedLanguage) }) : null}
                    {client.portal ? <Badge tone="success">{t('documents.share.portal')}</Badge> : <Badge>{t('documents.share.noPortal')}</Badge>}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {detail.case_clients.some((c) => !c.portal) ? <p className="text-xs text-muted">{t('documents.share.noPortalHint')}</p> : null}
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        {!readOnly && !blocked && detail.case_clients.length > 0 ? (
          <div>
            <Button icon={Share2} loading={share.isPending} disabled={!changed} onClick={() => share.mutate(selected, { onSuccess: () => toast.show({ title: t('ui.feedback.saved'), tone: 'success' }) })}>
              {t('documents.share.save')}
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}

/** Version history: download any version, upload a new one, or make an earlier one current again. */
export function VersionsPanel({ detail, readOnly }: { detail: DocumentDetail; readOnly: boolean }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const doc = detail.document
  const config = useDocumentsConfig()
  const add = useAddVersion(doc.uuid)
  const restore = useRestoreVersion(doc.uuid)
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const lang = i18n.resolvedLanguage
  const addError = formError(add.error, t('documents.upload.failed'), t('auth.networkError')) ?? fieldErrors(add.error).file ?? null
  const restoreError = formError(restore.error, t('practice.saveError'), t('auth.networkError'))

  return (
    <Card data-testid="versions-panel">
      <CardHeader
        title={t('documents.versions.title')}
        description={t('documents.versions.description')}
        action={
          readOnly ? undefined : (
            <label htmlFor={inputId} className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm font-medium text-foreground shadow-card hover:bg-surface-muted focus-within:ring-2 focus-within:ring-primary/30">
              <Upload size={16} aria-hidden />
              {add.isPending ? t('documents.versions.uploading') : t('documents.versions.upload')}
              <input
                ref={inputRef}
                id={inputId}
                type="file"
                className="sr-only"
                accept={config.allowed_extensions.map((e) => `.${e}`).join(',')}
                disabled={add.isPending}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  const issue = fileProblem(file, { allowed: config.allowed_extensions, maxMb: config.max_upload_mb }, t)
                  setProblem(issue)
                  if (!issue) add.mutate(file, { onSuccess: () => toast.show({ title: t('ui.feedback.uploaded'), tone: 'success' }) })
                }}
                data-testid="version-input"
              />
            </label>
          )
        }
      />
      <CardBody className="flex flex-col gap-3">
        {problem || addError ? (
          <Alert tone="danger" role="alert">
            {problem ?? addError}
          </Alert>
        ) : null}
        {restoreError ? (
          <Alert tone="danger" role="alert">
            {restoreError}
          </Alert>
        ) : null}
        <ol className="flex flex-col divide-y divide-border">
          {detail.versions.map((version) => {
            const current = version.uuid === doc.file?.uuid
            return (
              <li key={version.uuid} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    {t('documents.versions.label', { number: version.version_number })}
                    {current ? <Badge tone="success">{t('documents.versions.current')}</Badge> : null}
                    <Badge>{t(`documents.versions.source_${version.source}`)}</Badge>
                  </p>
                  <p className="truncate text-xs text-muted">
                    {[
                      version.original_name,
                      formatBytes(version.size_bytes, lang),
                      version.uploaded_by?.name,
                      formatDateTime(version.created_at, lang),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <DownloadButton
                    path={`/documents/${doc.uuid}/download?version=${version.uuid}`}
                    fallbackName={`${doc.title}.${version.extension || extensionOf(version.original_name)}`}
                    size="sm"
                    variant="ghost"
                  />
                  {!current && !readOnly ? (
                    <ConfirmAction
                      label={t('documents.versions.restore')}
                      question={t('documents.versions.restoreConfirm', { number: version.version_number })}
                      confirmLabel={t('documents.versions.restore')}
                      icon={RotateCcw}
                      variant="ghost"
                      pending={restore.isPending}
                      onConfirm={() => restore.mutate(version.uuid, { onSuccess: () => toast.show({ title: t('ui.feedback.restored'), tone: 'success' }) })}
                    />
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      </CardBody>
    </Card>
  )
}

/** Who did what with the document (advocates and clients), newest first. */
export function ActivityPanel({ uuid }: { uuid: string }) {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const query = useDocumentActivity(uuid, page)
  const data = query.data

  return (
    <Card data-testid="activity-panel">
      <CardHeader title={t('documents.activity.title')} description={t('documents.activity.description')} />
      <CardBody className="flex flex-col gap-4">
        {!data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : data.items.length === 0 ? (
          <EmptyState icon={History} title={t('documents.activity.empty')} />
        ) : (
          <ol className="flex flex-col divide-y divide-border">
            {data.items.map((item) => (
              <li key={item.uuid} className="flex flex-col gap-0.5 py-2.5">
                <span className="text-sm text-foreground">{describeDocumentActivity(item, t)}</span>
                <span className="text-xs text-muted">
                  {[
                    item.actor ? `${item.actor.name}${item.actor.role === 'client' ? ` (${t('documents.activity.client')})` : ''}` : null,
                    formatDateTime(item.occurred_at, i18n.resolvedLanguage),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ol>
        )}
        {data && data.pagination.last_page > 1 ? (
          <Pagination
            page={data.pagination.page}
            lastPage={data.pagination.last_page}
            total={data.pagination.total}
            perPage={data.pagination.per_page}
            onChange={setPage}
          />
        ) : null}
      </CardBody>
    </Card>
  )
}
