import { ArrowLeft, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, FormActions, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { SUPPORTED_LOCALES } from '@/config/locales'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { QueryState } from '@/features/practice/components'
import { useClient, useSaveClient } from '@/features/practice/queries'
import { CLIENT_TYPES, type Client, type ClientInput } from '@/features/practice/types'
import { paths } from '@/routes/paths'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

function initialInput(client?: Client, locale = 'en'): Record<keyof ClientInput, string> {
  return {
    type: client?.type ?? 'individual',
    name: client?.name ?? '',
    phone: client?.phone ?? '',
    alternate_phone: client?.alternate_phone ?? '',
    email: client?.email ?? '',
    address: client?.address ?? '',
    city: client?.city ?? '',
    state: client?.state ?? '',
    pincode: client?.pincode ?? '',
    preferred_locale: client?.preferred_locale ?? locale,
    internal_notes: client?.internal_notes ?? '',
  }
}

/** Add (/advocate/clients/new) or edit (/advocate/clients/:uuid/edit) a client. */
export function ClientFormPage() {
  const { uuid } = useParams()
  const query = useClient(uuid ?? '')
  if (!uuid) return <ClientForm />
  if (!query.data) return <QueryState skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  return <ClientForm client={query.data.client} />
}

function ClientForm({ client }: { client?: Client }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState(() => initialInput(client, i18n.resolvedLanguage))
  const save = useSaveClient(client?.uuid)
  const errors = fieldErrors(save.error)
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'))

  const bind = (key: keyof ClientInput) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
    error: errors[key],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        type: form.type as ClientInput['type'],
        name: form.name.trim(),
        phone: blank(form.phone),
        alternate_phone: blank(form.alternate_phone),
        email: blank(form.email),
        address: blank(form.address),
        city: blank(form.city),
        state: blank(form.state),
        pincode: blank(form.pincode),
        preferred_locale: form.preferred_locale,
        internal_notes: blank(form.internal_notes),
      },
      {
        onSuccess: (data) => {
          toast.show({ title: client ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
          void navigate(paths.advocate.client(data.client.uuid))
        },
      },
    )
  }

  const back = client ? paths.advocate.client(client.uuid) : paths.advocate.clients

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="client-form">
      <PageHeader
        title={client ? t('practice.clients.editTitle') : t('practice.clients.newTitle')}
        description={t('practice.clients.formDescription')}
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
        <CardHeader title={t('practice.clients.sectionIdentity')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('practice.clients.name')} required autoComplete="off" {...bind('name')} />
          <Select label={t('practice.clients.type')} {...bind('type')}>
            {CLIENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`practice.clientType.${type}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.clients.language')} hint={t('practice.clients.languageHint')} {...bind('preferred_locale')}>
            {SUPPORTED_LOCALES.map((locale) => (
              <option key={locale.code} value={locale.code}>
                {locale.nativeName}
              </option>
            ))}
          </Select>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.clients.sectionContact')} description={t('practice.clients.contactHint')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('practice.clients.phone')} type="tel" inputMode="tel" autoComplete="off" {...bind('phone')} />
          <Input label={t('practice.clients.alternatePhone')} type="tel" inputMode="tel" autoComplete="off" {...bind('alternate_phone')} />
          <Input label={t('practice.clients.email')} type="email" autoComplete="off" className="sm:col-span-2" {...bind('email')} />
          <Textarea label={t('practice.clients.address')} rows={2} className="sm:col-span-2" {...bind('address')} />
          <Input label={t('practice.clients.city')} {...bind('city')} />
          <Input label={t('practice.clients.state')} {...bind('state')} />
          <Input label={t('practice.clients.pincode')} inputMode="numeric" maxLength={6} {...bind('pincode')} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('practice.clients.internalNotes')} description={t('practice.clients.internalNotesHint')} />
        <CardBody>
          <Textarea label={t('practice.clients.internalNotes')} hideLabel rows={4} {...bind('internal_notes')} />
        </CardBody>
      </Card>

      <FormActions sticky>
        <ButtonLink to={back} variant="secondary">
          {t('practice.cancel')}
        </ButtonLink>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {client ? t('practice.saveChanges') : t('practice.clients.add')}
        </Button>
      </FormActions>
    </form>
  )
}
