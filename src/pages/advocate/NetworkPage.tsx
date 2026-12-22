import { Handshake, Search, UserRoundCog, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, ButtonLink, Card, Checkbox, EmptyState, Input, PageHeader, Pagination, SearchField, Select, TabPanel, Tabs } from '@/components/ui'
import { isFeatureDisabled } from '@/features/network/format'
import { AdvocateSummary, ConnectionControls } from '@/features/network/components'
import { useAdvocateSearch, useConnections, useNetworkOverview } from '@/features/network/queries'
import { AVAILABILITIES, type AdvocateAvailability, type AdvocateCard, type ConnectionBox } from '@/features/network/types'
import { ListToolbar, QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { CASE_CATEGORIES, type CaseCategory } from '@/features/practice/types'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

type Tab = 'find' | 'connections' | 'requests'
const TABS: Tab[] = ['find', 'connections', 'requests']
const KEYS = ['tab', 'q', 'city', 'state', 'court', 'area', 'availability', 'verified', 'connected', 'box'] as const

/**
 * Advocate network (Phase 13): find other advocates by name, place, court and practice area,
 * connect with them and manage requests. Only advocates who chose to be listed appear in search.
 */
export function NetworkPage() {
  const { t } = useTranslation()
  const { values, page, set, setPage } = useListParams(KEYS)
  const tab: Tab = TABS.includes(values.tab as Tab) ? (values.tab as Tab) : 'find'
  const overview = useNetworkOverview()
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const label = t('network.tabsLabel')
  const done = (text: string) => setNotice({ tone: 'success', text })
  const failed = (error: unknown) => setNotice({ tone: 'danger', text: requestError(error, t) ?? t('practice.saveError') })

  if (overview.isError && isFeatureDisabled(overview.error)) {
    return (
      <div className="flex flex-col gap-6" data-testid="network-page">
        <PageHeader title={t('network.title')} />
        <Card>
          <EmptyState icon={Handshake} tone="neutral" title={t('network.disabled.title')} description={t('network.disabled.description')} />
        </Card>
      </div>
    )
  }

  const counts = overview.data?.connections
  const profile = overview.data?.profile

  return (
    <div className="flex flex-col gap-6" data-testid="network-page">
      <PageHeader
        title={t('network.title')}
        description={t('network.description')}
        actions={
          <>
            <ButtonLink to={paths.advocate.referrals()} variant="secondary" icon={Handshake}>
              {t('network.referrals')}
              {overview.data && overview.data.referrals.received_pending > 0 ? <Badge tone="warning">{overview.data.referrals.received_pending}</Badge> : null}
            </ButtonLink>
            <ButtonLink to={paths.advocate.networkProfile} icon={UserRoundCog}>
              {t('network.myProfile')}
            </ButtonLink>
          </>
        }
      />

      {profile && !profile.is_listed ? (
        <Alert tone="info" title={t('network.notListed.title')}>
          {t(profile.complete ? 'network.notListed.ready' : 'network.notListed.incomplete')}
        </Alert>
      ) : null}
      {notice ? (
        <Alert tone={notice.tone} role={notice.tone === 'danger' ? 'alert' : 'status'}>
          {notice.text}
        </Alert>
      ) : null}

      <Tabs
        label={label}
        value={tab}
        onChange={(value) => {
          setNotice(null)
          set('tab', value === 'find' ? '' : value)
        }}
        items={[
          { value: 'find', label: t('network.tabs.find') },
          { value: 'connections', label: t('network.tabs.connections'), count: counts?.connections },
          { value: 'requests', label: t('network.tabs.requests'), count: counts ? counts.received + counts.sent : undefined },
        ]}
      />
      <TabPanel label={label} value={tab} className="flex flex-col gap-4">
        {tab === 'find' ? (
          <FindTab values={values} page={page} set={set} setPage={setPage} areas={overview.data?.options.practice_areas ?? [...CASE_CATEGORIES]} onDone={done} onError={failed} />
        ) : null}
        {tab === 'connections' ? <ConnectionList box="connections" page={page} setPage={setPage} onDone={done} onError={failed} /> : null}
        {tab === 'requests' ? (
          <RequestsTab box={values.box === 'sent' ? 'sent' : 'received'} setBox={(box) => set('box', box === 'received' ? '' : box)} page={page} setPage={setPage} onDone={done} onError={failed} />
        ) : null}
      </TabPanel>
    </div>
  )
}

interface Feedback {
  onDone: (message: string) => void
  onError: (error: unknown) => void
}

function AdvocateRow({ advocate, note, onDone, onError }: { advocate: AdvocateCard; note?: string | null } & Feedback) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4" data-testid="advocate-row">
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <AdvocateSummary advocate={advocate} />
        {note ? <p className="mt-2 rounded-control bg-surface-muted px-3 py-2 text-sm text-foreground">{note}</p> : null}
      </div>
      <ConnectionControls advocate={advocate} onDone={onDone} onError={onError} />
    </li>
  )
}

