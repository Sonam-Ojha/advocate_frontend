import { Archive, CheckCircle2, FileSearch, Save, Send, Upload } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Checkbox, Input, Select, Table, Textarea, useToast, type TableColumn, type Tone } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useAdminLibraryCategories, useCommitLibraryImport, useLibraryWorkflow, usePreviewLibraryImport } from '../adminQueries'
import type { AdminLibraryOverview, AdminLibraryPreview, AdminLibraryPreviewRow, AdminLibraryWorkflowFields, LibraryPreviewOutcome, LibraryPublication } from '../adminTypes'
import { formatNumber } from '../format'

const MAX_FILE_MB = 20
const PUBLICATION_TONE: Record<LibraryPublication, Tone> = { draft: 'warning', published: 'success', archived: 'neutral' }
const OUTCOME_TONE: Record<LibraryPreviewOutcome, Tone> = { new: 'success', update: 'primary', duplicate: 'neutral', invalid: 'danger' }

export function PublicationBadge({ status }: { status: LibraryPublication | undefined }) {
  const { t } = useTranslation()
  if (!status) return null
  return (
    <Badge tone={PUBLICATION_TONE[status]} data-testid="library-publication">
      {t(`adminLegalWorkflow.publication.${status}`)}
    </Badge>
  )
}

/** Only published entries are used by the assistant: said plainly, with the real counts per publication status. */
export function PublicationSummary({ overview }: { overview: AdminLibraryOverview | undefined }) {
  const { t, i18n } = useTranslation()
  const counts = overview?.publication
  return (
    <Alert tone="info" title={t('adminLegalWorkflow.publishedOnlyTitle')}>
      <span className="flex flex-col gap-2" data-testid="library-publication-summary">
        <span>{t('adminLegalWorkflow.publishedOnly')}</span>
        {counts ? (
          <span className="flex flex-wrap gap-2">
            {(['published', 'draft', 'archived'] as const).map((status) => (
              <Badge key={status} tone={PUBLICATION_TONE[status]}>
                {t(`adminLegalWorkflow.publication.${status}`)} · {formatNumber(counts[status] ?? 0, i18n.resolvedLanguage)}
              </Badge>
            ))}
          </span>
        ) : null}
      </span>
    </Alert>
  )
}

/**
 * Publication and admin details of one entry: publish / archive (`legal.approve`; archiving asks for a reason) and the
 * Hindi title and summary and the category (`legal.edit`). These never change the imported text or its checks.
 */
