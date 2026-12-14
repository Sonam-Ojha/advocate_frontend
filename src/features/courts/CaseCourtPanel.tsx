import { CalendarPlus, ExternalLink, FileText, ListOrdered, Pencil, Plus, RefreshCw, Scale, ScrollText, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, Input, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, DetailList, QueryState } from '@/features/practice/components'
import { formatDate, relativeDay, todayIso } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'
import { SourceBadge, SourceLegend } from './components'
import { CourtroomPicker } from './CourtroomPicker'
import { describeProviderError, roomLabel } from './format'
import { useCaseCourtRecord, useCourtRecordMutations, useCourtStatus, useRemoveCauseListItem, useSaveCauseListItem } from './queries'
import {
  TRACKING_DATE_FIELDS,
  TRACKING_TEXT_FIELDS,
  type CaseCourtRecord,
  type CourtEntry,
  type CourtEntryKind,
  type CourtroomRef,
  type TrackingField,
  type TrackingInput,
} from './types'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/**
 * Case page "Court" tab: what the court says about the case (status, hearing history, orders) and where
 * it is listed. Entered by hand, or brought from a court data provider by CNR number when one is connected.
 */
export function CaseCourtPanel({ caseUuid }: { caseUuid: string }) {
  const { t } = useTranslation()
  const query = useCaseCourtRecord(caseUuid)
  const record = query.data

  if (!record) return <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

  return (
    <div className="flex flex-col gap-6" data-testid="case-court-panel">
      <DataSourceNotice record={record} />
      <StatusCard record={record} />
      <CauseListCard record={record} />
      <EntriesCard record={record} kind="hearing" />
      <EntriesCard record={record} kind="order" />
      <SourceLegend />
      <p className="text-xs text-muted">{t('courts.record.diaryNote')}</p>
    </div>
  )
}