function FindTab({
  values,
  page,
  set,
  setPage,
  areas,
  onDone,
  onError,
}: {
  values: Record<(typeof KEYS)[number], string>
  page: number
  set: (key: (typeof KEYS)[number], value: string) => void
  setPage: (page: number) => void
  areas: CaseCategory[]
} & Feedback) {
  const { t } = useTranslation()
  const [search, setSearch] = useState({ q: values.q, city: values.city, state: values.state, court: values.court })
  const debounced = useDebouncedValue(search)
  useEffect(() => {
    for (const key of ['q', 'city', 'state', 'court'] as const) {
      if (debounced[key] !== values[key]) set(key, debounced[key])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [debounced])

  const query = useAdvocateSearch({
    q: values.q,
    city: values.city,
    state: values.state,
    court: values.court,
    practice_area: values.area as CaseCategory | '',
    availability: values.availability as AdvocateAvailability | '',
    verified: values.verified === '1',
    connected: values.connected === '1',
    page,
  })
  const data = query.data
  const filtered = Boolean(values.q || values.city || values.state || values.court || values.area || values.availability || values.verified || values.connected)
  const text = (key: keyof typeof search) => ({
    value: search[key],
    onChange: (event: { target: { value: string } }) => setSearch((current) => ({ ...current, [key]: event.target.value })),
  })

  return (
    <>
      <ListToolbar className="lg:grid lg:grid-cols-4">
        <SearchField
          label={t('network.search.name')}
          showLabel
          placeholder={t('network.search.namePlaceholder')}
          className="sm:col-span-2"
          value={search.q}
          onChange={(value) => setSearch((current) => ({ ...current, q: value }))}
        />
        <Input label={t('network.search.city')} {...text('city')} />
        <Input label={t('network.search.state')} {...text('state')} />
        <Input label={t('network.search.court')} placeholder={t('network.search.courtPlaceholder')} className="sm:col-span-2" {...text('court')} />
        <Select label={t('network.search.area')} value={values.area} onChange={(event) => set('area', event.target.value)}>
          <option value="">{t('network.search.anyArea')}</option>
          {areas.map((area) => (
            <option key={area} value={area}>
              {t(`practice.category.${area}`)}
            </option>
          ))}
        </Select>
        <Select label={t('network.search.availability')} value={values.availability} onChange={(event) => set('availability', event.target.value)}>
          <option value="">{t('network.search.anyAvailability')}</option>
          {AVAILABILITIES.map((availability) => (
            <option key={availability} value={availability}>
              {t(`network.availability.${availability}`)}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-4">
          <Checkbox label={t('network.search.verifiedOnly')} checked={values.verified === '1'} onChange={(event) => set('verified', event.target.checked ? '1' : '')} />
          <Checkbox label={t('network.search.connectedOnly')} checked={values.connected === '1'} onChange={(event) => set('connected', event.target.checked ? '1' : '')} />
        </div>
      </ListToolbar>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('network.search.noMatchesTitle')} description={t('network.search.noMatches')} />
            ) : (
              <EmptyState icon={Users} title={t('network.search.emptyTitle')} description={t('network.search.emptyDescription')} />
            )
          ) : (
            <ul className="divide-y divide-border" aria-label={t('network.tabs.find')}>
              {data.items.map((advocate) => (
                <AdvocateRow key={advocate.uuid} advocate={advocate} onDone={onDone} onError={onError} />
              ))}
            </ul>
          )}
        </Card>
      ) : null}
      {data ? (
        <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
      ) : null}
      <p className="text-xs text-muted-strong">{t('network.search.privacy')}</p>
    </>
  )
}

function ConnectionList({ box, page, setPage, onDone, onError }: { box: ConnectionBox; page: number; setPage: (page: number) => void } & Feedback) {
  const { t, i18n } = useTranslation()
  const query = useConnections(box, page)
  const data = query.data

  return (
    <>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            <EmptyState icon={Users} tone="neutral" title={t(`network.connections.empty_${box}`)} description={box === 'connections' ? t('network.connections.emptyHint') : undefined} />
          ) : (
            <ul className="divide-y divide-border" aria-label={t(`network.connections.${box}`)}>
              {data.items.map((connection) => (
                <AdvocateRow
                  key={connection.uuid}
                  advocate={connection.advocate}
                  note={
                    box === 'connections'
                      ? null
                      : [connection.message, connection.requested_at ? t('network.connections.requestedOn', { date: formatDate(connection.requested_at.slice(0, 10), i18n.resolvedLanguage) }) : null]
                          .filter(Boolean)
                          .join(' · ')
                  }
                  onDone={onDone}
                  onError={onError}
                />
              ))}
            </ul>
          )}
        </Card>
      ) : null}
      {data ? (
        <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
      ) : null}
    </>
  )
}

function RequestsTab({ box, setBox, page, setPage, onDone, onError }: { box: 'received' | 'sent'; setBox: (box: 'received' | 'sent') => void; page: number; setPage: (page: number) => void } & Feedback) {
  const { t } = useTranslation()
  return (
    <>
      <Select label={t('network.connections.show')} value={box} onChange={(event) => setBox(event.target.value as 'received' | 'sent')} className="max-w-xs">
        <option value="received">{t('network.connections.received')}</option>
        <option value="sent">{t('network.connections.sent')}</option>
      </Select>
      <ConnectionList box={box} page={page} setPage={setPage} onDone={onDone} onError={onError} />
    </>
  )
}