export function EntryWorkflow({ uuid, entry }: { uuid: string; entry: AdminLibraryWorkflowFields & { title: string } }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const { publish, archive, details } = useLibraryWorkflow(uuid)
  const categories = useAdminLibraryCategories()
  const toast = useToast()
  const [archiving, setArchiving] = useState(false)
  const [reason, setReason] = useState('')
  const [titleHi, setTitleHi] = useState(entry.title_hi ?? '')
  const [summaryHi, setSummaryHi] = useState(entry.summary_hi ?? '')
  const [category, setCategory] = useState(entry.category ?? '')
  const status = entry.publication_status
  const language = i18n.resolvedLanguage
  const approve = can('legal.approve')
  const edit = can('legal.edit')
  const workflowError = formError(publish.error ?? archive.error, t('adminLegalWorkflow.error'), t('auth.networkError'))
  const archiveErrors = fieldErrors(archive.error)
  const detailErrors = fieldErrors(details.error)
  const detailError = formError(details.error, t('adminLegalWorkflow.error'), t('auth.networkError'))
  const dirty = titleHi !== (entry.title_hi ?? '') || summaryHi !== (entry.summary_hi ?? '') || category !== (entry.category ?? '')

  return (
    <div className="flex flex-col gap-4 rounded-control border border-border bg-surface p-3" data-testid="library-workflow">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted">{t('adminLegalWorkflow.status')}</span>
        <PublicationBadge status={status} />
        {status === 'published' && entry.published_at ? <span className="text-xs text-muted">{t('adminLegalWorkflow.publishedAt', { date: formatDateTime(entry.published_at, language) })}</span> : null}
        {status === 'archived' && entry.archived_at ? <span className="text-xs text-muted">{t('adminLegalWorkflow.archivedAt', { date: formatDateTime(entry.archived_at, language) })}</span> : null}
        {status && status !== 'published' ? <span className="basis-full text-xs text-muted">{t('adminLegalWorkflow.notUsed')}</span> : null}
      </div>
      {approve && status ? (
        <div className="flex flex-wrap gap-2">
          {status !== 'published' ? (
            <Button
              size="sm"
              icon={CheckCircle2}
              loading={publish.isPending}
              onClick={() => publish.mutate(undefined, { onSuccess: () => void toast.show({ title: t('adminLegalWorkflow.published'), tone: 'success' }) })}
            >
              {status === 'archived' ? t('adminLegalWorkflow.republish') : t('adminLegalWorkflow.publish')}
            </Button>
          ) : null}
          {status !== 'archived' && !archiving ? (
            <Button size="sm" variant="secondary" icon={Archive} onClick={() => setArchiving(true)}>
              {t('adminLegalWorkflow.archive')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {archiving ? (
        <div className="flex flex-col gap-2 rounded-control bg-surface-muted p-3">
          <Input label={t('adminLegalWorkflow.archiveReason')} hint={t('adminLegalWorkflow.archiveHint')} value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={archiveErrors.reason} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setArchiving(false)}>
              {t('practice.cancel')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={Archive}
              disabled={reason.trim().length < 3}
              loading={archive.isPending}
              onClick={() =>
                archive.mutate(reason.trim(), {
                  onSuccess: () => {
                    setArchiving(false)
                    setReason('')
                    toast.show({ title: t('adminLegalWorkflow.archived'), tone: 'success' })
                  },
                })
              }
            >
              {t('adminLegalWorkflow.confirmArchive')}
            </Button>
          </div>
        </div>
      ) : null}
      {workflowError && Object.keys(archiveErrors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {workflowError}
        </Alert>
      ) : null}
      {edit ? (
        <form
          className="flex flex-col gap-3 border-t border-border pt-3"
          aria-label={t('adminLegalWorkflow.detailsTitle')}
          onSubmit={(event) => {
            event.preventDefault()
            details.mutate(
              { title_hi: titleHi.trim() || null, summary_hi: summaryHi.trim() || null, category: category || null },
              { onSuccess: () => void toast.show({ title: t('ui.feedback.saved'), tone: 'success' }) },
            )
          }}
        >
          <p className="text-sm font-medium text-foreground">{t('adminLegalWorkflow.detailsTitle')}</p>
          <p className="text-xs text-muted">{t('adminLegalWorkflow.detailsHint')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label={t('adminLegalWorkflow.titleHi')} lang="hi" value={titleHi} maxLength={250} onChange={(event) => setTitleHi(event.target.value)} error={detailErrors.title_hi} />
            <Select label={t('adminLegalWorkflow.category')} value={category} onChange={(event) => setCategory(event.target.value)} error={detailErrors.category}>
              <option value="">{t('adminLegalWorkflow.noCategory')}</option>
              {(categories.data?.items ?? []).map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
          <Textarea label={t('adminLegalWorkflow.summaryHi')} lang="hi" rows={4} maxLength={20000} value={summaryHi} onChange={(event) => setSummaryHi(event.target.value)} error={detailErrors.summary_hi} />
          {detailError && Object.keys(detailErrors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {detailError}
            </Alert>
          ) : null}
          <Button type="submit" size="sm" variant="secondary" icon={Save} className="self-start" disabled={!dirty} loading={details.isPending}>
            {t('adminLegalWorkflow.saveDetails')}
          </Button>
        </form>
      ) : entry.title_hi || entry.summary_hi ? (
        <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm" lang="hi">
          {entry.title_hi ? <p className="font-medium text-foreground">{entry.title_hi}</p> : null}
          {entry.summary_hi ? <p className="whitespace-pre-wrap text-foreground">{entry.summary_hi}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Import with a preview (Phase 16): the JSON file is checked row by row (new / update / duplicate / invalid) and nothing
 * is saved until the admin commits it before it expires. Act text from India Code is refused unless permitted.
 */
export function ImportPreview() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const preview = usePreviewLibraryImport()
  const commit = useCommitLibraryImport()
  const toast = useToast()
  const inputId = useId()
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [drafts, setDrafts] = useState(false)
  const data: AdminLibraryPreview | undefined = preview.data
  const approver = can('legal.approve')
  const previewError = formError(preview.error, t('adminLegalWorkflow.preview.error'), t('auth.networkError'))
  const fileError = fieldErrors(preview.error).file
  const commitError = formError(commit.error, t('adminLegalWorkflow.preview.commitError'), t('auth.networkError'))
  const writable = (data?.counts.new ?? 0) + (data?.counts.update ?? 0)
  const language = i18n.resolvedLanguage

  const pick = (picked: File | undefined) => {
    preview.reset()
    commit.reset()
    if (!picked) return
    if (!picked.name.toLowerCase().endsWith('.json')) {
      setProblem(t('adminAi.library.fileType'))
      setFile(null)
    } else if (picked.size > MAX_FILE_MB * 1024 * 1024) {
      setProblem(t('adminAi.library.fileSize', { mb: MAX_FILE_MB }))
      setFile(null)
    } else {
      setProblem(null)
      setFile(picked)
    }
  }

  const columns: TableColumn<AdminLibraryPreviewRow>[] = [
    { key: 'row', header: t('adminLegalWorkflow.preview.row'), className: 'whitespace-nowrap', cell: (row) => row.row },
    {
      key: 'title',
      header: t('adminLegalWorkflow.preview.entry'),
      cell: (row) => (
        <div className="flex min-w-48 flex-col gap-1">
          <span className="font-medium break-words text-foreground">{row.title ?? '—'}</span>
          {row.kind ? <span className="text-xs text-muted">{t(`adminAi.library.kinds.${row.kind}`, { defaultValue: row.kind })}</span> : null}
          {row.entry ? (
            <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
              {t('adminLegalWorkflow.preview.existing', { version: row.entry.version })}
              <PublicationBadge status={row.entry.publication_status} />
            </span>
          ) : null}
        </div>
      ),
    },
    { key: 'outcome', header: t('adminLegalWorkflow.preview.outcome'), cell: (row) => <Badge tone={OUTCOME_TONE[row.outcome]}>{t(`adminLegalWorkflow.preview.outcomes.${row.outcome}`)}</Badge> },
    {
      key: 'reasons',
      header: t('adminLegalWorkflow.preview.reasons'),
      hideBelow: 'md',
      cell: (row) =>
        row.reasons.length > 0 ? (
          <ul className="flex flex-col gap-1 text-xs break-words text-muted-strong">
            {row.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-4" data-testid="library-preview">
      <p className="text-sm text-muted">{t('adminLegalWorkflow.preview.intro')}</p>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          commit.reset()
          if (file) preview.mutate(file)
        }}
      >
        <label
          htmlFor={inputId}
          className="inline-flex h-11 cursor-pointer items-center gap-2 self-start rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground shadow-card focus-within:ring-2 focus-within:ring-primary/30 hover:bg-surface-muted"
        >
          <Upload size={16} aria-hidden />
          {t('adminAi.library.chooseFile')}
          <input
            id={inputId}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => {
              pick(event.target.files?.[0])
              event.target.value = ''
            }}
            data-testid="library-preview-file"
          />
        </label>
        <p className="text-xs text-muted">{file ? t('adminAi.library.fileChosen', { name: file.name }) : t('adminAi.library.fileHint', { mb: MAX_FILE_MB })}</p>
        {problem ? (
          <Alert tone="danger" role="alert">
            {problem}
          </Alert>
        ) : null}
        {fileError || previewError ? (
          <Alert tone="danger" role="alert">
            {fileError ?? previewError}
          </Alert>
        ) : null}
        <Button type="submit" icon={FileSearch} className="self-start" disabled={!file} loading={preview.isPending}>
          {t('adminLegalWorkflow.preview.check')}
        </Button>
      </form>

      {data ? (
        <div className="flex flex-col gap-3" data-testid="library-preview-result">
          <p className="flex flex-wrap gap-2 text-sm">
            {(['new', 'update', 'duplicate', 'invalid'] as const).map((outcome) => (
              <Badge key={outcome} tone={OUTCOME_TONE[outcome]}>
                {t(`adminLegalWorkflow.preview.outcomes.${outcome}`)} · {formatNumber(data.counts[outcome] ?? 0, language)}
              </Badge>
            ))}
          </p>
          <p className="text-xs text-muted">{t('adminLegalWorkflow.preview.expires', { date: formatDateTime(data.expires_at, language) })}</p>
          <Table<AdminLibraryPreviewRow> caption={t('adminLegalWorkflow.preview.caption')} columns={columns} rows={data.rows} rowKey={(row) => String(row.row)} />
          {commit.data ? (
            <Alert tone="success" role="status">
              <span data-testid="library-preview-committed">
                {t('adminLegalWorkflow.preview.committed', { created: commit.data.created, updated: commit.data.updated, status: t(`adminLegalWorkflow.publication.${commit.data.publication}`) })}
              </span>
            </Alert>
          ) : data.expired ? (
            <Alert tone="warning">{t('adminLegalWorkflow.preview.expired')}</Alert>
          ) : writable === 0 ? (
            <Alert tone="info">{t('adminLegalWorkflow.preview.nothing')}</Alert>
          ) : (
            <div className="flex flex-col gap-3 rounded-control bg-surface-muted p-3">
              <p className="text-sm text-foreground">
                {approver ? t('adminLegalWorkflow.preview.willPublish', { count: writable }) : t('adminLegalWorkflow.preview.willDraft', { count: writable })}
              </p>
              {approver ? <Checkbox label={t('adminLegalWorkflow.preview.keepDrafts')} checked={drafts} onChange={(event) => setDrafts(event.target.checked)} /> : null}
              {commitError ? (
                <Alert tone="danger" role="alert">
                  {commitError}
                </Alert>
              ) : null}
              <Button
                icon={Send}
                className="self-start"
                loading={commit.isPending}
                onClick={() =>
                  commit.mutate(
                    { preview: data.uuid, ...(approver ? { publish: !drafts } : {}) },
                    { onSuccess: () => void toast.show({ title: t('adminLegalWorkflow.preview.done'), tone: 'success' }) },
                  )
                }
              >
                {t('adminLegalWorkflow.preview.commit', { count: writable })}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