/** No provider: how to check the court's own services by hand. With a provider: the refresh button. */
function DataSourceNotice({ record }: { record: CaseCourtRecord }) {
  const { t } = useTranslation()
  const status = useCourtStatus()
  const { refresh } = useCourtRecordMutations(record.case.uuid)
  const official = status.data?.official
  const cnr = record.case.cnr_number
  const providerError = refresh.error instanceof ApiError ? (refresh.error.meta?.provider_error as string | undefined) : undefined

  if (record.provider) {
    return (
      <Card>
        <CardBody className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
              <p className="text-sm font-semibold text-foreground">{t('courts.record.providerTitle', { provider: record.provider.label })}</p>
              <p className="mt-0.5 text-sm text-muted">
                {cnr ? t('courts.record.providerHint', { cnr }) : t('courts.record.cnrMissing')}
                {record.provider.source === 'sandbox' ? ` ${t('courts.record.sandboxHint')}` : ''}
              </p>
            </div>
            {record.can_manage ? (
              record.can_refresh ? (
                <Button icon={RefreshCw} loading={refresh.isPending} onClick={() => refresh.mutate()}>
                  {t('courts.record.refresh')}
                </Button>
              ) : (
                <ButtonLink variant="secondary" to={paths.advocate.editCase(record.case.uuid)}>
                  {t('courts.record.addCnr')}
                </ButtonLink>
              )
            ) : null}
          </div>
          {refresh.isError ? (
            <Alert tone="danger" role="alert">
              {requestError(refresh.error, t)}
              {providerError ? ` ${describeProviderError(providerError, t)}` : ''}
            </Alert>
          ) : null}
          {refresh.isSuccess ? (
            <Alert tone="success" role="status">
              {t('courts.record.refreshed')}
            </Alert>
          ) : null}
        </CardBody>
      </Card>
    )
  }

  return (
    <Alert tone="info" title={t('courts.record.manualTitle')}>
      <p>{t('courts.record.manualBody')}</p>
      <ul className="mt-2 flex flex-col gap-1">
        <li>{cnr ? t('courts.record.cnr', { cnr }) : t('courts.record.cnrMissing')}</li>
        {official?.cnr_search_url ? (
          <li>
            <a href={official.cnr_search_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              {t('courts.record.openEcourts')}
              <ExternalLink size={14} aria-hidden />
            </a>
          </li>
        ) : null}
        {official?.sms_number && official.sms_prefix && cnr ? <li>{t('courts.record.sms', { text: `${official.sms_prefix} ${cnr}`, number: official.sms_number })}</li> : null}
      </ul>
    </Alert>
  )
}

function StatusCard({ record }: { record: CaseCourtRecord }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [editing, setEditing] = useState(false)
  const tracking = record.tracking

  return (
    <Card data-testid="court-status-card">
      <CardHeader
        title={t('courts.record.statusTitle')}
        description={t('courts.record.statusDescription')}
        action={
          record.can_manage && !editing ? (
            <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
              {tracking ? t('courts.record.edit') : t('courts.record.enter')}
            </Button>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        {editing ? (
          <StatusForm record={record} onDone={() => setEditing(false)} />
        ) : tracking ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <SourceBadge source={tracking.source} providerLabel={tracking.provider_label} />
              <span>
                {tracking.source === 'manual'
                  ? t('courts.record.enteredBy', { name: tracking.updated_by?.name ?? '—', when: formatDateTime(tracking.updated_at, lang) })
                  : t('courts.record.fetchedAt', { when: formatDateTime(tracking.synced_at, lang) })}
              </span>
            </div>
            {tracking.last_sync_error ? (
              <Alert tone="warning">{t('courts.record.lastSyncFailed', { reason: describeProviderError(tracking.last_sync_error, t) })}</Alert>
            ) : null}
            <DetailList
              items={[
                ...TRACKING_TEXT_FIELDS.map((field) => ({ label: t(`courts.fields.${field}`), value: tracking[field] })),
                ...TRACKING_DATE_FIELDS.map((field) => ({ label: t(`courts.fields.${field}`), value: formatDate(tracking[field], lang) })),
              ]}
            />
            {record.next_date_in_diary === false && tracking.next_hearing_date ? (
              <Alert tone="warning" title={t('courts.record.notInDiaryTitle')}>
                <p>{t('courts.record.notInDiary', { date: formatDate(tracking.next_hearing_date, lang) })}</p>
                {record.can_manage ? (
                  <ButtonLink variant="secondary" size="sm" icon={CalendarPlus} className="mt-2" to={paths.advocate.newHearing(record.case.uuid)}>
                    {t('hearings.schedule')}
                  </ButtonLink>
                ) : null}
              </Alert>
            ) : null}
          </>
        ) : (
          <EmptyState icon={Scale} title={t('courts.record.emptyTitle')} description={t('courts.record.emptyDescription')} as="h3" className="py-6" />
        )}
      </CardBody>
    </Card>
  )
}

function StatusForm({ record, onDone }: { record: CaseCourtRecord; onDone: () => void }) {
  const { t } = useTranslation()
  const { save } = useCourtRecordMutations(record.case.uuid)
  const [values, setValues] = useState<Record<TrackingField, string>>(() => {
    const initial = {} as Record<TrackingField, string>
    for (const field of [...TRACKING_TEXT_FIELDS, ...TRACKING_DATE_FIELDS]) initial[field] = record.tracking?.[field] ?? ''
    return initial
  })
  const errors = fieldErrors(save.error)
  const message = requestError(save.error, t)
  const toast = useToast()
  const done = () => {
    toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
    onDone()
  }
  const set = (field: TrackingField, value: string) => setValues((current) => ({ ...current, [field]: value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const input: TrackingInput = {}
    for (const field of [...TRACKING_TEXT_FIELDS, ...TRACKING_DATE_FIELDS]) input[field] = blank(values[field])
    save.mutate(input, { onSuccess: done })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label={t('courts.record.statusTitle')}>
      <p className="text-sm text-muted">{t('courts.record.formHint')}</p>
      {record.tracking && record.tracking.source !== 'manual' ? <Alert tone="warning">{t('courts.record.overwriteHint')}</Alert> : null}
      {message && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {TRACKING_TEXT_FIELDS.map((field) => (
          <Input key={field} label={t(`courts.fields.${field}`)} value={values[field]} maxLength={150} onChange={(e) => set(field, e.target.value)} error={errors[field]} />
        ))}
        {TRACKING_DATE_FIELDS.map((field) => (
          <Input key={field} label={t(`courts.fields.${field}`)} type="date" value={values[field]} onChange={(e) => set(field, e.target.value)} error={errors[field]} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={save.isPending}>
          {t('courts.record.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </form>
  )
}

/** Where the case is listed (court room, day, item number): the live board uses it to tell the advocate when the matter is coming up. */
function CauseListCard({ record }: { record: CaseCourtRecord }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [adding, setAdding] = useState(false)
  const remove = useRemoveCauseListItem()

  return (
    <Card data-testid="cause-list-card">
      <CardHeader
        title={t('courts.causeList.caseTitle')}
        description={t('courts.causeList.caseDescription')}
        action={
          record.can_manage && !adding ? (
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setAdding(true)}>
              {t('courts.causeList.add')}
            </Button>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        {adding ? <CauseListForm caseUuid={record.case.uuid} defaultDate={record.case.next_hearing_date} onDone={() => setAdding(false)} /> : null}
        {record.cause_list.length === 0 ? (
          adding ? null : (
            <EmptyState icon={ListOrdered} title={t('courts.causeList.emptyTitle')} description={t('courts.causeList.caseEmpty')} as="h3" className="py-6" />
          )
        ) : (
          <ul className="divide-y divide-border" aria-label={t('courts.causeList.caseTitle')}>
            {record.cause_list.map((item) => (
              <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <p className="text-sm font-medium text-foreground">
                    {formatDate(item.list_date, lang)} · {relativeDay(item.list_date, t)} · {t('courts.board.item', { number: item.item_number })}
                  </p>
                  <p className="mt-0.5 text-sm break-words text-muted">
                    <Link to={paths.advocate.courtRoom(item.courtroom.uuid)} className="font-medium text-primary hover:underline">
                      {roomLabel(item.courtroom)}
                    </Link>
                    {item.notes ? ` · ${item.notes}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SourceBadge source={item.source} providerLabel={item.provider_label} />
                  {record.can_manage ? (
                    <ConfirmAction
                      label={t('courts.causeList.remove')}
                      question={t('courts.causeList.removeQuestion')}
                      confirmLabel={t('courts.causeList.remove')}
                      icon={Trash2}
                      variant="danger"
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(item.uuid)}
                    />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function CauseListForm({ caseUuid, defaultDate, onDone }: { caseUuid: string; defaultDate: string | null; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveCauseListItem(caseUuid)
  const today = todayIso()
  const [room, setRoom] = useState<CourtroomRef | null>(null)
  const [date, setDate] = useState(defaultDate && defaultDate >= today ? defaultDate : today)
  const [item, setItem] = useState('')
  const [notes, setNotes] = useState('')
  const [local, setLocal] = useState<Record<string, string>>({})
  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error, t)
  const toast = useToast()
  const done = () => {
    toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
    onDone()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (!room) problems.courtroom = t('courts.causeList.roomRequired')
    if (!date) problems.list_date = t('courts.causeList.dateRequired')
    if (!/^\d+$/.test(item.trim()) || Number(item) < 1) problems.item_number = t('courts.causeList.itemRequired')
    setLocal(problems)
    if (Object.keys(problems).length > 0 || !room) return
    save.mutate({ courtroom: room.uuid, list_date: date, item_number: Number(item), notes: blank(notes) }, { onSuccess: done })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-control border border-border p-4" aria-label={t('courts.causeList.add')}>
      <p className="text-sm text-muted">{t('courts.causeList.formHint')}</p>
      {message && Object.keys(fieldErrors(save.error)).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <CourtroomPicker onChange={setRoom} error={errors.courtroom} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label={t('courts.causeList.date')} type="date" required value={date} onChange={(e) => setDate(e.target.value)} error={errors.list_date} />
        <Input
          label={t('courts.causeList.item')}
          type="number"
          inputMode="numeric"
          min={1}
          max={9999}
          required
          value={item}
          onChange={(e) => setItem(e.target.value)}
          error={errors.item_number}
        />
      </div>
      <Input label={t('courts.causeList.notes')} value={notes} maxLength={200} onChange={(e) => setNotes(e.target.value)} error={errors.notes} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={save.isPending}>
          {t('courts.causeList.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </form>
  )
}

/** Hearing history or orders of the court record. Entries from a provider are read-only; typed entries can be changed. */
function EntriesCard({ record, kind }: { record: CaseCourtRecord; kind: CourtEntryKind }) {
  const { t } = useTranslation()
  const entries = kind === 'hearing' ? record.hearings : record.orders
  const [open, setOpen] = useState<string | null>(null)
  const { removeEntry } = useCourtRecordMutations(record.case.uuid)
  const copy = kind === 'hearing' ? 'history' : 'orders'

  return (
    <Card data-testid={`court-${copy}-card`}>
      <CardHeader
        title={t(`courts.${copy}.title`)}
        description={t(`courts.${copy}.description`)}
        action={
          record.can_manage && open !== 'new' ? (
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setOpen('new')}>
              {t(`courts.${copy}.add`)}
            </Button>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        {open === 'new' ? <EntryForm caseUuid={record.case.uuid} kind={kind} onDone={() => setOpen(null)} /> : null}
        {entries.length === 0 ? (
          open === 'new' ? null : (
            <EmptyState icon={kind === 'hearing' ? ScrollText : FileText} title={t(`courts.${copy}.emptyTitle`)} description={t(`courts.${copy}.empty`)} as="h3" className="py-6" />
          )
        ) : (
          <ul className="divide-y divide-border" aria-label={t(`courts.${copy}.title`)}>
            {entries.map((entry) => (
              <li key={entry.uuid} className="py-3">
                {open === entry.uuid ? (
                  <EntryForm caseUuid={record.case.uuid} kind={kind} entry={entry} onDone={() => setOpen(null)} />
                ) : (
                  <EntryRow
                    entry={entry}
                    canManage={record.can_manage}
                    onEdit={() => setOpen(entry.uuid)}
                    onRemove={() => removeEntry.mutate(entry.uuid)}
                    removing={removeEntry.isPending}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function EntryRow({ entry, canManage, onEdit, onRemove, removing }: { entry: CourtEntry; canManage: boolean; onEdit: () => void; onRemove: () => void; removing: boolean }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 basis-full text-sm font-medium break-words text-foreground sm:flex-1 sm:basis-0">
          {formatDate(entry.entry_date, lang)}
          {entry.title ? ` · ${entry.title}` : ''}
        </p>
        <SourceBadge source={entry.source} providerLabel={entry.provider_label} />
      </div>
      {entry.details ? <p className="text-sm break-words whitespace-pre-line text-foreground">{entry.details}</p> : null}
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {entry.judge ? <span>{entry.judge}</span> : null}
        {entry.next_date ? <span>{t('courts.history.nextDate', { date: formatDate(entry.next_date, lang) })}</span> : null}
        {entry.added_by ? <span>{t('courts.history.addedBy', { name: entry.added_by.name })}</span> : null}
      </p>
      {entry.order_url || entry.document ? (
        <p className="flex flex-wrap gap-3 text-sm">
          {entry.order_url ? (
            <a href={entry.order_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              {t('courts.orders.openLink')}
              <ExternalLink size={14} aria-hidden />
            </a>
          ) : null}
          {entry.document ? (
            <Link to={paths.advocate.document(entry.document.uuid)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              <FileText size={14} aria-hidden />
              {entry.document.title}
            </Link>
          ) : null}
        </p>
      ) : null}
      {canManage && entry.editable ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" icon={Pencil} onClick={onEdit}>
            {t('courts.history.edit')}
          </Button>
          <ConfirmAction
            label={t('courts.history.delete')}
            question={t('courts.history.deleteQuestion')}
            confirmLabel={t('courts.history.delete')}
            icon={Trash2}
            variant="danger"
            pending={removing}
            onConfirm={onRemove}
          />
        </div>
      ) : null}
    </div>
  )
}

function EntryForm({ caseUuid, kind, entry, onDone }: { caseUuid: string; kind: CourtEntryKind; entry?: CourtEntry; onDone: () => void }) {
  const { t } = useTranslation()
  const { addEntry, updateEntry } = useCourtRecordMutations(caseUuid)
  const mutation = entry ? updateEntry : addEntry
  const [date, setDate] = useState(entry?.entry_date ?? '')
  const [title, setTitle] = useState(entry?.title ?? '')
  const [details, setDetails] = useState(entry?.details ?? '')
  const [nextDate, setNextDate] = useState(entry?.next_date ?? '')
  const [judge, setJudge] = useState(entry?.judge ?? '')
  const [url, setUrl] = useState(entry?.order_url ?? '')
  const [local, setLocal] = useState<Record<string, string>>({})
  const errors = { ...fieldErrors(mutation.error), ...local }
  const message = requestError(mutation.error, t)
  const toast = useToast()
  const done = () => {
    toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
    onDone()
  }
  const copy = kind === 'hearing' ? 'history' : 'orders'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (!date) problems.entry_date = t('courts.history.dateRequired')
    if (kind === 'order' && url.trim() !== '' && !url.trim().startsWith('https://')) problems.order_url = t('courts.orders.linkInvalid')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    const input = {
      entry_date: date,
      title: blank(title),
      details: blank(details),
      judge: blank(judge),
      ...(kind === 'hearing' ? { next_date: blank(nextDate) } : { order_url: blank(url) }),
    }
    if (entry) updateEntry.mutate({ uuid: entry.uuid, ...input }, { onSuccess: done })
    else addEntry.mutate({ kind, ...input }, { onSuccess: done })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-control border border-border p-4" aria-label={t(`courts.${copy}.add`)}>
      {message && Object.keys(fieldErrors(mutation.error)).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label={t(`courts.${copy}.date`)} type="date" required value={date} onChange={(e) => setDate(e.target.value)} error={errors.entry_date} />
        <Input label={t(`courts.${copy}.entryTitle`)} value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
        {kind === 'hearing' ? (
          <Input label={t('courts.history.next')} type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} error={errors.next_date} />
        ) : (
          <Input label={t('courts.orders.link')} hint={t('courts.orders.linkHint')} type="url" value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} error={errors.order_url} />
        )}
        <Input label={t('courts.history.judge')} value={judge} maxLength={150} onChange={(e) => setJudge(e.target.value)} error={errors.judge} />
      </div>
      <Textarea label={t(`courts.${copy}.details`)} rows={3} value={details} maxLength={5000} onChange={(e) => setDetails(e.target.value)} error={errors.details} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={mutation.isPending}>
          {t('courts.record.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </form>
  )
}
