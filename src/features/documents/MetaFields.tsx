import { useId, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Select, Textarea } from '@/components/ui'
import { useDocumentTags } from './queries'
import type { MetaValues } from './forms'
import { ACCESS_LEVELS, DOCUMENT_CATEGORIES, type AccessLevel, type DocumentCategory, type DocumentFolder } from './types'

const MAX_TAGS = 10
const MAX_TAG_LENGTH = 40

/** Tag entry: type and press Enter or comma; suggestions come from tags already used in the practice. */
export function TagInput({ value, onChange, error }: { value: string[]; onChange: (tags: string[]) => void; error?: string }) {
  const { t } = useTranslation()
  const id = useId()
  const listId = useId()
  const [draft, setDraft] = useState('')
  const suggestions = useDocumentTags().data ?? []

  const add = (raw: string) => {
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH)
    if (tag === '' || value.length >= MAX_TAGS || value.some((v) => v.toLowerCase() === tag.toLowerCase())) {
      setDraft('')
      return
    }
    onChange([...value, tag])
    setDraft('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add(draft)
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {t('documents.fields.tags')}
      </label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-control border border-border bg-surface px-2 py-1.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-sm bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
            {tag}
            <button type="button" onClick={() => onChange(value.filter((v) => v !== tag))} aria-label={t('documents.tags.remove', { tag })} className="rounded-sm hover:text-primary-hover">
              <X size={12} aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          list={listId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(draft)}
          disabled={value.length >= MAX_TAGS}
          placeholder={value.length === 0 ? t('documents.tags.placeholder') : ''}
          aria-describedby={`${id}-hint`}
          className="min-w-24 flex-1 bg-transparent py-1 text-sm text-foreground placeholder:text-muted focus:outline-none"
        />
        <datalist id={listId}>
          {suggestions.filter((s) => !value.includes(s)).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      <p id={`${id}-hint`} className={error ? 'text-xs font-medium text-danger-strong' : 'text-xs text-muted'}>
        {error ?? t('documents.tags.hint', { max: MAX_TAGS })}
      </p>
    </div>
  )
}

/** Category, folder, visibility, tags and description: shared by upload, scan and edit forms. */
export function MetaFields({
  values,
  onChange,
  folders,
  errors = {},
  canChangeAccess = true,
}: {
  values: MetaValues
  onChange: (values: MetaValues) => void
  folders: DocumentFolder[]
  errors?: Record<string, string>
  canChangeAccess?: boolean
}) {
  const { t } = useTranslation()
  const set = <K extends keyof MetaValues>(key: K, value: MetaValues[K]) => onChange({ ...values, [key]: value })

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Select
        label={t('documents.fields.category')}
        value={values.category}
        onChange={(e) => set('category', e.target.value as DocumentCategory)}
        error={errors.category}
        required
      >
        <option value="">{t('documents.fields.choose')}</option>
        {DOCUMENT_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {t(`documents.category.${c}`)}
          </option>
        ))}
      </Select>
      <Select label={t('documents.fields.folder')} value={values.folder} onChange={(e) => set('folder', e.target.value)} error={errors.folder}>
        <option value="">{t('documents.folders.unfiled')}</option>
        {folders.map((f) => (
          <option key={f.uuid} value={f.uuid}>
            {f.name}
          </option>
        ))}
      </Select>
      <Select
        label={t('documents.fields.access')}
        value={values.access_level}
        onChange={(e) => set('access_level', e.target.value as AccessLevel)}
        hint={t(`documents.access.${values.access_level}Hint`)}
        error={errors.access_level}
        disabled={!canChangeAccess}
      >
        {ACCESS_LEVELS.map((level) => (
          <option key={level} value={level}>
            {t(`documents.access.${level}`)}
          </option>
        ))}
      </Select>
      <TagInput value={values.tags} onChange={(tags) => set('tags', tags)} error={errors.tags} />
      <Textarea
        label={t('documents.fields.description')}
        value={values.description}
        onChange={(e) => set('description', e.target.value)}
        rows={3}
        maxLength={2000}
        error={errors.description}
        className="sm:col-span-2"
      />
    </div>
  )
}
