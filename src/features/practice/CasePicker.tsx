import { Briefcase, Check, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Input } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useDebouncedValue } from './hooks'
import { useCases } from './queries'

export interface PickedCase {
  uuid: string
  title: string
  case_number: string | null
  court_name?: string | null
  judge_name?: string | null
}

/**
 * Pick one of the advocate's active cases: search, then choose; the chosen
 * case shows as a card with "Change" (or "Remove" when optional).
 */
export function CasePicker({
  value,
  onChange,
  label,
  error,
  optional = false,
}: {
  value: PickedCase | null
  onChange: (next: PickedCase | null) => void
  label: string
  error?: string
  optional?: boolean
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search, 250)
  const results = useCases({ q, state: 'active', sort: 'recent', per_page: 8 }, value === null)
  const listId = useId()

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-primary/30 bg-primary-soft p-3" data-testid="picked-case">
          <span className="flex min-w-0 items-center gap-2">
            <Briefcase size={18} aria-hidden className="shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-foreground">{value.title}</span>
              {value.case_number || value.court_name ? (
                <span className="block truncate text-xs text-muted">{[value.case_number, value.court_name].filter(Boolean).join(' · ')}</span>
              ) : null}
            </span>
          </span>
          <Button variant="ghost" size="sm" icon={optional ? X : undefined} onClick={() => onChange(null)}>
            {optional ? t('casePicker.remove') : t('casePicker.change')}
          </Button>
        </div>
      </div>
    )
  }

  const options = results.data?.items ?? []
  return (
    <div className="flex flex-col gap-2">
      <Input
        type="search"
        label={label}
        placeholder={t('casePicker.placeholder')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        error={error}
        aria-controls={listId}
      />
      <ul id={listId} className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-control border border-border" aria-label={t('casePicker.results')}>
        {options.length === 0 ? (
          <li className="px-3 py-2.5 text-sm text-muted">{results.isFetching ? t('practice.loading') : t('casePicker.noResults')}</li>
        ) : (
          options.map((item) => (
            <li key={item.uuid}>
              <button
                type="button"
                className={cn(
                  'flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm',
                  'hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none',
                )}
                onClick={() =>
                  onChange({ uuid: item.uuid, title: item.title, case_number: item.case_number, court_name: item.court_name, judge_name: item.judge_name })
                }
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{item.title}</span>
                  <span className="block truncate text-xs text-muted">{[item.case_number, item.court_name].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-primary">
                  <Check size={16} aria-hidden />
                  {t('casePicker.choose')}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}
