import { Eye, Lock, MessageSquare, Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Pagination, SegmentedControl, Textarea, useToast } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from './components'
import { useCaseNotes, useNoteMutations } from './queries'
import type { CaseNote, NoteVisibility } from './types'

export function VisibilityBadge({ visibility }: { visibility: NoteVisibility }) {
  const { t } = useTranslation()
  return visibility === 'client' ? (
    <Badge tone="accent" icon={Eye}>
      {t('practice.notes.visibleToClient')}
    </Badge>
  ) : (
    <Badge icon={Lock}>{t('practice.notes.private')}</Badge>
  )
}

/** Case notes: write private or client-visible notes; authors edit or delete their own. */
export function NotesPanel({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const notes = useCaseNotes(caseUuid, page)
  const { create, update, remove } = useNoteMutations(caseUuid)
  const toast = useToast()
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState<NoteVisibility>('private')
  const [editing, setEditing] = useState<string | null>(null)
  const errors = fieldErrors(create.error)
  const message = formError(create.error ?? update.error ?? remove.error, t('practice.saveError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    create.mutate(
      { body, visibility },
      {
        onSuccess: () => {
          setBody('')
          toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {!readOnly ? (
        <Card>
          <CardHeader title={t('practice.notes.add')} description={t('practice.notes.hint')} />
          <CardBody>
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <Textarea label={t('practice.notes.body')} value={body} onChange={(e) => setBody(e.target.value)} error={errors.body} rows={4} />
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <SegmentedControl
                  label={t('practice.notes.visibility')}
                  value={visibility}
                  onChange={setVisibility}
                  className="sm:w-80"
                  options={[
                    { value: 'private', label: t('practice.notes.private'), icon: Lock },
                    { value: 'client', label: t('practice.notes.visibleToClient'), icon: Eye },
                  ]}
                />
                <Button type="submit" loading={create.isPending} disabled={body.trim() === ''}>
                  {t('practice.notes.save')}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      ) : null}

      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      <QueryState isPending={notes.isPending} isError={notes.isError} error={notes.error} onRetry={() => void notes.refetch()} />
      {notes.data ? (
        notes.data.items.length === 0 ? (
          <Card>
            <EmptyState icon={MessageSquare} title={t('practice.notes.emptyTitle')} description={t('practice.notes.empty')} as="h3" />
          </Card>
        ) : (
          <ul className="flex flex-col gap-3" aria-label={t('practice.notes.title')}>
            {notes.data.items.map((note) => (
              <li key={note.uuid}>
                {editing === note.uuid ? (
                  <NoteEditor
                    note={note}
                    pending={update.isPending}
                    onCancel={() => setEditing(null)}
                    onSave={(input) =>
                      update.mutate(
                        { uuid: note.uuid, ...input },
                        {
                          onSuccess: () => {
                            setEditing(null)
                            toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
                          },
                        },
                      )
                    }
                  />
                ) : (
                  <Card className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted">
                        {note.author?.name} · {formatDateTime(note.created_at, i18n.resolvedLanguage)}
                      </p>
                      <VisibilityBadge visibility={note.visibility} />
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-line text-foreground">{note.body}</p>
                    {note.can_edit && !readOnly ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(note.uuid)}>
                          {t('practice.edit')}
                        </Button>
                        <ConfirmAction
                          label={t('practice.delete')}
                          question={t('practice.notes.deleteConfirm')}
                          confirmLabel={t('practice.delete')}
                          icon={Trash2}
                          variant="danger"
                          pending={remove.isPending}
                          onConfirm={() => remove.mutate(note.uuid, { onSuccess: () => toast.show({ title: t('ui.feedback.deleted'), tone: 'success' }) })}
                        />
                      </div>
                    ) : null}
                  </Card>
                )}
              </li>
            ))}
          </ul>
        )
      ) : null}
      {notes.data ? (
        <Pagination
          page={notes.data.pagination.page}
          lastPage={notes.data.pagination.last_page}
          total={notes.data.pagination.total}
          perPage={notes.data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}

function NoteEditor({
  note,
  pending,
  onCancel,
  onSave,
}: {
  note: CaseNote
  pending: boolean
  onCancel: () => void
  onSave: (input: { body: string; visibility: NoteVisibility }) => void
}) {
  const { t } = useTranslation()
  const [body, setBody] = useState(note.body)
  const [visibility, setVisibility] = useState(note.visibility)
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <Textarea label={t('practice.notes.body')} value={body} onChange={(e) => setBody(e.target.value)} rows={4} />
      <SegmentedControl
        label={t('practice.notes.visibility')}
        value={visibility}
        onChange={setVisibility}
        className="sm:w-80"
        options={[
          { value: 'private', label: t('practice.notes.private'), icon: Lock },
          { value: 'client', label: t('practice.notes.visibleToClient'), icon: Eye },
        ]}
      />
      <div className="flex gap-2">
        <Button size="sm" loading={pending} disabled={body.trim() === ''} onClick={() => onSave({ body, visibility })}>
          {t('practice.saveChanges')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t('practice.cancel')}
        </Button>
      </div>
    </Card>
  )
}
