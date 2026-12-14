import { Gavel, ListOrdered, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Alert, Badge, Card, CardBody, CardHeader, EmptyState, FilterBar, PageHeader, Pagination, SearchField, Select, TabPanel, Tabs } from '@/components/ui'
import { PositionBadge, RoomCard, SourceBadge, SourceLegend } from '@/features/courts/components'
import { AddCourtForm, AddRoomForm } from '@/features/courts/CourtroomPicker'
import { courtLabel, describeItem, roomLabel } from '@/features/courts/format'
import { useBoard, useCauseList, useCourts, useCourtStatus } from '@/features/courts/queries'
import type { CauseListItem, Court } from '@/features/courts/types'
import { addDays } from '@/features/hearings/format'
import { QueryState } from '@/features/practice/components'
import { formatDate, relativeDay, todayIso } from '@/features/practice/format'
import { paths } from '@/routes/paths'

type Tab = 'board' | 'list' | 'courts'
const TABS: Tab[] = ['board', 'list', 'courts']

/**
 * Advocate: the court tracker. Live board (what each court room is doing now, reported by advocates in
 * the room), my cause list (where my matters are listed) and the shared court directory. Tab in the URL (?tab=list).
 */
export function CourtTrackerPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'board'
  const setTab = (value: Tab) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === 'board') next.delete('tab')
        else next.set('tab', value)
        return next
      },
      { replace: true },
    )
  const label = t('courts.tabsLabel')

  return (
    <div className="flex flex-col gap-6" data-testid="court-tracker">
      <PageHeader title={t('courts.title')} description={t('courts.description')} />
      <Tabs
        label={label}
        value={tab}
        onChange={setTab}
        items={[
          { value: 'board', label: t('courts.tabs.board') },
          { value: 'list', label: t('courts.tabs.list') },
          { value: 'courts', label: t('courts.tabs.courts') },
        ]}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'board' ? <BoardTab /> : null}
        {tab === 'list' ? <CauseListTab /> : null}
        {tab === 'courts' ? <DirectoryTab /> : null}
      </TabPanel>
    </div>
  )
}

