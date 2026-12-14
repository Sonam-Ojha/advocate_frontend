import { ArrowLeft, Copy, Link2Off, Save, Vote } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  Dialog,
  FormActions,
  FormSection,
  PageHeader,
  QueryStates,
  SearchField,
  Select,
  Textarea,
  useToast,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import type { AdminFeatureRequest } from '@/features/admin/control/types'
import { contentError, describeFeedbackEvent, feedbackStatusTone } from '@/features/admin/content/format'
import { useAdminFeedbackItem, useAdminFeedbackList, useContentWrite } from '@/features/admin/content/queries'
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES, SUPPORT_PRIORITIES, type AdminFeedbackItem } from '@/features/admin/content/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { PlainText } from '@/features/content/components'
import { formatDateTime } from '@/features/dashboard/format'
import { DetailList } from '@/features/practice/components'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/**
 * Super Admin: one feedback item (Phase 16, group C) — status, priority, category, the response the requester sees, the
 * internal note they never see, duplicate linking and the history.
 */
export function FeedbackItemPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const query = useAdminFeedbackItem(uuid)
  const crumbs = [{ label: t('adminContent.feedback.title'), to: paths.admin.feedback }]
  if (!query.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('feedbackCenter.item')} />
        <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.feedback} />
      </div>
    )
  }
  return <FeedbackDetail key={query.data.updated_at ?? query.data.uuid} item={query.data} />
}

