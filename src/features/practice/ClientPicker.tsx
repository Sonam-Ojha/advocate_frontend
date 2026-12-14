import { Plus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Input } from '@/components/ui'
import { useDebouncedValue } from './hooks'
import { useClients } from './queries'

export interface PickedClient {
  uuid: string
  name: string
}

/**
 * Select one or more of the practice's (active) clients for a case: search,
 * then add; selected clients show as removable chips.
 */
export function ClientPicker({ value, onChange, error }: { value: PickedClient[]; onChange: (next: PickedClient[]) => void; error?: string }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const q = useDebouncedValue(search, 250)
  const results = useClients({ q, state: 'active', sort: 'name', per_page: 8 })
  const listId = useId()
  const chosen = new Set(value.map((c) => c.uuid))
  const options = (results.data?.items ?? []).filter((c) => !chosen.has(c.uuid))

  return (
    <div className="flex flex-col gap-3">
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={t('practice.cases.selectedClients')}>
          {value.map((client) => (
            <li key={client.uuid}>
              <Badge tone="primary" className="gap-1.5 py-1 pr-1 text-sm">
                {client.name}
                <button
                  type="button"
                  aria-label={t('practice.cases.removeClient', { name: client.name })}
                  className="inline-flex size-6 items-center justify-center rounded-sm hover:bg-primary/10"
                  onClick={() => onChange(value.filter((c) => c.uuid !== client.uuid))}
                >
                  <X size={14} aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        type="search"
        label={t('practice.cases.findClient')}
        placeholder={t('practice.clients.searchPlaceholder')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        error={error}
        aria-controls={listId}
      />
      <ul id={listId} className="flex flex-col divide-y divide-border rounded-control border border-border" aria-label={t('practice.cases.clientResults')}>
        {options.length === 0 ? (
          <li className="px-3 py-2.5 text-sm text-muted">{results.isFetching ? t('practice.loading') : t('practice.cases.noClientResults')}</li>
        ) : (
          options.map((client) => (
            <li key={client.uuid}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none"
                onClick={() => onChange([...value, { uuid: client.uuid, name: client.name }])}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{client.name}</span>
                  <span className="block truncate text-xs text-muted">{client.phone ?? client.email ?? ''}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-primary">
                  <Plus size={16} aria-hidden />
                  {t('practice.cases.addClient')}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}
