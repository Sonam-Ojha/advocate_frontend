import { Paperclip, Send, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, FormActions, IconButton, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { useCurrentPractice } from '@/features/chambers/practice'
import { useDocuments, useDocumentsConfig } from '@/features/documents/queries'
import { formatBytes } from '@/features/finance/format'
import { CasePicker } from '@/features/finance/pickers'
import { AdvocateSummary } from '@/features/network/components'
import { useAdvocate, useAdvocateSearch, useConnections, useSendReferral } from '@/features/network/queries'
import type { AdvocateCard } from '@/features/network/types'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useCase } from '@/features/practice/queries'
import { CASE_CATEGORIES, type CaseCategory } from '@/features/practice/types'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

const MAX_FILES = 10

/**
 * Advocate: refer a matter to another advocate. Nothing is sent until the advocate confirms that the
 * client has agreed to share it; documents are copied for the referral, never linked.
 */
export function ReferralFormPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const { can } = useCurrentPractice()
  const documentsConfig = useDocumentsConfig()
  const send = useSendReferral()
  const fileInput = useRef<HTMLInputElement>(null)

  const [advocateUuid, setAdvocateUuid] = useState(params.get('advocate') ?? '')
  const [caseUuid, setCaseUuid] = useState(can('cases.manage') ? (params.get('case') ?? '') : '')
  const [form, setForm] = useState({ title: '', case_reference: '', court: '', description: '', consent_note: '' })
  const [caseType, setCaseType] = useState<CaseCategory>('civil')
  const [filled, setFilled] = useState('')
  const [chosenDocuments, setChosenDocuments] = useState<string[]>([])
  const [files, setFiles] = useState<File[]>([])
  const [consent, setConsent] = useState(false)
  const [local, setLocal] = useState<Record<string, string>>({})

  const linked = useCase(caseUuid)
  const record = linked.data?.case
  // A chosen case fills the matter's details once; the advocate can still change every field.
  if (record && filled !== record.uuid) {
    setFilled(record.uuid)
    setForm((current) => ({
      ...current,
      title: current.title || record.title,
      case_reference: current.case_reference || (record.case_number ?? ''),
      court: current.court || (record.court_name ?? ''),
    }))
    setCaseType(record.category)
    setChosenDocuments([])
  }

  const shareDocuments = can('documents.share')
  const caseDocuments = useDocuments({ case: caseUuid, state: 'active', sort: 'title', per_page: 50 }, caseUuid !== '' && shareDocuments)
  const shareable = (caseDocuments.data?.items ?? []).filter((document) => document.access_level !== 'restricted')

  const errors = { ...fieldErrors(send.error), ...local }
  const message = requestError(send.error, t)
  const fileError = errors.files ?? errors['files.0'] ?? errors.documents ?? errors['documents.0']
  const attached = chosenDocuments.length + files.length

  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value })),
    error: errors[key],
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (advocateUuid === '') problems.advocate = t('referrals.form.advocateRequired')
    if (form.title.trim().length < 3) problems.title = t('referrals.form.titleRequired')
    if (form.description.trim().length < 10) problems.description = t('referrals.form.descriptionRequired')
    if (!consent) problems.consent_confirmed = t('referrals.form.consentRequired')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    send.mutate(
      {
        input: {
          advocate: advocateUuid,
          title: form.title.trim(),
          case_type: caseType,
          description: form.description.trim(),
          case_reference: form.case_reference.trim() || null,
          court: form.court.trim() || null,
          consent_confirmed: true,
          consent_note: form.consent_note.trim() || null,
          case: caseUuid || null,
          documents: caseUuid ? chosenDocuments : [],
        },
        files,
      },
      {
        onSuccess: (referral) => {
          toast.show({ title: t('ui.feedback.sent'), tone: 'success' })
          void navigate(paths.advocate.referral(referral.uuid), { replace: true })
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-6" data-testid="referral-form">
      <PageHeader
        breadcrumbs={[
          { label: t('network.title'), to: paths.advocate.network() },
          { label: t('referrals.title'), to: paths.advocate.referrals() },
        ]}
        title={t('referrals.form.title')}
        description={t('referrals.form.description_page')}
      />
      <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-6">
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}

        <Card>
          <CardHeader title={t('referrals.form.sectionAdvocate')} description={t('referrals.form.advocateHint')} />
          <CardBody>
            <Recipient value={advocateUuid} onChange={setAdvocateUuid} error={errors.advocate} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('referrals.form.sectionMatter')} description={t('referrals.form.matterHint')} />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {can('cases.manage') ? (
              <div className="sm:col-span-2">
                <CasePicker
                  value={caseUuid}
                  onChange={(uuid) => {
                    setCaseUuid(uuid)
                    if (uuid === '') setChosenDocuments([])
                  }}
                  label={t('referrals.form.linkedCase')}
                  error={errors.case}
                />
                <p className="mt-1 text-xs text-muted">{t('referrals.form.linkedCaseHint')}</p>
              </div>
            ) : null}
            <Input label={t('referrals.form.matterTitle')} required maxLength={200} className="sm:col-span-2" {...bind('title')} />
            <Select label={t('referrals.form.caseType')} value={caseType} error={errors.case_type} onChange={(event) => setCaseType(event.target.value as CaseCategory)}>
              {CASE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t(`practice.category.${category}`)}
                </option>
              ))}
            </Select>
            <Input label={t('referrals.form.caseReference')} hint={t('referrals.form.caseReferenceHint')} maxLength={120} {...bind('case_reference')} />
            <Input label={t('referrals.form.court')} maxLength={200} className="sm:col-span-2" {...bind('court')} />
            <Textarea label={t('referrals.form.description')} hint={t('referrals.form.descriptionHint')} required rows={6} maxLength={5000} className="sm:col-span-2" {...bind('description')} />
          </CardBody>
        </Card>

        <Card data-testid="referral-attachments">
          <CardHeader
            title={t('referrals.form.sectionDocuments')}
            description={t('referrals.form.documentsHint', { max: MAX_FILES, size: documentsConfig.max_upload_mb })}
          />
          <CardBody className="flex flex-col gap-4">
            {fileError ? (
              <Alert tone="danger" role="alert">
                {fileError}
              </Alert>
            ) : null}
            {caseUuid !== '' ? (
              shareDocuments ? (
                <fieldset>
                  <legend className="text-sm font-medium text-foreground">{t('referrals.form.caseDocuments')}</legend>
                  {shareable.length === 0 ? (
                    <p className="mt-1 text-sm text-muted">{t(caseDocuments.isPending ? 'practice.loading' : 'referrals.form.noCaseDocuments')}</p>
                  ) : (
                    <div className="mt-2 flex flex-col gap-2">
                      {shareable.map((document) => (
                        <Checkbox
                          key={document.uuid}
                          label={document.title}
                          checked={chosenDocuments.includes(document.uuid)}
                          disabled={!chosenDocuments.includes(document.uuid) && attached >= MAX_FILES}
                          onChange={(event) =>
                            setChosenDocuments((current) => (event.target.checked ? [...current, document.uuid] : current.filter((uuid) => uuid !== document.uuid)))
                          }
                        />
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-xs text-muted">{t('referrals.form.restrictedNote')}</p>
                </fieldset>
              ) : (
                <p className="text-sm text-muted">{t('referrals.form.noSharePermission')}</p>
              )
            ) : null}

            <div>
              <input
                ref={fileInput}
                type="file"
                multiple
                className="sr-only"
                aria-label={t('referrals.form.upload')}
                data-testid="referral-file-input"
                accept={documentsConfig.allowed_extensions.map((extension) => `.${extension}`).join(',')}
                onChange={(event) => {
                  const picked = Array.from(event.target.files ?? [])
                  setFiles((current) => [...current, ...picked].slice(0, Math.max(0, MAX_FILES - chosenDocuments.length)))
                  event.target.value = ''
                }}
              />
              <Button variant="secondary" icon={Upload} disabled={attached >= MAX_FILES} onClick={() => fileInput.current?.click()}>
                {t('referrals.form.upload')}
              </Button>
            </div>
            {files.length > 0 ? (
              <ul className="divide-y divide-border">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center gap-3 py-2">
                    <Paperclip size={16} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">{file.name}</span>
                    <span className="text-xs text-muted">{formatBytes(file.size)}</span>
                    <IconButton icon={Trash2} label={t('referrals.form.removeFile', { name: file.name })} onClick={() => setFiles((current) => current.filter((_, position) => position !== index))} />
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-xs text-muted">{t('referrals.form.lockedUntilAccepted')}</p>
          </CardBody>
        </Card>

        <Card data-testid="referral-consent-card">
          <CardHeader title={t('referrals.form.sectionConsent')} />
          <CardBody className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-control bg-warning-soft p-3 text-sm text-foreground">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-warning-strong" aria-hidden />
              <p>{t('referrals.form.consentExplain')}</p>
            </div>
            <Checkbox label={t('referrals.form.consent')} checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            {errors.consent_confirmed ? (
              <p className="text-xs font-medium text-danger-strong" role="alert">
                {errors.consent_confirmed}
              </p>
            ) : null}
            <Input label={t('referrals.form.consentNote')} hint={t('referrals.form.consentNoteHint')} maxLength={300} {...bind('consent_note')} />
          </CardBody>
        </Card>

        <FormActions sticky>
          <ButtonLink to={paths.advocate.referrals()} variant="secondary">
            {t('practice.cancel')}
          </ButtonLink>
          <Button type="submit" icon={Send} loading={send.isPending}>
            {t('referrals.form.send')}
          </Button>
        </FormActions>
      </form>
    </div>
  )
}

/** The advocate who receives the referral: one of my connections, or anyone listed in the directory. */
function Recipient({ value, onChange, error }: { value: string; onChange: (uuid: string) => void; error?: string }) {
  const { t } = useTranslation()
  const chosen = useAdvocate(value)
  const connections = useConnections('connections', 1)
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search.trim())
  const results = useAdvocateSearch({ q }, value === '' && q.length >= 2)
  const connected = (connections.data?.items ?? []).map((connection) => connection.advocate)

  if (value !== '') {
    return (
      <div className="flex flex-wrap items-center gap-3" data-testid="referral-recipient">
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          {chosen.data ? (
            <AdvocateSummary advocate={chosen.data} linked={false} />
          ) : (
            <p className="text-sm text-muted">{t(chosen.isError ? 'referrals.form.advocateUnavailable' : 'practice.loading')}</p>
          )}
        </div>
        <Button variant="ghost" size="sm" icon={X} onClick={() => onChange('')}>
          {t('referrals.form.changeAdvocate')}
        </Button>
      </div>
    )
  }

  const option = (advocate: AdvocateCard) => (
    <li key={advocate.uuid} className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <AdvocateSummary advocate={advocate} linked={false} />
      </div>
      <Button variant="secondary" size="sm" onClick={() => onChange(advocate.uuid)}>
        {t('referrals.form.choose')}
      </Button>
    </li>
  )

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p className="text-xs font-medium text-danger-strong" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <h3 className="text-sm font-semibold text-foreground">{t('referrals.form.fromConnections')}</h3>
        {connected.length === 0 ? (
          <p className="mt-1 text-sm text-muted">{t(connections.isPending ? 'practice.loading' : 'referrals.form.noConnections')}</p>
        ) : (
          <ul className="divide-y divide-border" data-testid="recipient-connections">
            {connected.map(option)}
          </ul>
        )}
      </div>
      <div>
        <Input
          type="search"
          label={t('referrals.form.searchAdvocates')}
          placeholder={t('network.search.namePlaceholder')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {q.length >= 2 && results.data ? (
          results.data.items.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t('network.search.noMatches')}</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="recipient-results">
              {results.data.items.map(option)}
            </ul>
          )
        ) : null}
      </div>
    </div>
  )
}
