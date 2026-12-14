import { ArrowLeft, Lock, NotebookPen, Send, Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  PageHeader,
  QueryStates,
  Select,
  Textarea,
  useToast,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { adminTicketStatus, contentError, describeTicketEvent, supportPriorityTone, ticketStatusTone } from '@/features/admin/content/format'
import { useAdminTicket, useContentWrite, useSupportAdminOptions } from '@/features/admin/content/queries'
import { SETTABLE_SUPPORT_STATUSES, SUPPORT_PRIORITIES, type AdminTicketDetail } from '@/features/admin/content/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { AttachmentList, PlainText } from '@/features/content/components'
import { formatDateTime } from '@/features/dashboard/format'
import { DetailList } from '@/features/practice/components'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

const attachmentPath = (uuid: string) => `/admin/support/attachments/${uuid}`

/**
 * Super Admin: one support ticket (Phase 16, group C) — the conversation with internal notes (never shown to the requester),
 * reply, note, assignment, priority, status and the history. Actions need `support.edit`.
 */
export function SupportTicketPage() {
  const { uuid = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const query = useAdminTicket(uuid)
  const ticket = query.data
  const crumbs = [{ label: t('adminContent.support.title'), to: paths.admin.support }]
  if (!ticket) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('supportCenter.ticket')} />
        <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.support} />
      </div>
    )
  }
  const language = i18n.resolvedLanguage
  const editable = can('support.edit')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-ticket">
      <PageHeader
        breadcrumbs={crumbs}
        title={ticket.subject}
        meta={
          <>
            <Badge tone="neutral">{ticket.number}</Badge>
            <Badge tone={ticketStatusTone[ticket.status]}>{adminTicketStatus(t, ticket.status)}</Badge>
            <Badge tone={supportPriorityTone[ticket.priority]}>{t(`supportCenter.priorities.${ticket.priority}`)}</Badge>
            <span>{t(`supportCenter.categories.${ticket.category}`)}</span>
          </>
        }
        actions={
          <ButtonLink to={paths.admin.support} variant="ghost" icon={ArrowLeft}>
            {t('adminContent.support.back')}
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          <Card role="region" aria-labelledby="admin-ticket-conversation">
            <CardHeader id="admin-ticket-conversation" title={t('supportCenter.conversation')} />
            <CardBody>
              <ol className="flex flex-col gap-4">
                {ticket.messages.map((message) => (
                  <li
                    key={message.uuid}
                    data-testid={message.internal ? 'internal-note' : 'ticket-message'}
                    className={cn(
                      'rounded-card border p-4',
                      message.internal ? 'border-dashed border-warning/40 bg-warning-soft' : message.author_kind === 'admin' ? 'border-primary/20 bg-primary-soft' : 'border-border bg-surface',
                    )}
                  >
                    <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-semibold text-foreground">
                        {message.author?.name ?? t(message.author_kind === 'admin' ? 'supportCenter.author.support' : 'adminContent.support.requester')}
                      </span>
                      {message.internal ? (
                        <Badge tone="warning" icon={Lock}>
                          {t('adminContent.support.internalNote')}
                        </Badge>
                      ) : message.author_kind === 'admin' ? (
                        <Badge tone="primary">{t('adminContent.support.reply')}</Badge>
                      ) : null}
                      <span>{formatDateTime(message.created_at, language)}</span>
                    </p>
                    <PlainText text={message.body} />
                    <AttachmentList files={message.attachments} pathFor={attachmentPath} />
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
          {editable ? <ReplyAndNote ticket={ticket} /> : null}
          <Card role="region" aria-labelledby="admin-ticket-history">
            <CardHeader id="admin-ticket-history" title={t('adminContent.history')} />
            <CardBody>
              <ol className="flex flex-col gap-3" data-testid="ticket-history">
                {ticket.events.map((event) => (
                  <li key={event.uuid} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                    <span className="min-w-0 basis-full text-foreground sm:flex-1">{describeTicketEvent(event, t)}</span>
                    <span className="text-xs text-muted">
                      {event.actor?.name ?? t(event.actor_kind === 'admin' ? 'supportCenter.author.support' : 'adminContent.support.requester')} ·{' '}
                      {formatDateTime(event.created_at, language)}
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
                  {
                    label: t('adminContent.support.requester'),
                    value: ticket.requester ? `${ticket.requester.name}${ticket.requester.email ? ` · ${ticket.requester.email}` : ''}` : null,
                  },
                  { label: t('adminContent.support.table.assignee'), value: ticket.assignee?.name ?? t('adminContent.support.unassigned') },
                  { label: t('adminContent.support.created'), value: formatDateTime(ticket.created_at, language) },
                  { label: t('adminContent.support.firstResponse'), value: formatDateTime(ticket.first_response_at, language) },
                  { label: t('adminContent.support.resolved'), value: formatDateTime(ticket.resolved_at, language) },
                  {
                    label: t('adminContent.support.rating'),
                    value: ticket.rating ? (
                      <span className="inline-flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1">
                          <Star size={14} aria-hidden className="text-accent-strong" />
                          {t('supportCenter.rating.value', { score: ticket.rating.score })}
                        </span>
                        {ticket.rating.comment ? <span className="text-muted-strong">{ticket.rating.comment}</span> : null}
                      </span>
                    ) : null,
                  },
                ]}
              />
            </CardBody>
          </Card>
          {editable ? <TicketControls ticket={ticket} /> : null}
        </div>
      </div>
    </div>
  )
}

function ReplyAndNote({ ticket }: { ticket: AdminTicketDetail }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [text, setText] = useState('')
  const [waiting, setWaiting] = useState(false)
  const write = useContentWrite<void>(() =>
    mode === 'reply'
      ? { path: `/admin/support/tickets/${ticket.uuid}/replies`, method: 'POST', body: { message: text, waiting_for_user: waiting } }
      : { path: `/admin/support/tickets/${ticket.uuid}/notes`, method: 'POST', body: { note: text } },
  )
  const errors = fieldErrors(write.error)
  const failure = contentError(write.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(undefined, {
      onSuccess: ({ message }) => {
        setText('')
        setWaiting(false)
        toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' })
      },
    })
  }

  return (
    <Card role="region" aria-labelledby="admin-ticket-answer">
      <CardHeader id="admin-ticket-answer" title={t('adminContent.support.answer')} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="admin-reply-form">
          <div role="radiogroup" aria-label={t('adminContent.support.answerKind')} className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={mode === 'reply' ? 'primary' : 'secondary'} role="radio" aria-checked={mode === 'reply'} icon={Send} onClick={() => setMode('reply')}>
              {t('adminContent.support.reply')}
            </Button>
            <Button type="button" size="sm" variant={mode === 'note' ? 'primary' : 'secondary'} role="radio" aria-checked={mode === 'note'} icon={NotebookPen} onClick={() => setMode('note')}>
              {t('adminContent.support.internalNote')}
            </Button>
          </div>
          {mode === 'note' ? <Alert tone="warning">{t('adminContent.support.noteHelp')}</Alert> : null}
          {failure && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <Textarea
            label={mode === 'reply' ? t('adminContent.support.replyLabel') : t('adminContent.support.noteLabel')}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            maxLength={5000}
            error={errors.message ?? errors.note}
            required
          />
          {mode === 'reply' ? <Checkbox label={t('adminContent.support.waitingForUser')} checked={waiting} onChange={(e) => setWaiting(e.target.checked)} /> : null}
          <div className="flex justify-end">
            <Button type="submit" icon={mode === 'reply' ? Send : NotebookPen} loading={write.isPending} disabled={text.trim() === ''}>
              {mode === 'reply' ? t('adminContent.support.sendReply') : t('adminContent.support.addNote')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

/** Assignment, priority and status: each saved on its own (one audit entry per change). */
function TicketControls({ ticket }: { ticket: AdminTicketDetail }) {
  const { t } = useTranslation()
  const toast = useToast()
  const options = useSupportAdminOptions()
  const [assignee, setAssignee] = useState(ticket.assignee?.uuid ?? '')
  const [priority, setPriority] = useState<string>(ticket.priority)
  const settable = (SETTABLE_SUPPORT_STATUSES as readonly string[]).includes(ticket.status)
  const [status, setStatus] = useState<string>(settable ? ticket.status : '')
  const [reason, setReason] = useState('')
  const write = useContentWrite<'assign' | 'priority' | 'status'>((kind) => {
    const base = `/admin/support/tickets/${ticket.uuid}`
    if (kind === 'assign') return { path: `${base}/assign`, method: 'POST', body: { assignee: assignee || null } }
    if (kind === 'priority') return { path: `${base}/priority`, method: 'PATCH', body: { priority } }
    return { path: `${base}/status`, method: 'POST', body: { status, reason: reason.trim() || null } }
  })
  const errors = fieldErrors(write.error)
  const failure = contentError(write.error, t)
  const run = (kind: 'assign' | 'priority' | 'status') =>
    write.mutate(kind, {
      onSuccess: ({ message }) => {
        if (kind === 'status') setReason('')
        toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' })
      },
    })
  const assignees = options.data?.assignees ?? (ticket.assignee ? [ticket.assignee] : [])

  return (
    <Card role="region" aria-labelledby="admin-ticket-manage">
      <CardHeader id="admin-ticket-manage" title={t('adminContent.support.manage')} />
      <CardBody className="flex flex-col gap-5">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <div className="flex flex-col gap-2">
          <Select label={t('adminContent.support.assignTo')} value={assignee} onChange={(e) => setAssignee(e.target.value)} error={errors.assignee}>
            <option value="">{t('adminContent.support.unassigned')}</option>
            {assignees.map((admin) => (
              <option key={admin.uuid} value={admin.uuid}>
                {admin.name}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="secondary" className="self-end" disabled={assignee === (ticket.assignee?.uuid ?? '')} loading={write.isPending && write.variables === 'assign'} onClick={() => run('assign')}>
            {t('adminContent.support.saveAssignment')}
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <Select label={t('adminContent.support.table.priority')} value={priority} onChange={(e) => setPriority(e.target.value)} error={errors.priority}>
            {SUPPORT_PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {t(`supportCenter.priorities.${value}`)}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="secondary" className="self-end" disabled={priority === ticket.priority} loading={write.isPending && write.variables === 'priority'} onClick={() => run('priority')}>
            {t('adminContent.support.savePriority')}
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <Select label={t('adminContent.support.table.status')} value={status} onChange={(e) => setStatus(e.target.value)} error={errors.status}>
            {!settable ? <option value="">{adminTicketStatus(t, ticket.status)}</option> : null}
            {SETTABLE_SUPPORT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {adminTicketStatus(t, value)}
              </option>
            ))}
          </Select>
          <Textarea label={t('adminContent.reasonOptional')} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={1000} error={errors.reason} />
          <Button size="sm" variant="secondary" className="self-end" disabled={!status || status === ticket.status} loading={write.isPending && write.variables === 'status'} onClick={() => run('status')}>
            {t('adminContent.support.saveStatus')}
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}
