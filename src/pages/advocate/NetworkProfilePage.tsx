import { ImagePlus, Plus, Save, Trash2, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, Checkbox, FormActions, Input, PageHeader, Select, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { AdvocateAvatar } from '@/features/network/components'
import { useOwnNetworkProfile, useProfilePhoto, useSaveNetworkProfile } from '@/features/network/queries'
import { AVAILABILITIES, CONTACT_VISIBILITIES, type AdvocateAvailability, type ContactVisibility, type OwnNetworkProfile } from '@/features/network/types'
import { QueryState } from '@/features/practice/components'
import { uploadLimitText, uploadSizeProblem, useUploadLimitMb } from '@/features/system/uploads'
import { CASE_CATEGORIES, type CaseCategory } from '@/features/practice/types'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

const MAX_ITEMS = 12

/** Advocate: the professional profile other advocates see, with its privacy controls. */
export function NetworkProfilePage() {
  const { t } = useTranslation()
  const query = useOwnNetworkProfile()

  return (
    <div className="flex flex-col gap-6" data-testid="network-profile">
      <PageHeader
        breadcrumbs={[{ label: t('network.title'), to: paths.advocate.network() }]}
        title={t('network.profile.title')}
        description={t('network.profile.description')}
      />
      {!query.data ? <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} skeleton="form" /> : <ProfileForm profile={query.data} />}
    </div>
  )
}

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/** A short list of text values (courts, qualifications, languages) with add and remove. */
function TextList({
  label,
  hint,
  placeholder,
  values,
  onChange,
  error,
  maxLength,
}: {
  label: string
  hint?: string
  placeholder?: string
  values: string[]
  onChange: (values: string[]) => void
  error?: string
  maxLength: number
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const add = () => {
    const value = draft.trim()
    if (value === '' || values.length >= MAX_ITEMS || values.some((item) => item.toLowerCase() === value.toLowerCase())) return
    onChange([...values, value])
    setDraft('')
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <Input
          label={label}
          hint={hint}
          placeholder={placeholder}
          maxLength={maxLength}
          value={draft}
          error={error}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button variant="secondary" icon={Plus} onClick={add} disabled={draft.trim() === '' || values.length >= MAX_ITEMS} className={hint || error ? 'mb-6' : undefined}>
          {t('network.profile.add')}
        </Button>
      </div>
      {values.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {values.map((value) => (
            <li key={value} className="inline-flex max-w-full items-center gap-1 rounded-sm bg-primary-soft py-0.5 pr-1 pl-2 text-xs font-medium text-primary">
              <span className="truncate">{value}</span>
              <button
                type="button"
                aria-label={t('network.profile.removeItem', { item: value })}
                className="inline-flex size-6 items-center justify-center rounded-sm hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
                onClick={() => onChange(values.filter((item) => item !== value))}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function ProfileForm({ profile }: { profile: OwnNetworkProfile }) {
  const { t } = useTranslation()
  const save = useSaveNetworkProfile()
  const photo = useProfilePhoto()
  const fileInput = useRef<HTMLInputElement>(null)
  // Phase 19 (D6): the photo limit set in the console (2 MB until the config arrives); checked before sending, the server decides.
  const photoMb = useUploadLimitMb('photo', 2)
  const [photoProblem, setPhotoProblem] = useState<string | null>(null)
  const [form, setForm] = useState({
    headline: profile.headline ?? '',
    about: profile.about ?? '',
    city: profile.city ?? '',
    state: profile.state ?? '',
    practicing_since: profile.practicing_since ? String(profile.practicing_since) : '',
    availability_note: profile.availability_note ?? '',
    office_address: profile.office_address ?? '',
    contact_phone: profile.contact_phone ?? '',
    contact_email: profile.contact_email ?? '',
  })
  const [listed, setListed] = useState(profile.is_listed)
  const [availability, setAvailability] = useState<AdvocateAvailability>(profile.availability)
  const [phoneVisibility, setPhoneVisibility] = useState<ContactVisibility>(profile.phone_visibility)
  const [emailVisibility, setEmailVisibility] = useState<ContactVisibility>(profile.email_visibility)
  const [areas, setAreas] = useState<CaseCategory[]>(profile.practice_areas)
  const [courts, setCourts] = useState(profile.courts)
  const [qualifications, setQualifications] = useState(profile.qualifications)
  const [languages, setLanguages] = useState(profile.languages)
  const [saved, setSaved] = useState<string | null>(null)
  const toast = useToast()
  const [local, setLocal] = useState<Record<string, string>>({})

  const errors = { ...fieldErrors(save.error), ...local }
  const message = requestError(save.error, t) ?? requestError(photo.upload.error, t) ?? requestError(photo.remove.error, t)
  const photoError = photoProblem ?? fieldErrors(photo.upload.error).photo
  const thisYear = new Date().getFullYear()

  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) => {
      setSaved(null)
      setForm((current) => ({ ...current, [key]: event.target.value }))
    },
    error: errors[key],
  })
  const toggleArea = (area: CaseCategory) => {
    setSaved(null)
    setAreas((current) => (current.includes(area) ? current.filter((item) => item !== area) : [...current, area]))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    const year = form.practicing_since.trim()
    if (year !== '' && (!/^\d{4}$/.test(year) || Number(year) < 1950 || Number(year) > thisYear)) {
      problems.practicing_since = t('network.profile.yearInvalid', { max: thisYear })
    }
    if (listed && (form.city.trim() === '' || form.state.trim() === '' || areas.length === 0)) problems.is_listed = t('network.profile.listingNeeds')
    setLocal(problems)
    if (Object.keys(problems).length > 0) return
    save.mutate(
      {
        is_listed: listed,
        headline: blank(form.headline),
        about: blank(form.about),
        city: blank(form.city),
        state: blank(form.state),
        practicing_since: year === '' ? null : Number(year),
        availability,
        availability_note: blank(form.availability_note),
        office_address: blank(form.office_address),
        contact_phone: blank(form.contact_phone),
        contact_email: blank(form.contact_email),
        phone_visibility: phoneVisibility,
        email_visibility: emailVisibility,
        practice_areas: areas,
        courts,
        qualifications,
        languages,
      },
      {
        onSuccess: (result) => {
          setSaved(result.message ?? null)
          toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
        },
      },
    )
  }

  const visibility = (label: string, value: ContactVisibility, onChange: (value: ContactVisibility) => void, error?: string) => (
    <Select
      label={label}
      value={value}
      error={error}
      onChange={(event) => {
        setSaved(null)
        onChange(event.target.value as ContactVisibility)
      }}
    >
      {CONTACT_VISIBILITIES.map((option) => (
        <option key={option} value={option}>
          {t(`network.visibility.${option}`)}
        </option>
      ))}
    </Select>
  )

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : saved ? (
        <Alert tone="success" role="status">
          {saved}
        </Alert>
      ) : null}

      <Card>
        <CardHeader title={t('network.profile.sectionListing')} description={t('network.profile.listingHint')} />
        <CardBody className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <AdvocateAvatar advocate={profile} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground">{profile.name}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                {t('network.profile.verification')}
                <Badge tone={profile.verification.verified ? 'success' : 'neutral'} data-testid="own-verification">
                  {t(`network.verification.${profile.verification.status}`)}
                </Badge>
              </p>
              <p className="text-xs text-muted">{t('network.profile.verificationHint')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label={t('network.profile.uploadPhoto')}
                data-testid="photo-input"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  const problem = uploadSizeProblem(t, file, photoMb)
                  setPhotoProblem(problem)
                  if (!problem) photo.upload.mutate(file)
                }}
              />
              <Button variant="secondary" size="sm" icon={ImagePlus} loading={photo.upload.isPending} onClick={() => fileInput.current?.click()}>
                {t(profile.has_photo ? 'network.profile.changePhoto' : 'network.profile.uploadPhoto')}
              </Button>
              {profile.has_photo ? (
                <Button variant="ghost" size="sm" icon={Trash2} loading={photo.remove.isPending} onClick={() => photo.remove.mutate()}>
                  {t('network.profile.removePhoto')}
                </Button>
              ) : null}
              <p className="basis-full text-xs text-muted" data-testid="photo-limit">
                {uploadLimitText(t, photoMb)}
              </p>
            </div>
          </div>
          {photoError ? (
            <Alert tone="danger" role="alert">
              {photoError}
            </Alert>
          ) : null}
          <Checkbox
            label={t('network.profile.listed')}
            checked={listed}
            onChange={(event) => {
              setSaved(null)
              setListed(event.target.checked)
            }}
          />
          {errors.is_listed ? (
            <p className="text-xs font-medium text-danger-strong" role="alert">
              {errors.is_listed}
            </p>
          ) : (
            <p className="text-xs text-muted">{t('network.profile.listedHint')}</p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('network.profile.sectionAbout')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label={t('network.profile.headline')} hint={t('network.profile.headlineHint')} maxLength={160} className="sm:col-span-2" {...bind('headline')} />
          <Input label={t('network.search.city')} maxLength={100} {...bind('city')} />
          <Input label={t('network.search.state')} maxLength={100} {...bind('state')} />
          <Input label={t('network.profile.practisingSince')} hint={t('network.profile.practisingSinceHint')} inputMode="numeric" maxLength={4} {...bind('practicing_since')} />
          <Select
            label={t('network.search.availability')}
            value={availability}
            error={errors.availability}
            onChange={(event) => {
              setSaved(null)
              setAvailability(event.target.value as AdvocateAvailability)
            }}
          >
            {AVAILABILITIES.map((option) => (
              <option key={option} value={option}>
                {t(`network.availability.${option}`)}
              </option>
            ))}
          </Select>
          <Input label={t('network.profile.availabilityNote')} hint={t('network.profile.availabilityNoteHint')} maxLength={160} className="sm:col-span-2" {...bind('availability_note')} />
          <Textarea label={t('network.profile.about')} maxLength={2000} rows={5} className="sm:col-span-2" {...bind('about')} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('network.profile.sectionPractice')} />
        <CardBody className="flex flex-col gap-5">
          <fieldset>
            <legend className="text-sm font-medium text-foreground">{t('network.profile.practiceAreas')}</legend>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {CASE_CATEGORIES.map((area) => (
                <Checkbox key={area} label={t(`practice.category.${area}`)} checked={areas.includes(area)} onChange={() => toggleArea(area)} />
              ))}
            </div>
            {errors.practice_areas ? <p className="mt-1 text-xs font-medium text-danger-strong">{errors.practice_areas}</p> : null}
          </fieldset>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <TextList
              label={t('network.profile.courts')}
              placeholder={t('network.search.courtPlaceholder')}
              values={courts}
              maxLength={200}
              error={errors.courts}
              onChange={(values) => {
                setSaved(null)
                setCourts(values)
              }}
            />
            <TextList
              label={t('network.profile.qualifications')}
              placeholder={t('network.profile.qualificationsPlaceholder')}
              values={qualifications}
              maxLength={200}
              error={errors.qualifications}
              onChange={(values) => {
                setSaved(null)
                setQualifications(values)
              }}
            />
            <TextList
              label={t('network.profile.languages')}
              values={languages}
              maxLength={60}
              error={errors.languages}
              onChange={(values) => {
                setSaved(null)
                setLanguages(values)
              }}
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('network.profile.sectionContact')} description={t('network.profile.contactHint')} />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t('network.profile.phone')}
            hint={t('network.profile.accountFallback', { value: profile.account_phone ?? t('network.profile.none') })}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            maxLength={20}
            {...bind('contact_phone')}
          />
          {visibility(t('network.profile.phoneVisibility'), phoneVisibility, setPhoneVisibility, errors.phone_visibility)}
          <Input
            label={t('network.profile.email')}
            hint={t('network.profile.accountFallback', { value: profile.account_email ?? t('network.profile.none') })}
            type="email"
            autoComplete="off"
            maxLength={190}
            {...bind('contact_email')}
          />
          {visibility(t('network.profile.emailVisibility'), emailVisibility, setEmailVisibility, errors.email_visibility)}
          <Textarea label={t('network.profile.officeAddress')} hint={t('network.profile.officeAddressHint')} rows={3} maxLength={300} className="sm:col-span-2" {...bind('office_address')} />
        </CardBody>
      </Card>

      <FormActions sticky>
        <ButtonLink to={paths.advocate.networkAdvocate(profile.uuid)} variant="secondary">
          {t('network.profile.preview')}
        </ButtonLink>
        <Button type="submit" icon={Save} loading={save.isPending}>
          {t('network.profile.save')}
        </Button>
      </FormActions>
    </form>
  )
}
