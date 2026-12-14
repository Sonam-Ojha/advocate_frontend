import { ArrowLeft, Plus, Save, Trash2, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, IconButton, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { ClientPicker, type PickedClient } from '@/features/practice/ClientPicker'
import { QueryState } from '@/features/practice/components'
import { useCase, useClient, useSaveCase } from '@/features/practice/queries'
import {
  CASE_CATEGORIES,
  CASE_PRIORITIES,
  CASE_STATUSES,
  CLIENT_SIDES,
  type CaseAct,
  type CaseInput,
  type LegalCase,
} from '@/features/practice/types'
import { paths } from '@/routes/paths'

type TextFields = Exclude<keyof CaseInput, 'client_ids' | 'acts' | 'filing_year'> | 'filing_year'
const blank = (value: string) => (value.trim() === '' ? null : value.trim())

function initial(record?: LegalCase): Record<TextFields, string> {
  return {
    title: record?.title ?? '',
    case_number: record?.case_number ?? '',
    cnr_number: record?.cnr_number ?? '',
    filing_year: record?.filing_year ? String(record.filing_year) : '',
    category: record?.category ?? 'civil',
    case_type: record?.case_type ?? '',
    court_name: record?.court_name ?? '',
    court_location: record?.court_location ?? '',
    judge_name: record?.judge_name ?? '',
    petitioner: record?.petitioner ?? '',
    respondent: record?.respondent ?? '',
    opposing_advocate: record?.opposing_advocate ?? '',
    client_side: record?.client_side ?? '',
    status: record?.status ?? 'active',
    priority: record?.priority ?? 'normal',
    filed_on: record?.filed_on ?? '',
    next_hearing_date: record?.next_hearing_date ?? '',
    description: record?.description ?? '',
  }
}

/** Create (/advocate/cases/new[?client=uuid]) or edit (/advocate/cases/:uuid/edit) a case. */
export function CaseFormPage() {
  const { uuid } = useParams()
  const [params] = useSearchParams()
  const preselected = params.get('client') ?? ''
  const existing = useCase(uuid ?? '')
  const client = useClient(preselected)

  if (uuid) {
    if (!existing.data) return <QueryState skeleton="form" isPending={existing.isPending} isError={existing.isError} error={existing.error} onRetry={() => void existing.refetch()} />
    return <CaseForm record={existing.data.case} />
  }
  if (preselected && client.isPending) return <QueryState skeleton="form" isPending isError={false} onRetry={() => undefined} />
  const start = client.data && !client.data.client.archived ? [{ uuid: client.data.client.uuid, name: client.data.client.name }] : []
  return <CaseForm initialClients={start} />
}

function CaseForm({ record, initialClients = [] }: { record?: LegalCase; initialClients?: PickedClient[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState(() => initial(record))
  const [clients, setClients] = useState<PickedClient[]>(() => record?.clients?.map((c) => ({ uuid: c.uuid, name: c.name })) ?? initialClients)
  const [acts, setActs] = useState<{ act: string; sections: string }[]>(
    () => record?.acts?.map((a: CaseAct) => ({ act: a.act, sections: a.sections ?? '' })) ?? [],
  )
  const save = useSaveCase(record?.uuid)
  const errors = fieldErrors(save.error)
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'))
  const clientError = errors.client_ids ?? Object.entries(errors).find(([key]) => key.startsWith('client_ids.'))?.[1]

  const bind = (key: TextFields) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
    error: errors[key],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const input: CaseInput = {
      title: form.title.trim(),
      case_number: blank(form.case_number),
      cnr_number: blank(form.cnr_number),
      filing_year: form.filing_year.trim() ? Number(form.filing_year) : null,
      category: form.category as CaseInput['category'],
      case_type: blank(form.case_type),
      court_name: blank(form.court_name),
      court_location: blank(form.court_location),
      judge_name: blank(form.judge_name),
      petitioner: blank(form.petitioner),
      respondent: blank(form.respondent),
      opposing_advocate: blank(form.opposing_advocate),
      client_side: (blank(form.client_side) as CaseInput['client_side']) ?? null,
      status: form.status as CaseInput['status'],
      priority: form.priority as CaseInput['priority'],
      filed_on: blank(form.filed_on),
      next_hearing_date: blank(form.next_hearing_date),
      description: blank(form.description),
      client_ids: clients.map((c) => c.uuid),
      acts: acts.filter((a) => a.act.trim() !== '').map((a) => ({ act: a.act.trim(), sections: blank(a.sections) })),
    }
    save.mutate(input, {
      onSuccess: (data) => {
        toast.show({ title: record ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
        void navigate(paths.advocate.case(data.case.uuid))
      },
    })
  }

  const back = record ? paths.advocate.case(record.uuid) : paths.advocate.cases

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="case-form">
      <PageHeader
        title={record ? t('practice.cases.editTitle') : t('practice.cases.newTitle')}
        description={t('practice.cases.formDescription')}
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
        <CardHeader title={t('practice.cases.sectionCase')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Input label={t('practice.cases.caseTitle')} hint={t('practice.cases.caseTitleHint')} required className="sm:col-span-2 xl:col-span-3" {...bind('title')} />
          <Input label={t('practice.cases.caseNumber')} hint={t('practice.cases.caseNumberHint')} {...bind('case_number')} />
          <Input
            label={t('practice.cases.cnr')}
            hint={t('practice.cases.cnrHint')}
            maxLength={20}
            autoCapitalize="characters"
            inputClassName="uppercase"
            {...bind('cnr_number')}
          />
          <Input label={t('practice.cases.filingYear')} inputMode="numeric" maxLength={4} {...bind('filing_year')} />
          <Select label={t('practice.cases.category')} {...bind('category')}>
            {CASE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`practice.category.${c}`)}
              </option>
            ))}
          </Select>
          <Input label={t('practice.cases.caseType')} hint={t('practice.cases.caseTypeHint')} {...bind('case_type')} />
          <Select label={t('practice.cases.status')} {...bind('status')}>
            {CASE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`practice.status.${s}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.cases.priority')} hint={t('practice.cases.priorityHint')} {...bind('priority')}>
            {CASE_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`practice.priority.${p}`)}
              </option>
            ))}
          </Select>
          <Input label={t('practice.cases.filedOn')} type="date" {...bind('filed_on')} />
          <Input label={t('practice.cases.nextHearing')} type="date" {...bind('next_hearing_date')} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.cases.sectionClients')} description={t('practice.cases.clientsHint')} />
        <CardBody>
          <ClientPicker value={clients} onChange={setClients} error={clientError} />
          <div className="mt-3">
            <ButtonLink to={paths.advocate.newClient} variant="ghost" size="sm" icon={UserPlus} className="-ml-3">
              {t('practice.cases.createClientFirst')}
            </ButtonLink>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.cases.sectionCourt')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Input label={t('practice.cases.court')} {...bind('court_name')} />
          <Input label={t('practice.cases.courtLocation')} {...bind('court_location')} />
          <Input label={t('practice.cases.judge')} {...bind('judge_name')} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.cases.sectionParties')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label={t('practice.cases.clientSide')} {...bind('client_side')}>
            <option value="">{t('practice.cases.clientSideUnset')}</option>
            {CLIENT_SIDES.map((s) => (
              <option key={s} value={s}>
                {t(`practice.clientSide.${s}`)}
              </option>
            ))}
          </Select>
          <Input label={t('practice.cases.opposingAdvocate')} {...bind('opposing_advocate')} />
          <Textarea label={t('practice.cases.petitioner')} rows={2} {...bind('petitioner')} />
          <Textarea label={t('practice.cases.respondent')} rows={2} {...bind('respondent')} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.cases.sectionActs')} description={t('practice.cases.actsHint')} />
        <CardBody className="flex flex-col gap-3">
          {acts.map((act, index) => (
            <div key={index} className="grid grid-cols-1 gap-3 rounded-control border border-border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
              <Input
                label={t('practice.cases.act')}
                placeholder={t('practice.cases.actPlaceholder')}
                value={act.act}
                error={errors[`acts.${index}.act`]}
                onChange={(e) => setActs((list) => list.map((a, i) => (i === index ? { ...a, act: e.target.value } : a)))}
              />
              <Input
                label={t('practice.cases.sections')}
                placeholder={t('practice.cases.sectionsPlaceholder')}
                value={act.sections}
                error={errors[`acts.${index}.sections`]}
                onChange={(e) => setActs((list) => list.map((a, i) => (i === index ? { ...a, sections: e.target.value } : a)))}
              />
              <IconButton
                icon={Trash2}
                label={t('practice.cases.removeAct', { number: index + 1 })}
                onClick={() => setActs((list) => list.filter((_, i) => i !== index))}
              />
            </div>
          ))}
          <div>
            <Button variant="secondary" icon={Plus} onClick={() => setActs((list) => [...list, { act: '', sections: '' }])}>
              {t('practice.cases.addAct')}
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.cases.descriptionLabel')} description={t('practice.cases.descriptionHint')} />
        <CardBody>
          <Textarea label={t('practice.cases.descriptionLabel')} hideLabel rows={5} {...bind('description')} />
        </CardBody>
      </Card>

      <FormActions sticky>
        <ButtonLink to={back} variant="secondary">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {record ? t('practice.saveChanges') : t('practice.cases.create')}
        </Button>
      </FormActions>
    </form>
  )
}
