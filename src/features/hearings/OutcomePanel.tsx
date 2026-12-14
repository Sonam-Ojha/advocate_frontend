import { ClipboardCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, Input, SegmentedControl, Textarea } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDate } from '@/features/practice/format'
import { requestError } from '@/features/tasks/errors'
import { useRecordOutcome } from './queries'
import { OUTCOME_STATUSES, type Hearing, type OutcomeInput, type OutcomeStatus } from './types'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/**
 * Record what happened at a scheduled hearing: held, adjourned or cancelled,
 * with the outcome, the adjournment reason and (not for cancelled) the next
 * hearing, which must fall after this one.
 */
export function OutcomePanel({ hearing }: { hearing: Hearing }) {
  const { t, i18n } = useTranslation()
  const record = useRecordOutcome(hearing.uuid)
  const [status, setStatus] = useState<OutcomeStatus>('adjourned')
  const [outcome, setOutcome] = useState('')
  const [reason, setReason] = useState('')
  const [withNext, setWithNext] = useState(true)
  const [nextDate, setNextDate] = useState('')
  const [nextTime, setNextTime] = useState('')
  const [nextPurpose, setNextPurpose] = useState('')
  const [nextCourtroom, setNextCourtroom] = useState(hearing.courtroom ?? '')
  const [local, setLocal] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const errors = { ...fieldErrors(record.error), ...local }
  const message = requestError(record.error, t)
  const canHaveNext = status !== 'cancelled'
  const nextOpen = canHaveNext && withNext

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (nextOpen) {
      if (!nextDate) problems['next_hearing.hearing_date'] = t('hearings.outcome.nextDateRequired')
      else if (nextDate <= hearing.hearing_date)
        problems['next_hearing.hearing_date'] = t('hearings.outcome.nextDateAfter', { date: formatDate(hearing.hearing_date, i18n.resolvedLanguage) })
    }
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    const input: OutcomeInput = {
      status,
      outcome: blank(outcome),
      adjournment_reason: status === 'adjourned' ? blank(reason) : null,
      ...(nextOpen
        ? { next_hearing: { hearing_date: nextDate, hearing_time: blank(nextTime), purpose: blank(nextPurpose), courtroom: blank(nextCourtroom) } }
        : {}),
    }
    record.mutate(input, { onSuccess: () => setSaved(true) })
  }

  if (saved) {
    return (
      <Alert tone="success" role="status">
        {t('hearings.outcome.saved')}
      </Alert>
    )
  }

  return (
    <Card data-testid="outcome-panel">
      <CardHeader title={t('hearings.outcome.title')} description={t('hearings.outcome.description')} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {message ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          <SegmentedControl
            label={t('hearings.outcome.what')}
            value={status}
            onChange={setStatus}
            options={OUTCOME_STATUSES.map((s) => ({ value: s, label: t(`hearings.status.${s}`) }))}
          />
          {errors.status ? <p className="text-xs font-medium text-danger-strong">{errors.status}</p> : null}
          <Textarea
            label={t('hearings.outcome.outcome')}
            hint={t('hearings.outcome.outcomeHint')}
            rows={3}
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
            error={errors.outcome}
          />
          {status === 'adjourned' ? (
            <Input label={t('hearings.outcome.reason')} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} error={errors.adjournment_reason} />
          ) : null}
          {canHaveNext ? (
            <div className="flex flex-col gap-4 rounded-control border border-border p-4">
              <Checkbox label={t('hearings.outcome.scheduleNext')} checked={withNext} onChange={(e) => setWithNext(e.target.checked)} />
              {withNext ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label={t('hearings.outcome.nextDate')}
                    type="date"
                    required
                    min={hearing.hearing_date}
                    value={nextDate}
                    onChange={(e) => setNextDate(e.target.value)}
                    error={errors['next_hearing.hearing_date'] ?? errors.next_hearing}
                  />
                  <Input label={t('hearings.form.time')} type="time" value={nextTime} onChange={(e) => setNextTime(e.target.value)} error={errors['next_hearing.hearing_time']} />
                  <Input label={t('hearings.form.purpose')} value={nextPurpose} maxLength={200} onChange={(e) => setNextPurpose(e.target.value)} error={errors['next_hearing.purpose']} />
                  <Input
                    label={t('hearings.form.courtroom')}
                    value={nextCourtroom}
                    maxLength={100}
                    onChange={(e) => setNextCourtroom(e.target.value)}
                    error={errors['next_hearing.courtroom']}
                  />
                </div>
              ) : (
                <p className="text-xs text-muted">{t('hearings.outcome.noNextHint')}</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">{t('hearings.outcome.cancelledHint')}</p>
          )}
          <Button type="submit" icon={ClipboardCheck} loading={record.isPending} className="self-start">
            {t('hearings.outcome.save')}
          </Button>
        </form>
      </CardBody>
    </Card>
  )
}
