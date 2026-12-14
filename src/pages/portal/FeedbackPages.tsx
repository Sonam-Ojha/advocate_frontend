import { ArrowLeft, Lightbulb, MessageSquareReply, Plus, Send } from 'lucide-react'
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
  EmptyState,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  Select,
  Textarea,
  useToast,
} from '@/components/ui'
import { contentError, feedbackStatusTone } from '@/features/admin/content/format'
import { FEEDBACK_CATEGORIES, FEEDBACK_TYPES } from '@/features/admin/content/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { PlainText } from '@/features/content/components'
import { useMyFeedback, useMyFeedbackItem, useSendFeedback } from '@/features/content/queries'
import type { ContentPortal } from '@/features/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/** My feedback and feature requests (Phase 16): what I sent, its status and the team's response. */
function FeedbackListPage({ portal }: { portal: ContentPortal }) {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const query = useMyFeedback(page)
  const p = paths[portal]
  const language = i18n.resolvedLanguage

  return (
    <div className="flex flex-col gap-6" data-testid="feedback-page">
      <PageHeader
        breadcrumbs={[{ label: t('help.title'), to: p.help }]}
        title={t('feedbackCenter.title')}
        description={t('feedbackCenter.description')}
        actions={
          <ButtonLink to={p.newFeedback} icon={Plus}>
            {t('feedbackCenter.new')}
          </ButtonLink>
        }
      />
      {!query.data ? (
        <QueryStates isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Lightbulb}
            title={t('feedbackCenter.emptyTitle')}
            description={t('feedbackCenter.empty')}
            action={
              <ButtonLink to={p.newFeedback} icon={Plus}>
                {t('feedbackCenter.new')}
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border" aria-label={t('feedbackCenter.title')}>
            {query.data.items.map((item) => (
              <li key={item.uuid}>
                <Link to={p.feedbackItem(item.uuid)} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-surface-muted">
                  <div className="min-w-0 basis-full sm:flex-1">
                    <p className="font-medium break-words text-foreground">{item.title}</p>
                    <p className="text-xs text-muted">
                      {t(`feedbackCenter.types.${item.type}`)} · {t(`feedbackCenter.categories.${item.category}`)} · {formatDateTime(item.created_at, language)}
                    </p>
                  </div>
                  {item.admin_response ? (
                    <Badge tone="accent" icon={MessageSquareReply}>
                      {t('feedbackCenter.responded')}
                    </Badge>
                  ) : null}
                  <Badge tone={feedbackStatusTone[item.status]}>{t(`feedbackCenter.statuses.${item.status}`)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-border px-4 py-3 empty:hidden">
            <Pagination
              page={query.data.pagination.page}
              lastPage={query.data.pagination.last_page}
              total={query.data.pagination.total}
              perPage={query.data.pagination.per_page}
              onChange={setPage}
            />
          </div>
        </Card>
      )}
    </div>
  )
}

function NewFeedbackPage({ portal }: { portal: ContentPortal }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [type, setType] = useState('')
  const [category, setCategory] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const send = useSendFeedback()
  const errors = fieldErrors(send.error)
  const failure = contentError(send.error, t)
  const p = paths[portal]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    send.mutate(
      { type, category, title, description },
      {
        onSuccess: ({ item, message }) => {
          toast.show({ title: message ?? t('feedbackCenter.sent'), tone: 'success' })
          navigate(p.feedbackItem(item.uuid), { replace: true })
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t('help.title'), to: p.help },
          { label: t('feedbackCenter.title'), to: p.feedback },
        ]}
        title={t('feedbackCenter.new')}
        description={t('feedbackCenter.newHelp')}
      />
      <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="feedback-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <FormSection title={t('feedbackCenter.details')}>
          <Select label={t('feedbackCenter.type')} value={type} onChange={(e) => setType(e.target.value)} error={errors.type} required>
            <option value="">{t('feedbackCenter.chooseType')}</option>
            {FEEDBACK_TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`feedbackCenter.types.${value}`)}
              </option>
            ))}
          </Select>
          <Select label={t('feedbackCenter.category')} value={category} onChange={(e) => setCategory(e.target.value)} error={errors.category} required>
            <option value="">{t('feedbackCenter.chooseCategory')}</option>
            {FEEDBACK_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(`feedbackCenter.categories.${value}`)}
              </option>
            ))}
          </Select>
          <Input label={t('feedbackCenter.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} error={errors.title} required className="sm:col-span-2" />
          <Textarea
            label={t('feedbackCenter.descriptionLabel')}
            hint={t('feedbackCenter.descriptionHint')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={6}
            maxLength={5000}
            error={errors.description}
            required
            className="sm:col-span-2"
          />
        </FormSection>
        <FormActions>
          <ButtonLink to={p.feedback} variant="secondary">
            {t('ui.cancel')}
          </ButtonLink>
          <Button type="submit" icon={Send} loading={send.isPending} disabled={!type || !category || title.trim().length < 3 || description.trim().length < 3}>
            {t('feedbackCenter.send')}
          </Button>
        </FormActions>
      </form>
    </div>
  )
}

function FeedbackItemPage({ portal }: { portal: ContentPortal }) {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useMyFeedbackItem(uuid)
  const item = query.data
  const p = paths[portal]
  const crumbs = [
    { label: t('help.title'), to: p.help },
    { label: t('feedbackCenter.title'), to: p.feedback },
  ]
  if (!item) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('feedbackCenter.item')} />
        <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={p.feedback} />
      </div>
    )
  }
  const language = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-6" data-testid="feedback-item">
      <PageHeader
        breadcrumbs={crumbs}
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
          <ButtonLink to={p.feedback} variant="ghost" icon={ArrowLeft}>
            {t('feedbackCenter.back')}
          </ButtonLink>
        }
      />
      {item.is_duplicate ? <Alert tone="info">{t('feedbackCenter.duplicate')}</Alert> : null}
      <Card>
        <CardHeader title={t('feedbackCenter.yourMessage')} description={t('feedbackCenter.sentOn', { date: formatDateTime(item.created_at, language) })} />
        <CardBody>
          <PlainText text={item.description} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title={t('feedbackCenter.response')}
          description={item.responded_at ? t('feedbackCenter.respondedOn', { date: formatDateTime(item.responded_at, language) }) : undefined}
        />
        <CardBody>{item.admin_response ? <PlainText text={item.admin_response} /> : <p className="text-sm text-muted">{t('feedbackCenter.noResponse')}</p>}</CardBody>
      </Card>
    </div>
  )
}

export const AdvocateFeedbackPage = () => <FeedbackListPage portal="advocate" />
export const AdvocateNewFeedbackPage = () => <NewFeedbackPage portal="advocate" />
export const AdvocateFeedbackItemPage = () => <FeedbackItemPage portal="advocate" />
