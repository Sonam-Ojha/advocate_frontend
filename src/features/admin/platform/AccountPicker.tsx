import { UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, SearchField, Spinner } from '@/components/ui'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useAccountSearch } from './queries'
import type { PickedAccount } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Picks an advocate or client account: by name, email or phone through the console search (the server decides which
 * accounts the admin may find and masks contact details), or by pasting the account ID (the server checks it).
 */
export function AccountPicker({
  label,
  value,
  onChange,
  error,
  testId = 'account-picker',
  only,
}: {
  label: string
  value: PickedAccount | null
  onChange: (account: PickedAccount | null) => void
  error?: string
  testId?: string
  /** Only this kind of account (e.g. advocates for complimentary access). */
  only?: 'advocate' | 'client'
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const query = useDebouncedValue(text.trim(), 300)
  const results = useAccountSearch(value ? '' : query)
  const pasted = UUID.test(text.trim())
  const found = (results.data ?? []).filter((account) => !only || account.type === only)

  if (value) {
    return (
      <div className="flex flex-col gap-1.5" data-testid={testId}>
        <span className="text-sm font-medium text-foreground">{label}</span>
        <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface px-3 py-2">
          <UserRound size={16} aria-hidden className="text-muted" />
          <div className="min-w-0 basis-full sm:flex-1">
            <p className="text-sm font-medium break-words text-foreground">{value.name}</p>
            {value.subtitle ? <p className="text-xs break-words text-muted">{value.subtitle}</p> : null}
          </div>
          <Badge tone="neutral">{t(`adminFeatures.picker.types.${value.type}`)}</Badge>
          <Button type="button" variant="ghost" size="sm" icon={X} onClick={() => onChange(null)}>
            {t('adminFeatures.picker.change')}
          </Button>
        </div>
        {error ? <p className="text-xs text-danger-strong">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <SearchField label={label} showLabel value={text} placeholder={t('adminFeatures.picker.placeholder')} onChange={setText} />
      <p className="text-xs text-muted">{t('adminFeatures.picker.hint')}</p>
      {pasted ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => onChange({ uuid: text.trim().toLowerCase(), name: text.trim().toLowerCase(), type: 'id', subtitle: null })}
        >
          {t('adminFeatures.picker.useId')}
        </Button>
      ) : null}
      {query.length >= 2 && !pasted ? (
        results.isPending ? (
          <div className="flex justify-center py-2 text-primary">
            <Spinner size={16} />
          </div>
        ) : results.isError ? (
          <p className="text-sm text-danger-strong">{t('adminFeatures.picker.error')}</p>
        ) : found.length === 0 ? (
          <p className="text-sm text-muted">{t('adminFeatures.picker.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border" aria-label={t('adminFeatures.picker.results')}>
            {found.map((account) => (
              <li key={account.uuid}>
                <button
                  type="button"
                  className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none"
                  onClick={() => {
                    setText('')
                    onChange(account)
                  }}
                >
                  <span className="font-medium text-foreground">{account.name}</span>
                  <span className="text-xs text-muted">
                    {t(`adminFeatures.picker.types.${account.type}`)}
                    {account.subtitle ? ` · ${account.subtitle}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {error ? <p className="text-xs text-danger-strong">{error}</p> : null}
    </div>
  )
}
