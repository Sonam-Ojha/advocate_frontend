import { ArrowLeft, LifeBuoy, Plus, RotateCcw, Send, Star } from 'lucide-react'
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
  FileUpload,
  FilterBar,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  Pagination,
  QueryStates,
  SegmentedControl,
  Select,
  Textarea,
  filesAreValid,
  useToast,
} from '@/components/ui'
import { contentError, ticketStatusTone } from '@/features/admin/content/format'
import { SUPPORT_CATEGORIES, SUPPORT_STATUSES } from '@/features/admin/content/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { AttachmentList, PlainText } from '@/features/content/components'
import { ticketForm, useMyTicket, useMyTickets, useSupportOptions, useSupportWrite } from '@/features/content/queries'
import type { ContentPortal, SupportOptions, UserTicketDetail } from '@/features/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

const attachmentPath = (uuid: string) => `/support/attachments/${uuid}`

/** Too many files, or one that fails the server's limits: the form is not sent. */
function filesProblem(files: File[], options: SupportOptions | undefined, t: Parameters<typeof filesAreValid>[2]): string | null {
  if (!options) return null
  if (files.length > options.max_files) return t('supportCenter.tooManyFiles', { count: options.max_files })
  return filesAreValid(files, { allowed: options.file_types, maxMb: options.max_upload_mb }, t) ? null : t('supportCenter.fixFiles')
}

