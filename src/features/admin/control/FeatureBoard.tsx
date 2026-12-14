import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Checkbox, FormActions, Input, Select, Textarea } from '@/components/ui'
import type { Tone } from '@/components/ui'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { AUDIENCES } from './constants'
import type { AdminFeatureRequest, FeatureAudience, FeatureRequestStatus } from './types'


const STATUS_TONES: Record<FeatureRequestStatus, Tone> = {
  open: 'primary',
  planned: 'accent',
  in_progress: 'warning',
  released: 'success',
  declined: 'neutral',
  merged: 'neutral',
}

export function BoardStatusBadge({ status }: { status: FeatureRequestStatus }) {
  const { t } = useTranslation()
  return <Badge tone={STATUS_TONES[status]}>{t(`adminControl.board.statuses.${status}`)}</Badge>
}


export interface FeatureRequestInput {
  title_en: string
  title_hi: string | null
  description_en: string | null
  description_hi: string | null
  audience: FeatureAudience
  coming_soon: boolean
  expected: string | null
}

interface FormProps {
  initial?: AdminFeatureRequest
  submitLabel: string
  pending: boolean
  error: unknown
  onSubmit: (input: FeatureRequestInput) => void
  onCancel: () => void
}

/** Create or edit a board item (English required, Hindi optional; the board shows Hindi to Hindi readers when it is set). */
export function FeatureRequestForm({ initial, submitLabel, pending, error, onSubmit, onCancel }: FormProps) {
  const { t } = useTranslation()
  const f = 'adminControl.board.fields'
  const [titleEn, setTitleEn] = useState(initial?.title_en ?? '')
  const [titleHi, setTitleHi] = useState(initial?.title_hi ?? '')
  const [descriptionEn, setDescriptionEn] = useState(initial?.description_en ?? '')
  const [descriptionHi, setDescriptionHi] = useState(initial?.description_hi ?? '')
  const [audience, setAudience] = useState<FeatureAudience>(initial?.audience ?? 'both')
  const [comingSoon, setComingSoon] = useState(initial?.coming_soon ?? false)
  const [expected, setExpected] = useState(initial?.expected ?? '')
  const errors = fieldErrors(error)
  const failure = formError(error, t('auth.genericError'), t('auth.networkError'))
  const blank = (value: string) => (value.trim() === '' ? null : value.trim())

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit({
      title_en: titleEn.trim(),
      title_hi: blank(titleHi),
      description_en: blank(descriptionEn),
      description_hi: blank(descriptionHi),
      audience,
      coming_soon: comingSoon,
      expected: blank(expected),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="feature-request-form">
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input label={t(`${f}.titleEn`)} value={titleEn} maxLength={200} onChange={(event) => setTitleEn(event.target.value)} error={errors.title_en} required />
        <Input label={t(`${f}.titleHi`)} value={titleHi} maxLength={200} lang="hi" onChange={(event) => setTitleHi(event.target.value)} error={errors.title_hi} />
        <Textarea label={t(`${f}.descriptionEn`)} value={descriptionEn} rows={3} maxLength={3000} onChange={(event) => setDescriptionEn(event.target.value)} error={errors.description_en} />
        <Textarea label={t(`${f}.descriptionHi`)} value={descriptionHi} rows={3} maxLength={3000} lang="hi" onChange={(event) => setDescriptionHi(event.target.value)} error={errors.description_hi} />
        <Select label={t(`${f}.audience`)} value={audience} onChange={(event) => setAudience(event.target.value as FeatureAudience)} error={errors.audience}>
          {AUDIENCES.map((value) => (
            <option key={value} value={value}>
              {t(`adminControl.board.audiences.${value}`)}
            </option>
          ))}
        </Select>
        <Input label={t(`${f}.expected`)} hint={t(`${f}.expectedHint`)} type="month" value={expected} onChange={(event) => setExpected(event.target.value)} error={errors.expected} />
      </div>
      <div className="flex flex-col gap-1">
        <Checkbox label={t(`${f}.comingSoon`)} checked={comingSoon} onChange={(event) => setComingSoon(event.target.checked)} />
        <p className="text-xs text-muted">{t(`${f}.comingSoonHint`)}</p>
      </div>
      <FormActions>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('adminControl.common.cancel')}
        </Button>
        <Button type="submit" loading={pending} disabled={titleEn.trim().length < 3}>
          {submitLabel}
        </Button>
      </FormActions>
    </form>
  )
}
