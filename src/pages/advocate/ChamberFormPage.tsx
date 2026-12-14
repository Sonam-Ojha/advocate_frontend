import { ArrowLeft, Plus, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Button, ButtonLink, FormActions, FormSection, Input, PageHeader, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { useChamber, useSaveChamber } from '@/features/chambers/queries'
import type { Chamber, ChamberInput } from '@/features/chambers/types'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/** Create (/advocate/chambers/new) or edit (/advocate/chambers/:uuid/edit) a chamber. */
export function ChamberFormPage() {
  const { uuid } = useParams()
  const existing = useChamber(uuid ?? '')
  if (uuid) {
    if (!existing.data) return <QueryState skeleton="form" isPending={existing.isPending} isError={existing.isError} error={existing.error} onRetry={() => void existing.refetch()} />
    return <ChamberForm chamber={existing.data.chamber} />
  }
  return <ChamberForm />
}

type Field = keyof ChamberInput

function ChamberForm({ chamber }: { chamber?: Chamber }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const save = useSaveChamber(chamber?.uuid)
  const [form, setForm] = useState<Record<Field, string>>({
    name: chamber?.name ?? '',
    description: chamber?.description ?? '',
    city: chamber?.city ?? '',
    court: chamber?.court ?? '',
    email: chamber?.email ?? '',
    phone: chamber?.phone ?? '',
  })
  const [local, setLocal] = useState<Record<string, string>>({})
  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error, t)
  const back = chamber ? paths.advocate.chamber(chamber.uuid) : paths.advocate.chambers

  const bind = (key: Field) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
    error: errors[key],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (form.name.trim().length < 3) problems.name = t('chambers.form.nameRequired')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    const input: ChamberInput = {
      name: form.name.trim(),
      description: blank(form.description),
      city: blank(form.city),
      court: blank(form.court),
      email: blank(form.email),
      phone: blank(form.phone),
    }
    save.mutate(input, {
      onSuccess: (data) => {
        toast.show({ title: chamber ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
        void navigate(paths.advocate.chamber(data.chamber.uuid))
      },
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="chamber-form">
      <PageHeader
        breadcrumbs={[
          { label: t('chambers.title'), to: paths.advocate.chambers },
          ...(chamber ? [{ label: chamber.name, to: paths.advocate.chamber(chamber.uuid) }] : []),
        ]}
        title={chamber ? t('chambers.form.editTitle') : t('chambers.form.newTitle')}
        description={t('chambers.form.description')}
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

      <FormSection id="chamber-form-details" title={t('chambers.form.sectionDetails')}>
          <Input label={t('chambers.form.name')} required className="sm:col-span-2" maxLength={150} {...bind('name')} />
          <Textarea label={t('chambers.form.about')} rows={3} className="sm:col-span-2" maxLength={1000} {...bind('description')} />
          <Input label={t('chambers.form.city')} maxLength={100} {...bind('city')} />
          <Input label={t('chambers.form.court')} maxLength={150} {...bind('court')} />
      </FormSection>

      <FormSection id="chamber-form-contact" title={t('chambers.form.sectionContact')}>
          <Input label={t('chambers.form.email')} type="email" autoComplete="off" {...bind('email')} />
          <Input label={t('chambers.form.phone')} type="tel" hint={t('chambers.form.phoneHint')} autoComplete="off" {...bind('phone')} />
      </FormSection>

      <FormActions sticky>
        <ButtonLink to={back} variant="secondary">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" icon={chamber ? Save : Plus} loading={save.isPending}>
          {chamber ? t('practice.saveChanges') : t('chambers.form.createButton')}
        </Button>
      </FormActions>
    </form>
  )
}
