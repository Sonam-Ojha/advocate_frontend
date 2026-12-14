import { CalendarPlus, Eye, History, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, Input, Pagination, Textarea } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { cn } from '@/lib/cn'
import { QueryState } from './components'
import { describeActivity, formatDate, todayIso } from './format'
import { useAddTimelineEvent, useCaseTimeline } from './queries'
import type { CaseActivity } from './types'

/** Vertical list of timeline entries (shared by the advocate and client views). */
export function TimelineList({ items, showVisibility }: { items: CaseActivity[]; showVisibility: boolean }) {
  const { t, i18n } = useTranslation()
  return (
    <ol className="relative flex flex-col gap-5 border-l border-border pl-6" aria-label={t('practice.timeline.title')}>
      {items.map((item) => {
        const event = item.type === 'event'
        return (
          <li key={item.uuid} className="relative" data-testid="timeline-item">
            <span
              aria-hidden
              className={cn(
                'absolute top-1 -left-[31px] size-3.5 rounded-full border-2 border-surface',
                event ? 'bg-primary' : 'bg-border',
              )}
            />
            <p className={cn('text-sm text-foreground', event && 'font-semibold')}>{describeActivity(item, t, i18n.resolvedLanguage)}</p>
            {item.description ? <p className="mt-1 text-sm whitespace-pre-line text-muted">{item.description}</p> : null}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>
                {event ? formatDate(item.occurred_at, i18n.resolvedLanguage) : formatDateTime(item.occurred_at, i18n.resolvedLanguage)}
              </span>
              {item.actor ? <span>· {item.actor.name}</span> : null}
              {showVisibility ? (
                item.client_visible ? (
                  <Badge tone="accent" icon={Eye}>
                    {t('practice.notes.visibleToClient')}
                  </Badge>
                ) : (
                  <Badge icon={Lock}>{t('practice.timeline.advocateOnly')}</Badge>
                )
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** Advocate: timeline and activity history, plus adding events. */
export function TimelinePanel({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const timeline = useCaseTimeline(caseUuid, page)
  const add = useAddTimelineEvent(caseUuid)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState(todayIso())
  const [clientVisible, setClientVisible] = useState(false)
  const errors = fieldErrors(add.error)
  const message = formError(add.error, t('practice.saveError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    add.mutate(
      { title: title.trim(), description: description.trim() || null, occurred_on: date, client_visible: clientVisible },
      {
        onSuccess: () => {
          setTitle('')
          setDescription('')
          setClientVisible(false)
          setOpen(false)
          setPage(1)
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {!readOnly ? (
        open ? (
          <Card>
            <CardHeader title={t('practice.timeline.addEvent')} description={t('practice.timeline.addHint')} />
            <CardBody>
              <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                {message ? (
                  <Alert tone="danger" role="alert" className="sm:col-span-2">
                    {message}
                  </Alert>
                ) : null}
                <Input label={t('practice.timeline.eventTitle')} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
                <Input label={t('practice.timeline.eventDate')} type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.occurred_on} />
                <Textarea
                  label={t('practice.timeline.eventDescription')}
                  rows={3}
                  className="sm:col-span-2"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  error={errors.description}
                />
                <Checkbox
                  label={t('practice.timeline.showToClient')}
                  checked={clientVisible}
                  onChange={(e) => setClientVisible(e.target.checked)}
                  className="sm:col-span-2"
                />
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" loading={add.isPending} disabled={title.trim().length < 3}>
                    {t('practice.timeline.save')}
                  </Button>
                  <Button variant="ghost" onClick={() => setOpen(false)}>
                    {t('practice.cancel')}
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>
        ) : (
          <div>
            <Button variant="secondary" icon={CalendarPlus} onClick={() => setOpen(true)}>
              {t('practice.timeline.addEvent')}
            </Button>
          </div>
        )
      ) : null}

      <QueryState isPending={timeline.isPending} isError={timeline.isError} error={timeline.error} onRetry={() => void timeline.refetch()} />
      {timeline.data ? (
        <Card>
          <CardHeader title={t('practice.timeline.title')} description={t('practice.timeline.description')} />
          <CardBody>
            {timeline.data.items.length === 0 ? (
              <EmptyState icon={History} title={t('practice.timeline.emptyTitle')} as="h3" />
            ) : (
              <TimelineList items={timeline.data.items} showVisibility />
            )}
          </CardBody>
        </Card>
      ) : null}
      {timeline.data ? (
        <Pagination
          page={timeline.data.pagination.page}
          lastPage={timeline.data.pagination.last_page}
          total={timeline.data.pagination.total}
          perPage={timeline.data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}
