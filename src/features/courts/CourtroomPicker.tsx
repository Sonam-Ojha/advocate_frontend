import { Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Input, Select } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { requestError } from '@/features/tasks/errors'
import { courtLabel } from './format'
import { useAddCourt, useAddCourtroom, useCourts } from './queries'
import { COURT_TYPES, type Court, type CourtroomRef, type CourtType } from './types'

/** Waits for typing to pause before searching the directory. */
function useDebounced(value: string, delay = 300): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/**
 * Choose a court room from the shared directory: search a court, pick it, pick the room.
 * A court or room that is not listed yet can be added on the spot (the same list serves every advocate).
 */
export function CourtroomPicker({
  onChange,
  error,
}: {
  /** The chosen room (with its court), or null while nothing is chosen. */
  onChange: (room: (CourtroomRef & { court: Court }) | null) => void
  error?: string
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const courts = useCourts({ q, per_page: 25 })
  const [court, setCourt] = useState<Court | null>(null)
  const [roomUuid, setRoomUuid] = useState('')
  const [adding, setAdding] = useState<'court' | 'room' | null>(null)

  const items = courts.data?.items ?? []
  const options = court && !items.some((c) => c.uuid === court.uuid) ? [court, ...items] : items
  const rooms = court?.courtrooms ?? []

  const chooseCourt = (next: Court | null) => {
    setCourt(next)
    setRoomUuid('')
    setAdding(null)
    onChange(null)
  }
  const chooseRoom = (uuid: string, from: Court | null = court) => {
    setRoomUuid(uuid)
    const room = from?.courtrooms?.find((r) => r.uuid === uuid)
    onChange(room && from ? { ...room, court: from } : null)
  }

  return (
    <div className="flex flex-col gap-3" data-testid="courtroom-picker">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label={t('courts.picker.search')}
          type="search"
          placeholder={t('courts.picker.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label={t('courts.picker.court')}
          value={court?.uuid ?? ''}
          onChange={(e) => chooseCourt(options.find((c) => c.uuid === e.target.value) ?? null)}
          hint={courts.data && items.length === 0 ? t('courts.picker.noCourts') : undefined}
        >
          <option value="">{t('courts.picker.chooseCourt')}</option>
          {options.map((c) => (
            <option key={c.uuid} value={c.uuid}>
              {courtLabel(c)}
            </option>
          ))}
        </Select>
      </div>
      {court ? (
        <Select
          label={t('courts.picker.room')}
          value={roomUuid}
          onChange={(e) => chooseRoom(e.target.value)}
          error={error}
          hint={rooms.length === 0 ? t('courts.picker.noRooms') : undefined}
        >
          <option value="">{t('courts.picker.chooseRoom')}</option>
          {rooms.map((r) => (
            <option key={r.uuid} value={r.uuid}>
              {[r.name, r.judge_name].filter(Boolean).join(' · ')}
            </option>
          ))}
        </Select>
      ) : error ? (
        <p className="text-xs font-medium text-danger-strong">{error}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" icon={Plus} onClick={() => setAdding(adding === 'court' ? null : 'court')} aria-expanded={adding === 'court'}>
          {t('courts.picker.addCourt')}
        </Button>
        {court ? (
          <Button variant="ghost" size="sm" icon={Plus} onClick={() => setAdding(adding === 'room' ? null : 'room')} aria-expanded={adding === 'room'}>
            {t('courts.picker.addRoom')}
          </Button>
        ) : null}
      </div>
      {adding === 'court' ? (
        <AddCourtForm
          initialName={search.trim()}
          onAdded={(added) => {
            chooseCourt(added)
            setSearch('')
          }}
        />
      ) : null}
      {adding === 'room' && court ? (
        <AddRoomForm
          court={court}
          onAdded={(room) => {
            const next = { ...court, courtrooms: [...(court.courtrooms ?? []).filter((r) => r.uuid !== room.uuid), room] }
            setCourt(next)
            setAdding(null)
            chooseRoom(room.uuid, next)
          }}
        />
      ) : null}
    </div>
  )
}

/** Add a court to the shared directory (or get the one already listed under that name and city). */
export function AddCourtForm({ initialName = '', onAdded }: { initialName?: string; onAdded: (court: Court) => void }) {
  const { t } = useTranslation()
  const add = useAddCourt()
  const [name, setName] = useState(initialName)
  const [type, setType] = useState<CourtType>('district_court')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const errors = fieldErrors(add.error)
  const message = requestError(add.error, t)

  // A div, not a form: the picker is used inside other forms.
  const submit = (event: FormEvent | { preventDefault: () => void }) => {
    event.preventDefault()
    add.mutate({ name: name.trim(), type, city: city.trim() || null, state: state.trim() || null }, { onSuccess: onAdded })
  }

  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-4" role="group" aria-label={t('courts.picker.addCourt')}>
      <p className="text-xs text-muted">{t('courts.picker.sharedNote')}</p>
      {message && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t('courts.picker.courtName')} placeholder={t('courts.picker.courtNamePlaceholder')} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} error={errors.name} />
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
      <div>
        <Button variant="secondary" size="sm" loading={add.isPending} disabled={name.trim().length < 3} onClick={submit}>
          {t('courts.picker.saveCourt')}
        </Button>
      </div>
    </div>
  )
}

export function AddRoomForm({ court, onAdded }: { court: Court; onAdded: (room: CourtroomRef) => void }) {
  const { t } = useTranslation()
  const add = useAddCourtroom()
  const [name, setName] = useState('')
  const [judge, setJudge] = useState('')
  const errors = fieldErrors(add.error)
  const message = requestError(add.error, t)

  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-4" role="group" aria-label={t('courts.picker.addRoom')}>
      <p className="text-xs text-muted">{t('courts.picker.roomFor', { court: courtLabel(court) })}</p>
      {message && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t('courts.picker.roomName')} placeholder={t('courts.picker.roomNamePlaceholder')} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Input label={t('courts.picker.judge')} value={judge} maxLength={150} onChange={(e) => setJudge(e.target.value)} error={errors.judge_name} />
      </div>
      <div>
        <Button
          variant="secondary"
          size="sm"
          loading={add.isPending}
          disabled={name.trim() === ''}
          onClick={() => add.mutate({ court: court.uuid, name: name.trim(), judge_name: judge.trim() || null }, { onSuccess: (room) => onAdded(room) })}
        >
          {t('courts.picker.saveRoom')}
        </Button>
      </div>
    </div>
  )
}
