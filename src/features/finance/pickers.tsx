import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input, Select } from '@/components/ui'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useCases, useClients } from '@/features/practice/queries'

/**
 * Chooses a client of the selected practice. The list is the server's (first 50 by name); the
 * search box narrows it for practices with more clients. `fixed` shows a client that cannot change.
 */
export function ClientPicker({
  value,
  onChange,
  error,
  required,
  disabled,
}: {
  value: string
  onChange: (uuid: string) => void
  error?: string
  required?: boolean
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search)
  const clients = useClients({ q, state: 'active', sort: 'name', per_page: 50 })
  const items = clients.data?.items ?? []
  const many = (clients.data?.pagination.total ?? 0) > items.length || q !== ''

  return (
    <div className="flex flex-col gap-2">
      {many && !disabled ? (
        <Input
          type="search"
          label={t('finance.pickers.searchClients')}
          hideLabel
          placeholder={t('finance.pickers.searchClients')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      ) : null}
      <Select
        label={t('finance.pickers.client')}
        value={value}
        required={required}
        disabled={disabled || clients.isPending}
        error={error}
        hint={clients.isError ? t('practice.loadError') : undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{clients.isPending ? t('practice.loading') : t('finance.pickers.chooseClient')}</option>
        {items.map((client) => (
          <option key={client.uuid} value={client.uuid}>
            {client.name}
          </option>
        ))}
      </Select>
    </div>
  )
}

/** Chooses a case: all active cases of the practice, or only those of one client. */
export function CasePicker({
  value,
  onChange,
  client,
  error,
  label,
  disabled,
}: {
  value: string
  onChange: (uuid: string) => void
  /** Limit the list to this client's cases. */
  client?: string
  error?: string
  label?: string
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const cases = useCases({ client, state: 'active', sort: 'title', per_page: 50 })
  const items = cases.data?.items ?? []

  return (
    <Select
      label={label ?? t('finance.pickers.case')}
      value={value}
      disabled={disabled || cases.isPending}
      error={error}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{t('finance.pickers.noCase')}</option>
      {items.map((item) => (
        <option key={item.uuid} value={item.uuid}>
          {item.case_number ? `${item.title} · ${item.case_number}` : item.title}
        </option>
      ))}
    </Select>
  )
}