function BoardTab() {
  const { t, i18n } = useTranslation()
  const [court, setCourt] = useState('')
  const courts = useCourts({ per_page: 50 })
  const board = useBoard(court)
  const status = useCourtStatus()
  const data = board.data

  return (
    <div className="flex flex-col gap-4">
      <SourceLegend />
      {status.data && !status.data.provider ? <p className="text-sm text-muted-strong">{t('courts.board.noOfficialFeed')}</p> : null}
      <FilterBar className="lg:items-center">
        <Select label={t('courts.board.show')} value={court} onChange={(e) => setCourt(e.target.value)} className="lg:w-[28rem] lg:max-w-full">
          <option value="">{t('courts.board.showMine')}</option>
          {(courts.data?.items ?? []).map((c) => (
            <option key={c.uuid} value={c.uuid}>
              {courtLabel(c)}
            </option>
          ))}
        </Select>
        {data ? (
          <p className="min-w-0 text-sm text-muted lg:mt-6 lg:flex-1" role="status">
            {t('courts.board.date', { date: formatDate(data.date, i18n.resolvedLanguage) })} · {t('courts.board.autoRefresh')}
          </p>
        ) : null}
      </FilterBar>
      <QueryState skeleton="cards" isPending={board.isPending} isError={board.isError} error={board.error} onRetry={() => void board.refetch()} />
      {data ? (
        data.rooms.length === 0 ? (
          <Card>
            <EmptyState
              icon={Gavel}
              title={court ? t('courts.board.emptyCourtTitle') : t('courts.board.emptyTitle')}
              description={court ? t('courts.board.emptyCourt') : t('courts.board.empty')}
              as="h2"
            />
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-label={t('courts.tabs.board')}>
            {data.rooms.map((room) => (
              <li key={room.uuid}>
                <RoomCard room={room} />
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  )
}

function CauseListTab() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const today = todayIso()
  const query = useCauseList(today, addDays(today, 30))
  const data = query.data
  const days = new Map<string, CauseListItem[]>()
  for (const item of data?.items ?? []) days.set(item.list_date, [...(days.get(item.list_date) ?? []), item])

  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info">{t('courts.causeList.intro')}</Alert>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={ListOrdered} title={t('courts.causeList.emptyTitle')} description={t('courts.causeList.empty')} as="h2" />
        </Card>
      ) : null}
      {[...days.entries()].map(([date, items]) => (
        <Card key={date}>
          <CardHeader title={`${formatDate(date, lang)} · ${relativeDay(date, t)}`} as="h2" />
          <CardBody className="pt-2">
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <Link to={paths.advocate.caseCourt(item.case.uuid)} className="text-sm font-medium break-words text-foreground hover:underline">
                      {t('courts.board.item', { number: item.item_number })} · {[item.case.title, item.case.case_number].filter(Boolean).join(' · ')}
                    </Link>
                    <p className="mt-0.5 text-sm break-words text-muted">
                      <Link to={paths.advocate.courtRoom(item.courtroom.uuid)} className="font-medium text-primary hover:underline">
                        {roomLabel(item.courtroom)}
                      </Link>
                      {item.current && describeItem(item.current, t) ? ` · ${t('courts.widget.roomAt', { item: describeItem(item.current, t) })}` : ''}
                      {item.notes ? ` · ${item.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SourceBadge source={item.source} providerLabel={item.provider_label} />
                    {item.state ? <PositionBadge state={item.state} ahead={item.ahead ?? null} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ))}
    </div>
  )
}

/** The shared directory: find a court room to open its board, or add a court / room that is not listed yet. */
function DirectoryTab() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState<string | null>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])
  const query = useCourts({ q, page })
  const data = query.data

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-strong">{t('courts.directory.intro')}</p>
      <FilterBar>
        <SearchField
          label={t('courts.picker.search')}
          showLabel
          placeholder={t('courts.picker.searchPlaceholder')}
          value={search}
          onChange={setSearch}
          className="sm:col-span-2 lg:max-w-md lg:flex-1"
        />
      </FilterBar>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={Search} title={t('courts.directory.emptyTitle')} description={t('courts.directory.empty')} as="h2" />
        </Card>
      ) : null}
      {(data?.items ?? []).map((court) => (
        <CourtCard key={court.uuid} court={court} adding={adding === court.uuid} onToggle={() => setAdding(adding === court.uuid ? null : court.uuid)} />
      ))}
      {data ? <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} /> : null}
      <Card>
        <CardHeader title={t('courts.picker.addCourt')} description={t('courts.directory.addHint')} as="h2" />
        <CardBody>
          <AddCourtForm key={q} initialName={q} onAdded={(court) => setSearch(court.name)} />
        </CardBody>
      </Card>
    </div>
  )
}

function CourtCard({ court, adding, onToggle }: { court: Court; adding: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  const rooms = court.courtrooms ?? []
  return (
    <Card data-testid="court-card">
      <CardBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 basis-full text-base font-semibold break-words text-foreground sm:flex-1 sm:basis-0">{courtLabel(court)}</h2>
          <Badge>{t(`courts.type.${court.type}`)}</Badge>
        </div>
        {rooms.length === 0 ? (
          <p className="text-sm text-muted">{t('courts.picker.noRooms')}</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label={t('courts.directory.rooms')}>
            {rooms.map((room) => (
              <li key={room.uuid}>
                <Link
                  to={paths.advocate.courtRoom(room.uuid)}
                  className="inline-flex items-center gap-1 rounded-control border border-border px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary-soft"
                >
                  <Gavel size={14} aria-hidden />
                  {room.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div>
          <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={onToggle} aria-expanded={adding}>
            {t('courts.picker.addRoom')}
          </button>
        </div>
        {adding ? <AddRoomForm court={court} onAdded={onToggle} /> : null}
      </CardBody>
    </Card>
  )
}
