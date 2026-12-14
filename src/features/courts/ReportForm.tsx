import { Megaphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Input, Select } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { requestError } from '@/features/tasks/errors'
import { useReportRoom } from './queries'
import { COURTROOM_STATUSES, type CourtroomStatus, type ReportingState } from './types'

/**
 * Tell other advocates what the court room is doing now. Only what is on the public cause list:
 * an item number and / or a case number, never a party's name. The report is shown as community-reported.
 */
export function ReportForm({ roomUuid, state, lastItem }: { roomUuid: string; state: ReportingState; lastItem: number | null }) {
  const { t } = useTranslation()
  const report = useReportRoom(roomUuid)
  const [status, setStatus] = useState<CourtroomStatus>('in_progress')
  const [item, setItem] = useState('')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [local, setLocal] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const errors = { ...fieldErrors(report.error), ...local }
  const message = requestError(report.error, t)
  const hearing = status === 'in_progress'

  if (state !== 'allowed') {
    return (
      <Alert tone={state === 'blocked' ? 'danger' : 'info'} title={t('courts.report.title')}>
        {t(`courts.report.${state}`)}
      </Alert>
    )
  }

  const send = (input: { item: string; reference: string }) => {
    const problems: Record<string, string> = {}
    if (hearing && input.item.trim() === '' && input.reference.trim() === '') problems.item_number = t('courts.report.itemRequired')
    if (input.reference.trim() !== '' && !/\d/.test(input.reference)) problems.case_reference = t('courts.report.referenceInvalid')
    setLocal(problems)
    setSaved(false)
    if (Object.keys(problems).length > 0) return
    report.mutate(
      {
        status,
        item_number: hearing && input.item.trim() !== '' ? Number(input.item) : null,
        case_reference: hearing ? input.reference.trim() || null : null,
        note: note.trim() || null,
      },
      {
        onSuccess: () => {
          setSaved(true)
          setItem('')
          setReference('')
          setNote('')
        },
      },
    )
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    send({ item, reference })
  }

  return (
    <Card data-testid="report-form">
      <CardHeader title={t('courts.report.title')} description={t('courts.report.description')} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {message && Object.keys(fieldErrors(report.error)).length === 0 ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          {saved ? (
            <Alert tone="success" role="status">
              {t('courts.report.saved')}
            </Alert>
          ) : null}
          {/* A select, not a segmented control: four long labels (longer in Hindi) do not fit side by side on a phone. */}
          <Select label={t('courts.report.status')} value={status} onChange={(e) => setStatus(e.target.value as CourtroomStatus)} className="sm:max-w-xs">
            {COURTROOM_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`courts.roomStatus.${value}`)}
              </option>
            ))}
          </Select>
          {hearing ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('courts.report.item')}
                type="number"
                inputMode="numeric"
                min={1}
                max={9999}
                value={item}
                onChange={(e) => setItem(e.target.value)}
                error={errors.item_number}
              />
              <Input
                label={t('courts.report.reference')}
                hint={t('courts.report.referenceHint')}
                value={reference}
                maxLength={60}
                onChange={(e) => setReference(e.target.value)}
                error={errors.case_reference}
              />
            </div>
          ) : null}
          <Input label={t('courts.report.note')} hint={t('courts.report.noteHint')} value={note} maxLength={150} onChange={(e) => setNote(e.target.value)} error={errors.note} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" icon={Megaphone} loading={report.isPending}>
              {t('courts.report.submit')}
            </Button>
            {hearing && lastItem !== null ? (
              <Button variant="secondary" disabled={report.isPending} onClick={() => send({ item: String(lastItem + 1), reference: '' })}>
                {t('courts.report.next', { number: lastItem + 1 })}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted">{t('courts.report.privacy')}</p>
        </form>
      </CardBody>
    </Card>
  )
}
