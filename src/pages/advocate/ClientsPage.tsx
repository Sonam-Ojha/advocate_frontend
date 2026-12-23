import { ChevronRight, Search, UserPlus, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Avatar, ButtonLink, Card, EmptyState, PageHeader, Pagination, Select, SearchField, useFilterPanel } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { ArchivedBadge, ListToolbar, PortalBadge, QueryState } from '@/features/practice/components'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { useClients } from '@/features/practice/queries'
import { paths } from '@/routes/paths'

const KEYS = ['q', 'state', 'portal', 'sort'] as const

/** Advocate: client list with search, filters and pagination (phones: stacked rows; tablet/desktop: columns). */
export function ClientsPage() {
  const { t } = useTranslation()
  const filterPanel = useFilterPanel('clients-filters')
  const { can } = useCurrentPractice()
  const { values, page, set, setPage } = useListParams(KEYS, { state: 'active', sort: 'name' })
  const [search, setSearch] = useState(values.q)
  const q = useDebouncedValue(search)
  useEffect(() => {
    if (q !== values.q) set('q', q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [q])

  const query = useClients({ q: values.q, state: values.state, portal: values.portal, sort: values.sort, page })
  const data = query.data
  const filtered = Boolean(values.q || values.portal || values.state !== 'active')

  return (
    <div className="flex flex-col gap-6" data-testid="clients-page">
      <PageHeader
        title={t('practice.clients.title')}
        actions={
          <>
            {filterPanel.button}
            {can('cases.manage') ? (
              <ButtonLink to={paths.advocate.newClient} icon={UserPlus}>
                {t('practice.clients.add')}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {filterPanel.wrap(
        <ListToolbar>
          <SearchField
            showLabel
            label={t('practice.clients.search')}
            placeholder={t('practice.clients.searchPlaceholder')}
            value={search}
            onChange={setSearch}
            className="sm:col-span-2 lg:min-w-72 lg:flex-1"
          />
          <Select label={t('practice.filters.state')} value={values.state} onChange={(e) => set('state', e.target.value)}>
            <option value="active">{t('practice.filters.stateActive')}</option>
            <option value="archived">{t('practice.filters.stateArchived')}</option>
            <option value="all">{t('practice.filters.stateAll')}</option>
          </Select>
          <Select label={t('practice.filters.portal')} value={values.portal} onChange={(e) => set('portal', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            <option value="linked">{t('practice.portal.linked')}</option>
            <option value="invited">{t('practice.portal.invited')}</option>
            <option value="none">{t('practice.portal.none')}</option>
          </Select>
          <Select label={t('practice.filters.sort')} value={values.sort} onChange={(e) => set('sort', e.target.value)}>
            <option value="name">{t('practice.filters.sortName')}</option>
            <option value="recent">{t('practice.filters.sortRecent')}</option>
            <option value="created">{t('practice.filters.sortCreated')}</option>
          </Select>
        </ListToolbar>
      )}

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('practice.clients.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState
                icon={Users}
                title={t('practice.clients.emptyTitle')}
                description={t('practice.clients.emptyDescription')}
                action={
                  can('cases.manage') ? (
                    <ButtonLink to={paths.advocate.newClient} icon={UserPlus}>
                      {t('practice.clients.add')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            )
          ) : (
            <>
              <div
                aria-hidden
                className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_5rem_minmax(0,1fr)_1.5rem] gap-4 border-b border-border bg-surface-muted px-5 py-2.5 text-xs font-semibold tracking-wide text-muted-strong uppercase md:grid"
              >
                <span>{t('practice.clients.columnName')}</span>
                <span>{t('practice.clients.columnPhone')}</span>
                <span>{t('practice.clients.columnCases')}</span>
                <span>{t('practice.clients.columnPortal')}</span>
                <span />
              </div>
              <ul className="divide-y divide-border" aria-label={t('practice.clients.title')}>
                {data.items.map((client) => (
                  <li key={client.uuid}>
                    <Link
                      to={paths.advocate.client(client.uuid)}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_5rem_minmax(0,1fr)_1.5rem] md:gap-4"
                    >
                      <span className="flex min-w-0 items-center gap-3 max-md:contents">
                        <Avatar name={client.name} size="sm" />
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="line-clamp-2 min-w-0 font-medium break-words text-foreground">{client.name}</span>
                            {client.archived ? <ArchivedBadge /> : null}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            <span className="md:hidden">{client.phone ?? client.email ?? ''}</span>
                            <span className="hidden md:inline">{client.email ?? ''}</span>
                          </span>
                        </span>
                      </span>
                      <span className="hidden truncate text-sm text-foreground md:block">{client.phone ?? '—'}</span>
                      <span className="hidden text-sm text-foreground md:block">{client.cases_count ?? 0}</span>
                      <span className="hidden md:block">
                        <PortalBadge status={client.portal.status} />
                      </span>
                      <ChevronRight size={18} className="text-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      ) : null}

      {data ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}