/** My support tickets (Phase 16): newest activity first, filter by status. */
function SupportListPage({ portal }: { portal: ContentPortal }) {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const query = useMyTickets({ status, page })
  const p = paths[portal]
  const language = i18n.resolvedLanguage

  return (
    <div className="flex flex-col gap-6" data-testid="support-page">
      <PageHeader
        breadcrumbs={[{ label: t('help.title'), to: p.help }]}
        title={t('supportCenter.title')}
        description={t('supportCenter.description')}
        actions={
          <ButtonLink to={p.newSupportTicket} icon={Plus}>
            {t('supportCenter.newTicket')}
          </ButtonLink>
        }
      />
      <FilterBar label={t('supportCenter.filters')}>
        <Select
          label={t('supportCenter.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('supportCenter.anyStatus')}</option>
          {SUPPORT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`supportCenter.statuses.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={LifeBuoy}
            title={t(status ? 'supportCenter.noMatch' : 'supportCenter.emptyTitle')}
            description={status ? undefined : t('supportCenter.empty')}
            action={
              status ? undefined : (
                <ButtonLink to={p.newSupportTicket} icon={Plus}>
                  {t('supportCenter.newTicket')}
                </ButtonLink>
              )
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border" aria-label={t('supportCenter.title')}>
            {query.data.items.map((ticket) => (
              <li key={ticket.uuid}>
                <Link to={p.supportTicket(ticket.uuid)} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-surface-muted">
                  <div className="min-w-0 basis-full sm:flex-1">
                    <p className="font-medium break-words text-foreground">{ticket.subject}</p>
                    <p className="text-xs text-muted">
                      {ticket.number} · {t(`supportCenter.categories.${ticket.category}`)} ·{' '}
                      {t('supportCenter.lastActivity', { date: formatDateTime(ticket.last_activity_at ?? ticket.created_at, language) })}
                    </p>
                  </div>
                  <Badge tone={ticketStatusTone[ticket.status]}>{t(`supportCenter.statuses.${ticket.status}`)}</Badge>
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

/** A new support ticket: category, subject, message and up to N image / PDF files (the server's limits). */
function NewTicketPage({ portal }: { portal: ContentPortal }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const options = useSupportOptions()
  const [category, setCategory] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const create = useSupportWrite(() => ({ path: '/support/tickets', body: ticketForm({ category, subject, message }, files) }))
  const errors = fieldErrors(create.error)
  const failure = contentError(create.error, t)
  const p = paths[portal]
  const problem = filesProblem(files, options.data, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    create.mutate(undefined, {
      onSuccess: ({ ticket, message: text }) => {
        toast.show({ title: text ?? t('supportCenter.created'), tone: 'success' })
        navigate(p.supportTicket(ticket.uuid), { replace: true })
      },
    })
  }

  const categories = options.data?.categories ?? SUPPORT_CATEGORIES
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t('help.title'), to: p.help },
          { label: t('supportCenter.title'), to: p.support },
        ]}
        title={t('supportCenter.newTicket')}
        description={t('supportCenter.newTicketHelp')}
      />
      <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="new-ticket-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <FormSection title={t('supportCenter.request')} columns={1}>
          <Select label={t('supportCenter.category')} value={category} onChange={(e) => setCategory(e.target.value)} error={errors.category} required>
            <option value="">{t('supportCenter.chooseCategory')}</option>
            {categories.map((value) => (
              <option key={value} value={value}>
                {t(`supportCenter.categories.${value}`)}
              </option>
            ))}
          </Select>
          <Input label={t('supportCenter.subject')} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} error={errors.subject} required />
          <Textarea
            label={t('supportCenter.message')}
            hint={t('supportCenter.messageHint')}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            maxLength={5000}
            error={errors.message}
            required
          />
        </FormSection>
        {options.data ? (
          <FormSection title={t('supportCenter.attachments')} description={t('supportCenter.attachmentsHelp', { count: options.data.max_files })} columns={1}>
            <FileUpload
              label={t('supportCenter.attach')}
              files={files}
              onChange={setFiles}
              allowed={options.data.file_types}
              maxMb={options.data.max_upload_mb}
            />
            {problem ? <p className="text-xs font-medium text-danger-strong">{problem}</p> : null}
            {errors.files || errors['files.0'] ? <p className="text-xs font-medium text-danger-strong">{errors.files ?? errors['files.0']}</p> : null}
          </FormSection>
        ) : null}
        <FormActions>
          <ButtonLink to={p.support} variant="secondary">
            {t('ui.cancel')}
          </ButtonLink>
          <Button
            type="submit"
            icon={Send}
            loading={create.isPending}
            disabled={!category || subject.trim().length < 3 || message.trim().length < 3 || problem !== null}
          >
            {t('supportCenter.send')}
          </Button>
        </FormActions>
      </form>
    </div>
  )
}

/** One of my tickets: the conversation with support, reply, reopen within the allowed days, rate once. */
function TicketPage({ portal }: { portal: ContentPortal }) {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const query = useMyTicket(uuid)
  const ticket = query.data
  const p = paths[portal]
  const crumbs = [
    { label: t('help.title'), to: p.help },
    { label: t('supportCenter.title'), to: p.support },
  ]
  if (!ticket) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('supportCenter.ticket')} />
        <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={p.support} />
      </div>
    )
  }
  const language = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-6" data-testid="ticket-page">
      <PageHeader
        breadcrumbs={crumbs}
        title={ticket.subject}
        meta={
          <>
            <Badge tone="neutral">{ticket.number}</Badge>
            <Badge tone={ticketStatusTone[ticket.status]}>{t(`supportCenter.statuses.${ticket.status}`)}</Badge>
            <span>{t(`supportCenter.categories.${ticket.category}`)}</span>
          </>
        }
        actions={
          <ButtonLink to={p.support} variant="ghost" icon={ArrowLeft}>
            {t('supportCenter.back')}
          </ButtonLink>
        }
      />
      <Card role="region" aria-labelledby="ticket-conversation">
        <CardHeader id="ticket-conversation" title={t('supportCenter.conversation')} />
        <CardBody>
          <ol className="flex flex-col gap-4">
            {ticket.messages.map((message) => (
              <li
                key={message.uuid}
                className={cn('rounded-card border p-4', message.author === 'support' ? 'border-primary/20 bg-primary-soft' : 'border-border bg-surface')}
                data-testid="ticket-message"
              >
                <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="font-semibold text-foreground">{t(`supportCenter.author.${message.author}`)}</span>
                  <span>{formatDateTime(message.created_at, language)}</span>
                </p>
                <PlainText text={message.body} />
                <AttachmentList files={message.attachments} pathFor={attachmentPath} />
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>
      {ticket.can_reply ? <ReplyForm ticket={ticket} /> : <FinishedTicket ticket={ticket} portal={portal} />}
      {ticket.rating ? (
        <Card>
          <CardHeader title={t('supportCenter.rating.yours')} />
          <CardBody className="flex flex-col gap-2">
            <p className="flex items-center gap-1 text-sm font-medium text-foreground">
              <Star size={16} aria-hidden className="text-accent-strong" />
              {t('supportCenter.rating.value', { score: ticket.rating.score })}
            </p>
            {ticket.rating.comment ? <PlainText text={ticket.rating.comment} /> : null}
          </CardBody>
        </Card>
      ) : ticket.can_rate ? (
        <RatingForm ticket={ticket} />
      ) : null}
    </div>
  )
}

function ReplyForm({ ticket }: { ticket: UserTicketDetail }) {
  const { t } = useTranslation()
  const toast = useToast()
  const options = useSupportOptions()
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const reply = useSupportWrite(() => ({ path: `/support/tickets/${ticket.uuid}/replies`, body: ticketForm({ message }, files) }))
  const errors = fieldErrors(reply.error)
  const failure = contentError(reply.error, t)
  const problem = filesProblem(files, options.data, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    reply.mutate(undefined, {
      onSuccess: ({ message: text }) => {
        setMessage('')
        setFiles([])
        toast.show({ title: text ?? t('supportCenter.replied'), tone: 'success' })
      },
    })
  }

  return (
    <Card role="region" aria-labelledby="ticket-reply">
      <CardHeader id="ticket-reply" title={t('supportCenter.reply')} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="ticket-reply-form">
          {failure && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <Textarea label={t('supportCenter.message')} value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={5000} error={errors.message} required />
          {options.data ? (
            <FileUpload label={t('supportCenter.attach')} files={files} onChange={setFiles} allowed={options.data.file_types} maxMb={options.data.max_upload_mb} />
          ) : null}
          {problem ? <p className="text-xs font-medium text-danger-strong">{problem}</p> : null}
          <div className="flex justify-end">
            <Button type="submit" icon={Send} loading={reply.isPending} disabled={message.trim() === '' || problem !== null}>
              {t('supportCenter.sendReply')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

/** A resolved or closed ticket: reopen while the server allows it, otherwise point to a new ticket. */
function FinishedTicket({ ticket, portal }: { ticket: UserTicketDetail; portal: ContentPortal }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const reopen = useSupportWrite(() => ({ path: `/support/tickets/${ticket.uuid}/reopen`, body: { message: message.trim() || null } }))
  const failure = contentError(reopen.error, t)

  return (
    <Card role="region" aria-labelledby="ticket-finished">
      <CardHeader
        id="ticket-finished"
        title={t('supportCenter.finishedTitle')}
        description={
          ticket.can_reopen && ticket.reopen_until
            ? t('supportCenter.reopenUntil', { date: formatDateTime(ticket.reopen_until, i18n.resolvedLanguage) })
            : t('supportCenter.reopenClosed')
        }
      />
      <CardBody className="flex flex-col gap-4">
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {ticket.can_reopen ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              reopen.mutate(undefined, { onSuccess: ({ message: text }) => toast.show({ title: text ?? t('supportCenter.reopened'), tone: 'success' }) })
            }}
            className="flex flex-col gap-4"
          >
            <Textarea label={t('supportCenter.reopenMessage')} value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={5000} />
            <div className="flex justify-end">
              <Button type="submit" variant="secondary" icon={RotateCcw} loading={reopen.isPending}>
                {t('supportCenter.reopen')}
              </Button>
            </div>
          </form>
        ) : (
          <div>
            <ButtonLink to={paths[portal].newSupportTicket} variant="secondary" icon={Plus}>
              {t('supportCenter.newTicket')}
            </ButtonLink>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

const SCORES = ['1', '2', '3', '4', '5'] as const

function RatingForm({ ticket }: { ticket: UserTicketDetail }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [score, setScore] = useState<(typeof SCORES)[number]>('5')
  const [comment, setComment] = useState('')
  const rate = useSupportWrite(() => ({ path: `/support/tickets/${ticket.uuid}/rating`, body: { score: Number(score), comment: comment.trim() || null } }))
  const failure = contentError(rate.error, t)

  return (
    <Card role="region" aria-labelledby="ticket-rate">
      <CardHeader id="ticket-rate" title={t('supportCenter.rating.title')} description={t('supportCenter.rating.description')} />
      <CardBody>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            rate.mutate(undefined, { onSuccess: ({ message: text }) => toast.show({ title: text ?? t('supportCenter.rating.thanks'), tone: 'success' }) })
          }}
          className="flex flex-col gap-4"
          data-testid="ticket-rating-form"
        >
          {failure ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <SegmentedControl
            label={t('supportCenter.rating.score')}
            value={score}
            onChange={setScore}
            options={SCORES.map((value) => ({ value, label: t('supportCenter.rating.option', { score: value }) }))}
          />
          <Textarea label={t('supportCenter.rating.comment')} value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} />
          <div className="flex justify-end">
            <Button type="submit" icon={Star} loading={rate.isPending}>
              {t('supportCenter.rating.submit')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

export const AdvocateSupportPage = () => <SupportListPage portal="advocate" />
export const AdvocateNewTicketPage = () => <NewTicketPage portal="advocate" />
export const AdvocateTicketPage = () => <TicketPage portal="advocate" />
