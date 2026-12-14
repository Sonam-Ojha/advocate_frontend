import { CopyPlus, Eye, FileText, Save, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  QueryStates,
  Table,
  TabPanel,
  Tabs,
  Textarea,
  useToast,
  type TableColumn,
  type Tone,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { contentError } from '@/features/admin/content/format'
import { useCmsPage, useCmsPreview, useCmsVersion, useContentWrite } from '@/features/admin/content/queries'
import type { CmsDraftInput, CmsPageDetail, CmsVersionSummary, PublicPage } from '@/features/admin/content/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { PlainText } from '@/features/content/components'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

const STATUS_TONE: Record<CmsVersionSummary['status'], Tone> = { draft: 'warning', published: 'success', archived: 'neutral' }

/**
 * Super Admin: one content page (Phase 16, D10) — the draft in English and Hindi, preview, publish (`cms.approve`; privacy
 * and terms ask for the password again), discard, and the version history (versions are never deleted; any version can be
 * copied into a new draft).
 */
export function ContentPageEditorPage() {
  const { key = '' } = useParams()
  const { t } = useTranslation()
  const query = useCmsPage(key)
  const crumbs = [{ label: t('adminContent.pages.title'), to: paths.admin.pages }]
  if (!query.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('adminContent.pages.one')} />
        <QueryStates skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.pages} />
      </div>
    )
  }
  return <PageEditor key={`${query.data.draft?.uuid ?? 'none'}:${query.data.draft?.updated_at ?? ''}:${query.data.published?.uuid ?? ''}`} page={query.data} />
}

