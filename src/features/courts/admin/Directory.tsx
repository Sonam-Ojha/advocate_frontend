import { Landmark, Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, FilterBar, Input, Pagination, SearchField, SectionHeader, Select, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors } from '@/features/auth/formErrors'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { courtLabel } from '../format'
import { COURT_TYPES, type Court, type CourtroomRef, type CourtType } from '../types'
import { useAdminDirectory, useDirectoryMutations } from './queries'

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

/** The shared list of courts and court rooms (advocates add to it too): correct names, merge duplicates by switching one off. */
export function CourtDirectoryAdmin() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const { can } = useAdminAccess()
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])
  const query = useAdminDirectory({ q, type, page })
  const data = query.data

  return (
    <div className="flex flex-col gap-4" data-testid="courts-directory">
      <SectionHeader
        title={t('adminCourts.tabs.directory')}
        description={t('adminCourts.directory.intro')}
        action={
          can('courts.create') ? (
            <Button icon={Plus} onClick={() => setAdding(!adding)} aria-expanded={adding}>
              {t('courts.picker.addCourt')}
            </Button>
          ) : null
        }
      />
      <FilterBar>
        <SearchField label={t('courts.picker.search')} showLabel placeholder={t('courts.picker.searchPlaceholder')} value={search} onChange={setSearch} className="lg:min-w-72 lg:flex-1" />
        <Select
          label={t('courts.picker.courtType')}
          value={type}
          onChange={(e) => {
            setType(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminCourts.directory.allTypes')}</option>
          {COURT_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`courts.type.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {adding ? (
        <Card>
          <CardBody>
            <CourtForm onDone={() => setAdding(false)} />
          </CardBody>
        </Card>
      ) : null}
      <QueryState skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={Landmark} title={t('adminCourts.directory.emptyTitle')} description={t('adminCourts.directory.empty')} as="h2" />
        </Card>
      ) : null}
      {(data?.items ?? []).map((court) => (
        <CourtAdminCard key={court.uuid} court={court} />
      ))}
      {data ? <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} /> : null}
    </div>
  )
}

function CourtAdminCard({ court }: { court: Court }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<string | null>(null)
  const rooms = court.courtrooms ?? []
  const { can } = useAdminAccess()
  const editable = can('courts.edit')
  return (
    <Card data-testid="admin-court">
      <CardHeader
        title={courtLabel(court)}
        description={[t(`courts.type.${court.type}`), court.state].filter(Boolean).join(' · ')}
        as="h2"
        action={
          <span className="flex flex-wrap items-center gap-2">
            {!court.is_active ? <Badge tone="warning">{t('adminCourts.directory.inactive')}</Badge> : null}
            {editable ? (
              <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setOpen(open === 'court' ? null : 'court')}>
                {t('adminCourts.edit')}
              </Button>
            ) : null}
          </span>
        }
      />
      <CardBody className="flex flex-col gap-3">
        {open === 'court' ? <CourtForm court={court} onDone={() => setOpen(null)} /> : null}
        {rooms.length === 0 ? <p className="text-sm text-muted">{t('courts.picker.noRooms')}</p> : null}
        <ul className="divide-y divide-border" aria-label={t('courts.directory.rooms')}>
          {rooms.map((room) => (
            <li key={room.uuid} className="py-2.5">
              {open === room.uuid ? (
                <RoomForm court={court} room={room} onDone={() => setOpen(null)} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 basis-full text-sm break-words text-foreground sm:flex-1 sm:basis-0">
                    <span className="font-medium">{room.name}</span>
                    {room.judge_name ? ` · ${room.judge_name}` : ''}
                  </p>
                  <span className="flex flex-wrap items-center gap-2">
                    {!room.is_active ? <Badge tone="warning">{t('adminCourts.directory.inactive')}</Badge> : null}
                    {editable ? (
                      <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setOpen(room.uuid)}>
                        {t('adminCourts.edit')}
                      </Button>
                    ) : null}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
        {open === 'new-room' ? (
          <RoomForm court={court} onDone={() => setOpen(null)} />
        ) : can('courts.create') ? (
          <div>
            <Button variant="ghost" size="sm" icon={Plus} onClick={() => setOpen('new-room')}>
              {t('courts.picker.addRoom')}
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}

function CourtForm({ court, onDone }: { court?: Court; onDone: () => void }) {
  const { t } = useTranslation()
  const { addCourt, updateCourt } = useDirectoryMutations()
  const mutation = court ? updateCourt : addCourt
  const [name, setName] = useState(court?.name ?? '')
  const [type, setType] = useState<CourtType>(court?.type ?? 'district_court')
  const [city, setCity] = useState(court?.city ?? '')
  const [state, setState] = useState(court?.state ?? '')
  const [active, setActive] = useState(court?.is_active ?? true)
  const errors = fieldErrors(mutation.error)
  const message = requestError(mutation.error, t)

  const toast = useToast()
  const done = () => {
    toast.show({ title: court ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
    onDone()
  }

  const save = () => {
    const input = { name: name.trim(), type, city: blank(city), state: blank(state) }
    if (court) updateCourt.mutate({ uuid: court.uuid, ...input, is_active: active }, { onSuccess: done })
    else addCourt.mutate(input, { onSuccess: done })
  }

  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-4" role="group" aria-label={court ? t('adminCourts.directory.editCourt') : t('courts.picker.addCourt')}>
      {message && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t('courts.picker.courtName')} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Select label={t('courts.picker.courtType')} value={type} onChange={(e) => setType(e.target.value as CourtType)} error={errors.type}>
          {COURT_TYPES.map((value) => (
            <option key={value} value={value}>
              {t(`courts.type.${value}`)}
            </option>
          ))}
        </Select>
        <Input label={t('courts.picker.city')} value={city} maxLength={100} onChange={(e) => setCity(e.target.value)} error={errors.city} />
        <Input label={t('courts.picker.state')} value={state} maxLength={100} onChange={(e) => setState(e.target.value)} error={errors.state} />
      </div>
      {court ? <Checkbox label={t('adminCourts.directory.active')} checked={active} onChange={(e) => setActive(e.target.checked)} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" loading={mutation.isPending} disabled={name.trim().length < 3} onClick={save}>
          {t('adminCourts.save')}
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </div>
  )
}

function RoomForm({ court, room, onDone }: { court: Court; room?: CourtroomRef; onDone: () => void }) {
  const { t } = useTranslation()
  const { addRoom, updateRoom } = useDirectoryMutations()
  const mutation = room ? updateRoom : addRoom
  const [name, setName] = useState(room?.name ?? '')
  const [judge, setJudge] = useState(room?.judge_name ?? '')
  const [active, setActive] = useState(room?.is_active ?? true)
  const errors = fieldErrors(mutation.error)
  const message = requestError(mutation.error, t)

  const toast = useToast()
  const done = () => {
    toast.show({ title: room ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
    onDone()
  }

  const save = () => {
    const input = { name: name.trim(), judge_name: blank(judge) }
    if (room) updateRoom.mutate({ uuid: room.uuid, ...input, is_active: active }, { onSuccess: done })
    else addRoom.mutate({ court: court.uuid, ...input }, { onSuccess: done })
  }

  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-4" role="group" aria-label={room ? t('adminCourts.directory.editRoom') : t('courts.picker.addRoom')}>
      {message && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t('courts.picker.roomName')} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Input label={t('courts.picker.judge')} value={judge} maxLength={150} onChange={(e) => setJudge(e.target.value)} error={errors.judge_name} />
      </div>
      {room ? <Checkbox label={t('adminCourts.directory.active')} checked={active} onChange={(e) => setActive(e.target.checked)} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" loading={mutation.isPending} disabled={name.trim() === ''} onClick={save}>
          {t('adminCourts.save')}
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          {t('practice.cancel')}
        </Button>
      </div>
    </div>
  )
}