function FeedbackDetail({ item }: { item: AdminFeedbackItem }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const editable = can('feedback.edit')
  const [status, setStatus] = useState<string>(item.status)
  const [priority, setPriority] = useState<string>(item.priority)
  const [category, setCategory] = useState<string>(item.category)
  const [response, setResponse] = useState(item.admin_response ?? '')
  const [note, setNote] = useState(item.internal_note ?? '')
  const [picking, setPicking] = useState(false)
  const language = i18n.resolvedLanguage

  const changes: Record<string, string | null> = {}
  if (status !== item.status) changes.status = status
  if (priority !== item.priority) changes.priority = priority
  if (category !== item.category) changes.category = category
  if (response.trim() !== (item.admin_response ?? '')) changes.admin_response = response.trim() || null
  if (note.trim() !== (item.internal_note ?? '')) changes.internal_note = note.trim() || null
  const dirty = Object.keys(changes).length > 0

  const update = useContentWrite<void>(() => ({ path: `/admin/feedback/${item.uuid}`, method: 'PATCH', body: changes }))
  const unlink = useContentWrite<void>(() => ({ path: `/admin/feedback/${item.uuid}/duplicate`, method: 'POST', body: { duplicate_of: null } }))
  const errors = fieldErrors(update.error)
  const failure = contentError(update.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate(undefined, { onSuccess: ({ message }) => toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' }) })
  }

  return (
    <div className="flex flex-col gap-6" data-testid="admin-feedback-item">
      <PageHeader
        breadcrumbs={[{ label: t('adminContent.feedback.title'), to: paths.admin.feedback }]}
        title={item.title}
        meta={
          <>
            <Badge tone={feedbackStatusTone[item.status]}>{t(`feedbackCenter.statuses.${item.status}`)}</Badge>
            <span>
              {t(`feedbackCenter.types.${item.type}`)} · {t(`feedbackCenter.categories.${item.category}`)}
            </span>
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {can('feature_board.edit') ? <PromoteButton uuid={item.uuid} /> : null}
            <ButtonLink to={paths.admin.feedback} variant="ghost" icon={ArrowLeft}>
              {t('adminContent.feedback.back')}
            </ButtonLink>
          </div>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          <Card>
            <CardHeader title={t('adminContent.feedback.message')} description={t('feedbackCenter.sentOn', { date: formatDateTime(item.created_at, language) })} />
            <CardBody>
              <PlainText text={item.description} />
            </CardBody>
          </Card>
          <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="feedback-admin-form">
            {failure && Object.keys(errors).length === 0 ? (
              <Alert tone="danger" role="alert">
                {failure}
              </Alert>
            ) : null}
            <fieldset disabled={!editable} className="flex min-w-0 flex-col gap-6">
              <FormSection title={t('adminContent.feedback.triage')} columns={3}>
                <Select label={t('adminContent.support.table.status')} value={status} onChange={(e) => setStatus(e.target.value)} error={errors.status}>
                  {FEEDBACK_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {t(`feedbackCenter.statuses.${value}`)}
                    </option>
                  ))}
                </Select>
                <Select label={t('adminContent.support.table.priority')} value={priority} onChange={(e) => setPriority(e.target.value)} error={errors.priority}>
                  {SUPPORT_PRIORITIES.map((value) => (
                    <option key={value} value={value}>
                      {t(`supportCenter.priorities.${value}`)}
                    </option>
                  ))}
                </Select>
                <Select label={t('feedbackCenter.category')} value={category} onChange={(e) => setCategory(e.target.value)} error={errors.category}>
                  {FEEDBACK_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {t(`feedbackCenter.categories.${value}`)}
                    </option>
                  ))}
                </Select>
              </FormSection>
              <FormSection title={t('adminContent.feedback.responseTitle')} description={t('adminContent.feedback.responseHelp')} columns={1}>
                <Textarea label={t('adminContent.feedback.response')} value={response} onChange={(e) => setResponse(e.target.value)} rows={4} maxLength={5000} error={errors.admin_response} />
              </FormSection>
              <FormSection title={t('adminContent.feedback.noteTitle')} description={t('adminContent.feedback.noteHelp')} columns={1}>
                <Textarea label={t('adminContent.feedback.note')} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={5000} error={errors.internal_note} />
              </FormSection>
            </fieldset>
            {editable ? (
              <FormActions>
                <Button type="submit" icon={Save} loading={update.isPending} disabled={!dirty}>
                  {t('adminContent.save')}
                </Button>
              </FormActions>
            ) : null}
          </form>
          <Card role="region" aria-labelledby="feedback-history">
            <CardHeader id="feedback-history" title={t('adminContent.history')} />
            <CardBody>
              <ol className="flex flex-col gap-3" data-testid="feedback-history">
                {(item.events ?? []).map((event) => (
                  <li key={event.uuid} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                    <span className="min-w-0 basis-full text-foreground sm:flex-1">{describeFeedbackEvent(event, t)}</span>
                    <span className="text-xs text-muted">
                      {event.actor?.name ?? '—'} · {formatDateTime(event.created_at, language)}
                    </span>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title={t('adminContent.support.details')} />
            <CardBody>
              <DetailList
                className="sm:grid-cols-1"
                items={[
                  { label: t('adminContent.support.requester'), value: item.requester ? `${item.requester.name}${item.requester.email ? ` · ${item.requester.email}` : ''}` : null },
                  { label: t('adminContent.feedback.statusChanged'), value: formatDateTime(item.status_changed_at, language) },
                  { label: t('adminContent.feedback.respondedAt'), value: formatDateTime(item.responded_at, language) },
                ]}
              />
            </CardBody>
          </Card>
          <Card role="region" aria-labelledby="feedback-duplicates">
            <CardHeader id="feedback-duplicates" title={t('adminContent.feedback.duplicates')} />
            <CardBody className="flex flex-col gap-3">
              {item.duplicate_of ? (
                <p className="text-sm text-foreground">
                  {t('adminContent.feedback.isDuplicateOf')}{' '}
                  <Link to={paths.admin.feedbackItem(item.duplicate_of.uuid)} className="font-medium text-primary hover:underline">
                    {item.duplicate_of.title}
                  </Link>
                </p>
              ) : (
                <p className="text-sm text-muted">{t('adminContent.feedback.notDuplicate')}</p>
              )}
              {item.duplicates_count > 0 ? <p className="text-sm text-muted-strong">{t('adminContent.feedback.duplicatesCount', { count: item.duplicates_count })}</p> : null}
              {editable ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={Copy} onClick={() => setPicking(true)}>
                    {t('adminContent.feedback.markDuplicate')}
                  </Button>
                  {item.duplicate_of ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Link2Off}
                      loading={unlink.isPending}
                      onClick={() =>
                        unlink.mutate(undefined, {
                          onSuccess: ({ message }) => toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' }),
                          onError: (error) => toast.show({ title: contentError(error, t) ?? '', tone: 'danger' }),
                        })
                      }
                    >
                      {t('adminContent.feedback.clearDuplicate')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </CardBody>
          </Card>
        </div>
      </div>
      {picking ? <DuplicatePicker item={item} onClose={() => setPicking(false)} /> : null}
    </div>
  )
}

/** Choose the item this one repeats (searches the other feedback items; the server links to the root item). */
function DuplicatePicker({ item, onClose }: { item: AdminFeedbackItem; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search.trim())
  const list = useAdminFeedbackList({ search: q, duplicates: 'exclude' }, q.length >= 2)
  const mark = useContentWrite<string>((target) => ({ path: `/admin/feedback/${item.uuid}/duplicate`, method: 'POST', body: { duplicate_of: target } }))
  const errors = fieldErrors(mark.error)
  const failure = contentError(mark.error, t)
  const candidates = (list.data?.items ?? []).filter((candidate) => candidate.uuid !== item.uuid)

  return (
    <Dialog open title={t('adminContent.feedback.markDuplicate')} description={t('adminContent.feedback.pickHelp')} closeLabel={t('ui.close')} onClose={onClose} size="lg">
      <div className="flex flex-col gap-4" data-testid="duplicate-picker">
        {errors.duplicate_of || failure ? (
          <Alert tone="danger" role="alert">
            {errors.duplicate_of ?? failure}
          </Alert>
        ) : null}
        <SearchField label={t('adminContent.feedback.search')} showLabel value={search} onChange={setSearch} />
        {q.length < 2 ? (
          <p className="text-sm text-muted">{t('adminContent.feedback.typeToSearch')}</p>
        ) : !list.data ? (
          <QueryStates inline isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
        ) : candidates.length === 0 ? (
          <p className="text-sm text-muted">{t('adminContent.noMatch')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-card border border-border">
            {candidates.map((candidate) => (
              <li key={candidate.uuid} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 basis-full sm:flex-1">
                  <p className="font-medium break-words text-foreground">{candidate.title}</p>
                  <p className="text-xs text-muted">{t(`feedbackCenter.statuses.${candidate.status}`)}</p>
                </div>
                <Button
                  size="sm"
                  loading={mark.isPending && mark.variables === candidate.uuid}
                  onClick={() =>
                    mark.mutate(candidate.uuid, {
                      onSuccess: ({ message }) => {
                        toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' })
                        onClose()
                      },
                    })
                  }
                >
                  {t('adminContent.feedback.choose')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}

/** Phase 18 (D7): a feedback item becomes a feature board item people can vote on (the feedback stays as it is). */
function PromoteButton({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const promote = useControlWrite<void, AdminFeatureRequest>(() => ({ path: `/admin/feedback/${uuid}/promote`, method: 'POST', body: {} }))
  return (
    <>
      <Button variant="secondary" icon={Vote} onClick={() => setOpen(true)}>
        {t('adminControl.promote.action')}
      </Button>
      <ConfirmDialog
        open={open}
        title={t('adminControl.promote.title')}
        description={t('adminControl.promote.help')}
        confirmLabel={t('adminControl.promote.confirm')}
        loading={promote.isPending}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          promote.mutate(undefined, {
            onSuccess: ({ data }) => {
              setOpen(false)
              toast.show({ title: t('adminControl.promote.done'), tone: 'success' })
              void navigate(paths.admin.featureRequest(data.uuid))
            },
            onError: () => toast.show({ title: t('auth.genericError'), tone: 'danger' }),
          })
        }
      />
    </>
  )
}
