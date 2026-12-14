import { ArrowLeft, CalendarPlus, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { memberOptionLabel } from '@/features/chambers/format'
import { useAssignableMembers } from '@/features/chambers/practice'
import { fieldErrors } from '@/features/auth/formErrors'
import { HearingStatusBadge } from '@/features/hearings/components'
import { useHearing, useSaveHearing } from '@/features/hearings/queries'
import type { Hearing, HearingInput } from '@/features/hearings/types'
import { CasePicker, type PickedCase } from '@/features/practice/CasePicker'
import { QueryState } from '@/features/practice/components'
import { useCase } from '@/features/practice/queries'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/** Schedule (/advocate/hearings/new[?case=uuid]) or edit (/advocate/hearings/:uuid/edit) a hearing. */
export function HearingFormPage() {
  const { uuid } = useParams()
  const [params] = useSearchParams()
  const preselected = params.get('case') ?? ''
  const existing = useHearing(uuid ?? '')
  const linked = useCase(uuid ? '' : preselected)

  if (uuid) {
    if (!existing.data) return <QueryState skeleton="form" isPending={existing.isPending} isError={existing.isError} error={existing.error} onRetry={() => void existing.refetch()} />
    return <HearingForm hearing={existing.data.hearing} />
  }
  if (preselected && linked.isPending) return <QueryState skeleton="form" isPending isError={false} onRetry={() => undefined} />
  const record = linked.data && !linked.data.case.archived ? linked.data.case : null
  return (
    <HearingForm
      key={record?.uuid ?? 'new'}
      initialCase={
        record ? { uuid: record.uuid, title: record.title, case_number: record.case_number, court_name: record.court_name, judge_name: record.judge_name } : null
      }
    />
  )
}

type Fields = 'hearing_date' | 'hearing_time' | 'court_name' | 'courtroom' | 'judge_name' | 'purpose' | 'notes' | 'outcome' | 'adjournment_reason'

function HearingForm({ hearing, initialCase = null }: { hearing?: Hearing; initialCase?: PickedCase | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [picked, setPicked] = useState<PickedCase | null>(initialCase)
  const caseUuid = hearing?.case?.uuid ?? picked?.uuid ?? ''
  const save = useSaveHearing(hearing ? { uuid: hearing.uuid } : { caseUuid })
  const [form, setForm] = useState<Record<Fields, string>>(() => ({
    hearing_date: hearing?.hearing_date ?? '',
    hearing_time: hearing?.hearing_time ?? '',
    court_name: hearing?.court_name ?? '',
    courtroom: hearing?.courtroom ?? '',
    judge_name: hearing?.judge_name ?? '',
    purpose: hearing?.purpose ?? '',
    notes: hearing?.notes ?? '',
    outcome: hearing?.outcome ?? '',
    adjournment_reason: hearing?.adjournment_reason ?? '',
  }))
  const [local, setLocal] = useState<Record<string, string>>({})
  // Phase 08: assign the hearing to a member (only offered with work.assign and more than one member).
  const { members, canAssign } = useAssignableMembers()
  const [assignee, setAssignee] = useState(hearing?.assignee?.uuid ?? '')
  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error, t)
  const scheduled = !hearing || hearing.status === 'scheduled'

  const bind = (key: Fields) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
    error: errors[key],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (!hearing && !picked) problems.case = t('hearings.form.caseRequired')
    if (scheduled && !form.hearing_date) problems.hearing_date = t('hearings.form.dateRequired')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    const input: Partial<HearingInput> = {
      ...(scheduled ? { hearing_date: form.hearing_date, hearing_time: blank(form.hearing_time) } : {}),
      court_name: blank(form.court_name),
      courtroom: blank(form.courtroom),
      judge_name: blank(form.judge_name),
      purpose: blank(form.purpose),
      notes: blank(form.notes),
      ...(canAssign ? { assigned_to: assignee || null } : {}),
      ...(!scheduled ? { outcome: blank(form.outcome), adjournment_reason: blank(form.adjournment_reason) } : {}),
    }
    save.mutate(input, {
      onSuccess: (data) => {
        toast.show({ title: hearing ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
        void navigate(paths.advocate.hearing(data.hearing.uuid))
      },
    })
  }

  const back = hearing ? paths.advocate.hearing(hearing.uuid) : picked && initialCase ? `${paths.advocate.case(picked.uuid)}?tab=hearings` : paths.advocate.hearings
  const caseCourt = hearing ? null : picked?.court_name
  const caseJudge = hearing ? null : picked?.judge_name

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="hearing-form">
      <PageHeader
        title={hearing ? t('hearings.form.editTitle') : t('hearings.form.newTitle')}
        description={hearing ? t('hearings.form.editDescription') : t('hearings.form.newDescription')}
        actions={
          <ButtonLink to={back} variant="ghost" icon={ArrowLeft}>
            {t('practice.back')}
          </ButtonLink>
        }
      />
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}

      <Card>
        <CardHeader title={t('hearings.form.sectionCase')} />
        <CardBody>
          {hearing ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-foreground">{hearing.case?.title}</span>
              {hearing.case?.case_number ? <span className="text-muted">· {hearing.case.case_number}</span> : null}
              <HearingStatusBadge status={hearing.status} />
            </div>
          ) : (
            <CasePicker label={t('hearings.form.case')} value={picked} onChange={setPicked} error={errors.case} />
          )}
          {canAssign ? (
            <Select
              label={t('chambers.assign.assignedTo')}
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              error={errors.assigned_to}
              className="mt-4 sm:max-w-sm"
            >
              <option value="">{t('chambers.assign.notAssigned')}</option>
              {members.map((member) => (
                <option key={member.uuid} value={member.uuid}>
                  {memberOptionLabel(member, t)}
                </option>
              ))}
            </Select>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('hearings.form.sectionWhen')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {!scheduled ? (
            <Alert tone="info" className="sm:col-span-2 xl:col-span-3">
              {t('hearings.form.dateLocked')}
            </Alert>
          ) : null}
          <Input label={t('hearings.form.date')} type="date" required disabled={!scheduled} {...bind('hearing_date')} />
          <Input label={t('hearings.form.time')} type="time" hint={t('hearings.form.timeHint')} disabled={!scheduled} {...bind('hearing_time')} />
          <Input label={t('hearings.form.purpose')} placeholder={t('hearings.form.purposePlaceholder')} maxLength={200} {...bind('purpose')} />
          <Input
            label={t('practice.cases.court')}
            placeholder={caseCourt ?? undefined}
            hint={caseCourt ? t('hearings.form.courtDefault', { court: caseCourt }) : undefined}
            maxLength={200}
            {...bind('court_name')}
          />
          <Input label={t('hearings.form.courtroom')} placeholder={t('hearings.form.courtroomPlaceholder')} maxLength={100} {...bind('courtroom')} />
          <Input
            label={t('practice.cases.judge')}
            placeholder={caseJudge ?? undefined}
            hint={caseJudge ? t('hearings.form.judgeDefault', { judge: caseJudge }) : undefined}
            maxLength={150}
            {...bind('judge_name')}
          />
        </CardBody>
      </Card>

      {!scheduled ? (
        <Card>
          <CardHeader title={t('hearings.form.sectionOutcome')} description={t('hearings.form.outcomeCorrection')} />
          <CardBody className="grid grid-cols-1 gap-4">
            <Textarea label={t('hearings.outcome.outcome')} rows={3} {...bind('outcome')} />
            {hearing?.status === 'adjourned' ? <Input label={t('hearings.outcome.reason')} maxLength={300} {...bind('adjournment_reason')} /> : null}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title={t('hearings.form.notes')} description={t('hearings.form.notesHint')} />
        <CardBody>
          <Textarea label={t('hearings.form.notes')} hideLabel rows={4} {...bind('notes')} />
        </CardBody>
      </Card>

      <FormActions sticky>
        <ButtonLink to={back} variant="secondary">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" icon={hearing ? Save : CalendarPlus} loading={save.isPending}>
          {hearing ? t('practice.saveChanges') : t('hearings.form.create')}
        </Button>
      </FormActions>
    </form>
  )
}
