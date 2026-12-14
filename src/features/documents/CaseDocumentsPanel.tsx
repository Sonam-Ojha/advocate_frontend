import { FilePlus2, FileText, FolderPlus, Pencil, ScanLine, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, ButtonLink, Card, CardBody, EmptyState, IconButton, Input, Pagination, SearchField, useToast } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'
import { DocumentRow, FolderChips } from './components'
import { useDocuments, useFolderMutations, useFolders } from './queries'

/** Create or rename a folder inline. */
function FolderForm({
  initial = '',
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  initial?: string
  pending: boolean
  error?: string | null
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial)
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim()) onSubmit(name.trim())
      }}
    >
      <Input label={t('documents.folders.name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={error ?? undefined} className="sm:flex-1" autoFocus />
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>
          {t('documents.folders.save')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('practice.cancel')}
        </Button>
      </div>
    </form>
  )
}

/** Case detail → Documents tab: folders, search and the case's documents. */
export function CaseDocumentsPanel({ caseUuid, readOnly, total }: { caseUuid: string; readOnly: boolean; total?: number }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [folder, setFolder] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState<'new' | 'rename' | null>(null)
  const q = useDebouncedValue(search)
  const folders = useFolders(caseUuid)
  const mutations = useFolderMutations(caseUuid)
  const query = useDocuments({ case: caseUuid, folder, q, page, sort: 'recent' })
  const data = query.data
  const current = (folders.data ?? []).find((f) => f.uuid === folder)

  const pickFolder = (value: string) => {
    setFolder(value)
    setPage(1)
    setForm(null)
  }

  const activeMutation = form === 'new' ? mutations.create : mutations.rename
  const folderError = fieldErrors(activeMutation.error).name ?? formError(activeMutation.error, t('practice.saveError'), t('auth.networkError'))
  const removeError = formError(mutations.remove.error, t('practice.saveError'), t('auth.networkError'))
  const addLink = `${paths.advocate.newDocument(caseUuid)}${folder && folder !== 'none' ? `&folder=${folder}` : ''}`

  return (
    <div className="flex flex-col gap-4" data-testid="case-documents">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <SearchField
          showLabel
          label={t('documents.search')}
          placeholder={t('documents.searchPlaceholder')}
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          className="lg:w-96"
        />
        {!readOnly ? (
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={addLink} icon={FilePlus2}>
              {t('documents.addPage.upload')}
            </ButtonLink>
            <ButtonLink to={`${addLink}&mode=scan`} variant="secondary" icon={ScanLine}>
              {t('documents.addPage.scan')}
            </ButtonLink>
            <Button variant="secondary" icon={FolderPlus} onClick={() => setForm('new')}>
              {t('documents.folders.new')}
            </Button>
          </div>
        ) : null}
      </div>

      <FolderChips folders={folders.data ?? []} value={folder} onChange={pickFolder} total={total} />

      {form ? (
        <Card>
          <CardBody>
            <FolderForm
              key={form + (current?.uuid ?? '')}
              initial={form === 'rename' ? (current?.name ?? '') : ''}
              pending={activeMutation.isPending}
              error={folderError}
              onCancel={() => setForm(null)}
              onSubmit={(name) =>
                form === 'new'
                  ? mutations.create.mutate(name, {
                      onSuccess: (created) => {
                        setForm(null)
                        pickFolder(created.uuid)
                        toast.show({ title: t('ui.feedback.created'), tone: 'success' })
                      },
                    })
                  : current &&
                    mutations.rename.mutate(
                      { uuid: current.uuid, name },
                      {
                        onSuccess: () => {
                          setForm(null)
                          toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
                        },
                      },
                    )
              }
            />
          </CardBody>
        </Card>
      ) : null}

      {current && !readOnly && !form ? (
        <div className="flex flex-wrap items-center gap-2">
          <IconButton icon={Pencil} label={t('documents.folders.rename', { name: current.name })} onClick={() => setForm('rename')} variant="secondary" />
          {current.documents_count === 0 ? (
            <ConfirmAction
              label={t('documents.folders.delete')}
              question={t('documents.folders.deleteConfirm', { name: current.name })}
              confirmLabel={t('documents.folders.delete')}
              icon={Trash2}
              variant="danger"
              pending={mutations.remove.isPending}
              onConfirm={() =>
                mutations.remove.mutate(current.uuid, {
                  onSuccess: () => {
                    pickFolder('')
                    toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                  },
                })
              }
            />
          ) : (
            <span className="text-xs text-muted">{t('documents.folders.notEmpty')}</span>
          )}
        </div>
      ) : null}
      {removeError ? (
        <Alert tone="danger" role="alert">
          {removeError}
        </Alert>
      ) : null}

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            q || folder ? (
              <EmptyState icon={Search} title={t('documents.noMatchesTitle')} description={t('documents.case.noneHere')} />
            ) : (
              <EmptyState
                icon={FileText}
                title={t('documents.case.emptyTitle')}
                description={t('documents.case.emptyDescription')}
                action={
                  !readOnly ? (
                    <ButtonLink to={addLink} icon={FilePlus2}>
                      {t('documents.add')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            )
          ) : (
            <ul className="divide-y divide-border" aria-label={t('documents.title')}>
              {data.items.map((item) => (
                <li key={item.uuid}>
                  <DocumentRow item={item} to={paths.advocate.document(item.uuid)} showCase={false} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
      {data && data.pagination.last_page > 1 ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}