function PageEditor({ page }: { page: CmsPageDetail }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const source = page.draft ?? page.published
  const [input, setInput] = useState<CmsDraftInput>({
    title_en: source?.title_en ?? '',
    title_hi: source?.title_hi ?? '',
    body_en: source?.body_en ?? '',
    body_hi: source?.body_hi ?? '',
    change_note: page.draft?.change_note ?? '',
  })
  const [dialog, setDialog] = useState<'preview' | 'publish' | 'discard' | null>(null)
  const [publishNote, setPublishNote] = useState('')
  const [viewing, setViewing] = useState<string | null>(null)
  const set = <K extends keyof CmsDraftInput>(field: K, value: CmsDraftInput[K]) => setInput((current) => ({ ...current, [field]: value }))
  const language = i18n.resolvedLanguage
  const name = t(`adminContent.pages.keys.${page.key}`)
  const canEdit = can('cms.edit')

  const save = useContentWrite<void>(() => ({
    path: `/admin/cms/pages/${page.key}/draft`,
    method: 'PUT',
    body: { ...input, title_hi: input.title_hi?.trim() || null, body_hi: input.body_hi?.trim() || null, change_note: input.change_note?.trim() || null },
  }))
  const action = useContentWrite<'publish' | 'discard'>((kind) =>
    kind === 'publish'
      ? { path: `/admin/cms/pages/${page.key}/publish`, method: 'POST', body: { change_note: publishNote.trim() || null } }
      : { path: `/admin/cms/pages/${page.key}/draft`, method: 'DELETE' },
  )
  const copy = useContentWrite<string>((uuid) => ({ path: `/admin/cms/versions/${uuid}/copy`, method: 'POST' }))
  const errors = fieldErrors(save.error)
  const failure = contentError(save.error, t)

  const notify = (message: string | null | undefined) => toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' })
  const fail = (error: unknown) => toast.show({ title: contentError(error, t) ?? '', tone: 'danger' })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(undefined, { onSuccess: ({ message }) => notify(message) })
  }
  const run = (kind: 'publish' | 'discard') =>
    action.mutate(kind, {
      onSuccess: ({ message }) => {
        setDialog(null)
        setPublishNote('')
        notify(message)
      },
      onError: (error) => {
        setDialog(null)
        fail(error)
      },
    })

  const columns: TableColumn<CmsVersionSummary>[] = [
    {
      key: 'version',
      header: t('adminContent.pages.table.version'),
      className: 'whitespace-nowrap',
      cell: (version) => (
        <div className="flex flex-col items-start gap-1">
          <span className="font-medium text-foreground">{t('adminContent.pages.versionN', { version: version.version })}</span>
          <Badge tone={STATUS_TONE[version.status]}>{t(`adminContent.pages.statuses.${version.status}`)}</Badge>
        </div>
      ),
    },
    {
      key: 'title',
      header: t('adminContent.pages.table.title'),
      cell: (version) => (
        <div className="min-w-40">
          <p className="break-words text-foreground">{version.title_en}</p>
          {version.change_note ? <p className="text-xs break-words text-muted">{version.change_note}</p> : null}
          {version.based_on_version ? <p className="text-xs text-muted">{t('adminContent.pages.basedOn', { version: version.based_on_version })}</p> : null}
        </div>
      ),
    },
    {
      key: 'who',
      header: t('adminContent.pages.table.changed'),
      hideBelow: 'md',
      cell: (version) => {
        const who = version.published_by ?? version.updated_by ?? version.created_by
        const when = version.published_at ?? version.updated_at ?? version.created_at
        return (
          <span className="text-xs text-muted">
            {who?.name ?? '—'} · {formatDateTime(when, language)}
          </span>
        )
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminContent.pages.table.actions')}</span>,
      align: 'right',
      cell: (version) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" icon={Eye} onClick={() => setViewing(version.uuid)} aria-label={t('adminContent.pages.viewVersion', { version: version.version })}>
            {t('adminContent.pages.view')}
          </Button>
          {canEdit && version.status !== 'draft' ? (
            <Button
              size="sm"
              variant="secondary"
              icon={CopyPlus}
              loading={copy.isPending && copy.variables === version.uuid}
              aria-label={t('adminContent.pages.copyVersion', { version: version.version })}
              onClick={() => copy.mutate(version.uuid, { onSuccess: ({ message }) => notify(message), onError: fail })}
            >
              {t('adminContent.pages.copy')}
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-page-editor">
      <PageHeader
        breadcrumbs={[{ label: t('adminContent.pages.title'), to: paths.admin.pages }]}
        title={name}
        meta={
          <>
            {page.is_policy ? (
              <Badge icon={ShieldCheck} tone="accent">
                {t('adminContent.pages.policy')}
              </Badge>
            ) : null}
            {page.published ? (
              <Badge tone="success">{t('adminContent.pages.publishedN', { version: page.published.version })}</Badge>
            ) : (
              <Badge tone="neutral">{t('adminContent.pages.notPublished')}</Badge>
            )}
            {page.draft ? <Badge tone="warning">{t('adminContent.pages.draftN', { version: page.draft.version })}</Badge> : null}
          </>
        }
        actions={
          <>
            {page.draft || page.published ? (
              <Button variant="secondary" icon={Eye} onClick={() => setDialog('preview')}>
                {t('adminContent.pages.preview')}
              </Button>
            ) : null}
            {page.draft && can('cms.approve') ? (
              <Button icon={Send} onClick={() => setDialog('publish')}>
                {t('adminContent.pages.publish')}
              </Button>
            ) : null}
            {page.draft && canEdit ? (
              <Button variant="danger" icon={Trash2} onClick={() => setDialog('discard')}>
                {t('adminContent.pages.discard')}
              </Button>
            ) : null}
          </>
        }
      />

      {canEdit ? (
        <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="page-draft-form">
          <Alert tone="info">{page.draft ? t('adminContent.pages.editingDraft', { version: page.draft.version }) : page.published ? t('adminContent.pages.newDraftFromPublished') : t('adminContent.pages.firstDraft')}</Alert>
          {failure && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <FormSection title={t('adminContent.english')} columns={1}>
            <Input label={t('adminContent.pages.titleEn')} value={input.title_en} onChange={(e) => set('title_en', e.target.value)} maxLength={200} error={errors.title_en} required />
            <Textarea label={t('adminContent.pages.bodyEn')} hint={t('adminContent.plainTextHint')} value={input.body_en} onChange={(e) => set('body_en', e.target.value)} rows={14} error={errors.body_en} required />
          </FormSection>
          <FormSection title={t('adminContent.hindi')} description={t('adminContent.pages.hindiHelp')} columns={1}>
            <Input label={t('adminContent.pages.titleHi')} value={input.title_hi ?? ''} onChange={(e) => set('title_hi', e.target.value)} maxLength={200} error={errors.title_hi} lang="hi" />
            <Textarea label={t('adminContent.pages.bodyHi')} value={input.body_hi ?? ''} onChange={(e) => set('body_hi', e.target.value)} rows={14} error={errors.body_hi} lang="hi" />
          </FormSection>
          <FormSection title={t('adminContent.pages.changeNoteTitle')} columns={1}>
            <Input label={t('adminContent.pages.changeNote')} value={input.change_note ?? ''} onChange={(e) => set('change_note', e.target.value)} maxLength={500} error={errors.change_note} />
          </FormSection>
          <FormActions sticky>
            <Button type="submit" icon={Save} loading={save.isPending} disabled={input.title_en.trim().length < 2 || input.body_en.trim().length < 2}>
              {t('adminContent.pages.saveDraft')}
            </Button>
          </FormActions>
        </form>
      ) : null}

      <section aria-labelledby="page-versions" className="flex flex-col gap-3">
        <h2 id="page-versions" className="text-lg font-semibold text-foreground">
          {t('adminContent.pages.history')}
        </h2>
        <Table<CmsVersionSummary>
          caption={t('adminContent.pages.history')}
          columns={columns}
          rows={page.versions}
          rowKey={(row) => row.uuid}
          empty={{ icon: FileText, title: t('adminContent.pages.noVersions') }}
        />
      </section>

      {dialog === 'preview' ? <PreviewDialog pageKey={page.key} version={null} onClose={() => setDialog(null)} /> : null}
      {viewing ? <PreviewDialog pageKey={page.key} version={viewing} onClose={() => setViewing(null)} /> : null}
      <ConfirmDialog
        open={dialog === 'publish'}
        title={t('adminContent.pages.publishTitle', { page: name })}
        description={page.is_policy ? t('adminContent.pages.publishPolicyHelp') : t('adminContent.pages.publishHelp')}
        confirmLabel={t('adminContent.pages.publish')}
        loading={action.isPending}
        onConfirm={() => run('publish')}
        onCancel={() => setDialog(null)}
      >
        <Input label={t('adminContent.pages.changeNote')} value={publishNote} onChange={(e) => setPublishNote(e.target.value)} maxLength={500} />
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'discard'}
        title={t('adminContent.pages.discardTitle')}
        description={t('adminContent.pages.discardHelp')}
        confirmLabel={t('adminContent.pages.discard')}
        tone="danger"
        loading={action.isPending}
        onConfirm={() => run('discard')}
        onCancel={() => setDialog(null)}
      />
    </div>
  )
}

/** The public view of the draft (or of one version) in English and Hindi. */
function PreviewDialog({ pageKey, version, onClose }: { pageKey: string; version: string | null; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<'en' | 'hi'>('en')
  const preview = useCmsPreview(pageKey, version, true)
  const meta = useCmsVersion(version)
  const item: PublicPage | undefined = preview.data?.locales[tab]
  const label = t('adminContent.previewLanguage')

  return (
    <Dialog
      open
      title={version && meta.data ? t('adminContent.pages.versionN', { version: meta.data.version }) : t('adminContent.pages.previewTitle')}
      description={meta.data?.change_note ?? undefined}
      closeLabel={t('ui.close')}
      onClose={onClose}
      size="lg"
    >
      {!preview.data ? (
        <QueryStates inline isPending={preview.isPending} isError={preview.isError} error={preview.error} onRetry={() => void preview.refetch()} />
      ) : (
        <div className="flex flex-col gap-4" data-testid="page-preview">
          <Tabs
            label={label}
            value={tab}
            onChange={setTab}
            items={[
              { value: 'en', label: t('adminContent.english') },
              { value: 'hi', label: t('adminContent.hindi') },
            ]}
          />
          {item ? (
            <TabPanel label={label} value={tab} className="flex flex-col gap-3">
              <p className="text-xs text-muted">
                {t(`adminContent.pages.statuses.${preview.data.status}`, { defaultValue: preview.data.status })}
                {item.published_at ? ` · ${formatDateTime(item.published_at, i18n.resolvedLanguage)}` : ''}
              </p>
              {tab === 'hi' && item.content_locale === 'en' ? (
                <Alert tone="warning" title={t('adminContent.noHindiTitle')}>
                  {t('adminContent.pages.noHindi')}
                </Alert>
              ) : null}
              <article className="rounded-card border border-border bg-surface-muted p-4" lang={item.content_locale}>
                <h3 className="mb-3 text-xl font-semibold break-words text-foreground">{item.title}</h3>
                <PlainText text={item.body} />
              </article>
            </TabPanel>
          ) : null}
        </div>
      )}
    </Dialog>
  )
}
