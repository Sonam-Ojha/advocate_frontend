import { ChevronRight, FileSearch, Landmark, MoreHorizontal, Pencil, Plus, Power, Send, Trash2, Upload } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Dialog,
  FilterBar,
  Input,
  Menu,
  Pagination,
  QueryStates,
  SearchField,
  SectionHeader,
  Select,
  Table,
  useToast,
  type MenuItem,
  type TableColumn,
  type Tone,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ApiError } from '@/lib/api/client'
import { SourceBadge } from '../components'
import { COURT_TYPES, type CourtType } from '../types'
import { useMasterCourts, useMasterHierarchy, useMasterMutations } from './queries'
import { MASTER_FIELDS, type MasterCourt, type MasterCourtInput, type MasterCourtUsage, type MasterField, type MasterPreview, type MasterPreviewOutcome, type MasterPreviewRow } from './types'

const OUTCOME_TONE: Record<MasterPreviewOutcome, Tone> = { new: 'success', duplicate: 'neutral', invalid: 'danger' }
const CSV_MAX_KB = 1024

type Dialogs =
  | { kind: 'create' }
  | { kind: 'edit'; court: MasterCourt }
  | { kind: 'status'; court: MasterCourt }
  | { kind: 'delete'; court: MasterCourt }

/**
 * Court master data (Phase 16): every court with district, complex, establishment code, address and pincode, browsed by
 * state → district → complex. Admins type the data or upload a CSV (checked first, nothing saved until committed); no
 * court website or court API is ever called. A court that anything refers to cannot be deleted: it is deactivated.
 */
export function CourtMasterAdmin() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [active, setActive] = useState('')
  const [source, setSource] = useState('')
  const [state, setState] = useState('')
  const [district, setDistrict] = useState('')
  const [complex, setComplex] = useState('')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialogs | null>(null)
  const [importing, setImporting] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(search.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])
  const query = useMasterCourts({ q, type, active, source, state, district, complex, page })
  const data = query.data
  const editable = can('courts.edit')

  const columns: TableColumn<MasterCourt>[] = [
    {
      key: 'court',
      header: t('adminCourtMaster.table.court'),
      cell: (court) => (
        <div className="flex min-w-48 flex-col gap-1">
          <span className="font-medium break-words text-foreground">{court.name}</span>
          <span className="text-xs break-words text-muted">
            {[court.complex_name, court.establishment_code ? t('adminCourtMaster.table.code', { code: court.establishment_code }) : null].filter(Boolean).join(' · ') || t(`courts.type.${court.type}`)}
          </span>
        </div>
      ),
    },
    {
      key: 'place',
      header: t('adminCourtMaster.table.place'),
      hideBelow: 'md',
      cell: (court) => <span className="text-muted-strong">{[court.city, court.district, court.state].filter(Boolean).join(', ') || '—'}</span>,
    },
    { key: 'type', header: t('courts.picker.courtType'), hideBelow: 'lg', cell: (court) => t(`courts.type.${court.type}`) },
    {
      key: 'status',
      header: t('adminCourtMaster.table.status'),
      cell: (court) => (
        <span className="flex flex-wrap items-center gap-1">
          {court.source ? <SourceBadge source={court.source} /> : null}
          <Badge tone={court.is_active ? 'success' : 'warning'}>{court.is_active ? t('adminCourtMaster.active') : t('adminCourtMaster.inactive')}</Badge>
        </span>
      ),
    },
    { key: 'rooms', header: t('adminCourtMaster.table.rooms'), hideBelow: 'sm', align: 'right', cell: (court) => court.courtrooms_count },
    ...(editable
      ? [
          {
            key: 'actions',
            header: <span className="sr-only">{t('adminCourtMaster.table.actions')}</span>,
            align: 'right' as const,
            cell: (court: MasterCourt) => {
              const items: MenuItem[] = [
                { key: 'edit', label: t('adminCourtMaster.edit'), icon: Pencil, onSelect: () => setDialog({ kind: 'edit', court }) },
                { key: 'status', label: court.is_active ? t('adminCourtMaster.deactivate') : t('adminCourtMaster.activate'), icon: Power, onSelect: () => setDialog({ kind: 'status', court }) },
                { key: 'delete', label: t('adminCourtMaster.delete'), icon: Trash2, danger: true, onSelect: () => setDialog({ kind: 'delete', court }) },
              ]
              return <Menu label={t('adminCourtMaster.actionsFor', { name: court.name })} trigger={<MoreHorizontal size={18} aria-hidden />} items={items} align="right" />
            },
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-4" data-testid="courts-master">
      <SectionHeader
        title={t('adminCourtMaster.title')}
        description={t('adminCourtMaster.intro')}
        action={
          can('courts.create') ? (
            <>
              <Button variant="secondary" icon={Upload} onClick={() => setImporting(!importing)} aria-expanded={importing}>
                {t('adminCourtMaster.import.open')}
              </Button>
              <Button icon={Plus} onClick={() => setDialog({ kind: 'create' })}>
                {t('adminCourtMaster.add')}
              </Button>
            </>
          ) : null
        }
      />
      {importing ? <CsvImport onClose={() => setImporting(false)} /> : null}
      <Hierarchy
        state={state}
        district={district}
        complex={complex}
        onChange={(next) => {
          setState(next.state)
          setDistrict(next.district)
          setComplex(next.complex)
          setPage(1)
        }}
      />
      <FilterBar>
        <SearchField label={t('adminCourtMaster.search')} showLabel value={search} onChange={setSearch} className="lg:min-w-72 lg:flex-1" />
        <Select
          label={t('courts.picker.courtType')}
          value={type}
          onChange={(event) => {
            setType(event.target.value)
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
        <Select
          label={t('adminCourtMaster.table.status')}
          value={active}
          onChange={(event) => {
            setActive(event.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminCourtMaster.all')}</option>
          <option value="1">{t('adminCourtMaster.active')}</option>
          <option value="0">{t('adminCourtMaster.inactive')}</option>
        </Select>
        <Select
          label={t('adminCourtMaster.source')}
          value={source}
          onChange={(event) => {
            setSource(event.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminCourtMaster.all')}</option>
          <option value="manual">{t('courts.source.manual')}</option>
          <option value="community">{t('courts.source.community')}</option>
          <option value="none">{t('adminCourtMaster.noSource')}</option>
        </Select>
      </FilterBar>
      {data ? (
        <p className="text-sm text-muted" data-testid="master-counts">
          {t('adminCourtMaster.counts', { total: data.counts.total, active: data.counts.active, inactive: data.counts.inactive })}
        </p>
      ) : null}
      {query.isError ? (
        <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Table<MasterCourt>
          caption={t('adminCourtMaster.title')}
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(court) => court.uuid}
          loading={query.isPending}
          empty={{ icon: Landmark, title: t('adminCourtMaster.empty'), description: t('adminCourtMaster.emptyHint') }}
          footer={
            data && data.pagination.last_page > 1 ? (
              <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
            ) : undefined
          }
        />
      )}
      {dialog?.kind === 'create' || dialog?.kind === 'edit' ? (
        <CourtDialog court={dialog.kind === 'edit' ? dialog.court : undefined} onClose={() => setDialog(null)} />
      ) : dialog?.kind === 'status' ? (
        <StatusDialog court={dialog.court} onClose={() => setDialog(null)} />
      ) : dialog?.kind === 'delete' ? (
        <DeleteDialog court={dialog.court} onClose={() => setDialog(null)} onDeactivate={() => setDialog({ kind: 'status', court: dialog.court })} />
      ) : null}
    </div>
  )
}

/** State → district → complex: a trail of the chosen levels and the next level's values with their court counts. */
function Hierarchy({ state, district, complex, onChange }: { state: string; district: string; complex: string; onChange: (next: { state: string; district: string; complex: string }) => void }) {
  const { t } = useTranslation()
  const query = useMasterHierarchy(state, district)
  const data = query.data
  const trail = [
    { label: t('adminCourtMaster.hierarchy.allStates'), next: { state: '', district: '', complex: '' }, current: !state },
    ...(state ? [{ label: state, next: { state, district: '', complex: '' }, current: !district }] : []),
    ...(district ? [{ label: district, next: { state, district, complex: '' }, current: !complex }] : []),
    ...(complex ? [{ label: complex, next: { state, district, complex }, current: true }] : []),
  ]
  const pick = (value: string) => {
    if (!state) onChange({ state: value, district: '', complex: '' })
    else if (!district) onChange({ state, district: value, complex: '' })
    else onChange({ state, district, complex: value })
  }
  return (
    <Card data-testid="master-hierarchy">
      <CardBody className="flex flex-col gap-3">
        <nav aria-label={t('adminCourtMaster.hierarchy.label')}>
          <ol className="flex flex-wrap items-center gap-1 text-sm">
            {trail.map((step, index) => (
              <li key={`${index}-${step.label}`} className="flex items-center gap-1">
                {index > 0 ? <ChevronRight size={14} aria-hidden className="text-muted" /> : null}
                {step.current ? (
                  <span aria-current="page" className="font-medium text-foreground">
                    {step.label}
                  </span>
                ) : (
                  <button type="button" className="text-primary hover:underline" onClick={() => onChange(step.next)}>
                    {step.label}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </nav>
        {complex ? null : query.isError ? (
          <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
        ) : data && data.items.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label={t(`adminCourtMaster.hierarchy.levels.${data.level}`)}>
            {data.items
              .filter((item) => item.value !== null && item.value !== '')
              .map((item) => (
                <li key={item.value}>
                  <button
                    type="button"
                    onClick={() => pick(item.value ?? '')}
                    className="flex items-center gap-2 rounded-control border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:border-primary hover:bg-surface-muted"
                  >
                    <span className="min-w-0 break-words">{item.value}</span>
                    <Badge tone="neutral">{item.courts}</Badge>
                  </button>
                </li>
              ))}
            {data.items.some((item) => item.value === null || item.value === '') ? (
              <li className="self-center text-xs text-muted">{t('adminCourtMaster.hierarchy.unset', { count: data.items.filter((item) => item.value === null || item.value === '').reduce((sum, item) => sum + item.courts, 0) })}</li>
            ) : null}
          </ul>
        ) : data ? (
          <p className="text-sm text-muted">{t('adminCourtMaster.hierarchy.none')}</p>
        ) : null}
      </CardBody>
    </Card>
  )
}

const blank = (value: string) => (value.trim() === '' ? null : value.trim())

function CourtDialog({ court, onClose }: { court?: MasterCourt; onClose: () => void }) {
  const { t } = useTranslation()
  const { create, update } = useMasterMutations()
  const mutation = court ? update : create
  const toast = useToast()
  const initial = Object.fromEntries(MASTER_FIELDS.filter((field) => field !== 'type').map((field) => [field, court?.[field] ?? ''])) as Record<Exclude<MasterField, 'type'>, string>
  const [values, setValues] = useState(initial)
  const [type, setType] = useState<CourtType>(court?.type ?? 'district_court')
  const errors = fieldErrors(mutation.error)
  const message = formError(mutation.error, t('adminCourtMaster.error'), t('auth.networkError'))
  const set = (field: Exclude<MasterField, 'type'>, value: string) => setValues((current) => ({ ...current, [field]: value }))

  const save = () => {
    const input: MasterCourtInput = { name: values.name.trim(), type }
    for (const field of MASTER_FIELDS) {
      if (field === 'name' || field === 'type') continue
      // On edit, send only what changed (the server keeps the rest).
      if (!court || values[field] !== initial[field]) input[field] = blank(values[field])
    }
    const done = () => {
      toast.show({ title: court ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
      onClose()
    }
    if (court) update.mutate({ uuid: court.uuid, ...input }, { onSuccess: done })
    else create.mutate(input, { onSuccess: done })
  }

  const text = (field: Exclude<MasterField, 'type' | 'name'>, max: number, extra: { inputMode?: 'numeric'; hint?: string } = {}) => (
    <Input label={t(`adminCourtMaster.fields.${field}`)} value={values[field]} maxLength={max} onChange={(event) => set(field, event.target.value)} error={errors[field]} {...extra} />
  )

  return (
    <Dialog
      open
      size="lg"
      title={court ? t('adminCourtMaster.editTitle', { name: court.name }) : t('adminCourtMaster.addTitle')}
      description={t('adminCourtMaster.formHint')}
      closeLabel={t('ui.close')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('practice.cancel')}
          </Button>
          <Button loading={mutation.isPending} disabled={values.name.trim().length < 3} onClick={save}>
            {court ? t('adminCourts.save') : t('adminCourtMaster.add')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3" data-testid="master-court-form">
        {message && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={t('adminCourtMaster.fields.name')} value={values.name} maxLength={200} onChange={(event) => set('name', event.target.value)} error={errors.name} />
          <Select label={t('courts.picker.courtType')} value={type} onChange={(event) => setType(event.target.value as CourtType)} error={errors.type}>
            {COURT_TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`courts.type.${value}`)}
              </option>
            ))}
          </Select>
          {text('state', 100)}
          {text('district', 100)}
          {text('city', 100)}
          {text('complex_name', 200)}
          {text('establishment_code', 20, { hint: t('adminCourtMaster.fields.codeHint') })}
          {text('pincode', 6, { inputMode: 'numeric' })}
        </div>
        {text('address', 300)}
      </div>
    </Dialog>
  )
}

function StatusDialog({ court, onClose }: { court: MasterCourt; onClose: () => void }) {
  const { t } = useTranslation()
  const { status } = useMasterMutations()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const activate = !court.is_active
  const errors = fieldErrors(status.error)
  const message = formError(status.error, t('adminCourtMaster.error'), t('auth.networkError'))
  return (
    <Dialog
      open
      title={activate ? t('adminCourtMaster.activateTitle', { name: court.name }) : t('adminCourtMaster.deactivateTitle', { name: court.name })}
      description={activate ? t('adminCourtMaster.activateHint') : t('adminCourtMaster.deactivateHint')}
      closeLabel={t('ui.close')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('practice.cancel')}
          </Button>
          <Button
            variant={activate ? 'primary' : 'danger'}
            icon={Power}
            loading={status.isPending}
            disabled={reason.trim() !== '' && reason.trim().length < 3}
            onClick={() =>
              status.mutate(
                { uuid: court.uuid, active: activate, reason: reason.trim() || undefined },
                {
                  onSuccess: () => {
                    toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
                    onClose()
                  },
                },
              )
            }
          >
            {activate ? t('adminCourtMaster.activate') : t('adminCourtMaster.deactivate')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {message && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        <Input label={t('adminCourtMaster.reason')} hint={t('adminCourtMaster.reasonHint')} value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} />
      </div>
    </Dialog>
  )
}

const USAGE_KEYS: (keyof MasterCourtUsage)[] = ['courtrooms', 'cause_list_items', 'board_updates', 'cases', 'hearings']

function DeleteDialog({ court, onClose, onDeactivate }: { court: MasterCourt; onClose: () => void; onDeactivate: () => void }) {
  const { t } = useTranslation()
  const { remove } = useMasterMutations()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const inUse = remove.error instanceof ApiError && remove.error.code === 'court_in_use'
  const usage = inUse && remove.error instanceof ApiError ? (remove.error.meta?.usage as Partial<MasterCourtUsage> | undefined) : undefined
  const errors = fieldErrors(remove.error)
  const message = inUse ? null : formError(remove.error, t('adminCourtMaster.error'), t('auth.networkError'))
  return (
    <Dialog
      open
      title={t('adminCourtMaster.deleteTitle', { name: court.name })}
      description={t('adminCourtMaster.deleteHint')}
      closeLabel={t('ui.close')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('practice.cancel')}
          </Button>
          {inUse ? (
            court.is_active ? (
              <Button variant="danger" icon={Power} onClick={onDeactivate}>
                {t('adminCourtMaster.deactivateInstead')}
              </Button>
            ) : null
          ) : (
            <Button
              variant="danger"
              icon={Trash2}
              loading={remove.isPending}
              disabled={reason.trim() !== '' && reason.trim().length < 3}
              onClick={() =>
                remove.mutate(
                  { uuid: court.uuid, reason: reason.trim() || undefined },
                  {
                    onSuccess: () => {
                      toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                      onClose()
                    },
                  },
                )
              }
            >
              {t('adminCourtMaster.delete')}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {inUse ? (
          <Alert tone="warning" role="alert" title={t('adminCourtMaster.inUseTitle')}>
            <span className="flex flex-col gap-2" data-testid="master-in-use">
              <span>{remove.error instanceof ApiError ? remove.error.message : null}</span>
              {usage ? (
                <span className="flex flex-wrap gap-2">
                  {USAGE_KEYS.filter((key) => (usage[key] ?? 0) > 0).map((key) => (
                    <Badge key={key} tone="warning">
                      {t(`adminCourtMaster.usage.${key}`, { count: usage[key] ?? 0 })}
                    </Badge>
                  ))}
                </span>
              ) : null}
              {!court.is_active ? <span>{t('adminCourtMaster.alreadyInactive')}</span> : null}
            </span>
          </Alert>
        ) : (
          <Input label={t('adminCourtMaster.reason')} hint={t('adminCourtMaster.reasonHint')} value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} />
        )}
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
      </div>
    </Dialog>
  )
}

/** CSV upload: checked row by row (new / duplicate / invalid), nothing saved until committed before the preview expires. */
function CsvImport({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { preview, commit } = useMasterMutations()
  const toast = useToast()
  const inputId = useId()
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const data: MasterPreview | undefined = preview.data
  const language = i18n.resolvedLanguage
  const previewError = fieldErrors(preview.error).file ?? formError(preview.error, t('adminCourtMaster.import.error'), t('auth.networkError'))
  const commitError = formError(commit.error, t('adminCourtMaster.import.commitError'), t('auth.networkError'))
  const fresh = data?.counts.new ?? 0

  const pick = (picked: File | undefined) => {
    preview.reset()
    commit.reset()
    if (!picked) return
    const name = picked.name.toLowerCase()
    if (!name.endsWith('.csv') && !name.endsWith('.txt')) {
      setProblem(t('adminCourtMaster.import.fileType'))
      setFile(null)
    } else if (picked.size > CSV_MAX_KB * 1024) {
      setProblem(t('adminCourtMaster.import.fileSize', { kb: CSV_MAX_KB }))
      setFile(null)
    } else {
      setProblem(null)
      setFile(picked)
    }
  }

  const columns: TableColumn<MasterPreviewRow>[] = [
    { key: 'line', header: t('adminCourtMaster.import.line'), className: 'whitespace-nowrap', cell: (row) => row.line },
    {
      key: 'court',
      header: t('adminCourtMaster.table.court'),
      cell: (row) => (
        <div className="flex min-w-40 flex-col gap-1">
          <span className="font-medium break-words text-foreground">{row.data.name || '—'}</span>
          <span className="text-xs break-words text-muted">{[row.data.city, row.data.district, row.data.state].filter(Boolean).join(', ')}</span>
        </div>
      ),
    },
    { key: 'outcome', header: t('adminCourtMaster.import.outcome'), cell: (row) => <Badge tone={OUTCOME_TONE[row.outcome]}>{t(`adminCourtMaster.import.outcomes.${row.outcome}`)}</Badge> },
    {
      key: 'reasons',
      header: t('adminCourtMaster.import.reasons'),
      hideBelow: 'md',
      cell: (row) =>
        row.reasons.length > 0 ? (
          <ul className="flex flex-col gap-1 text-xs break-words text-muted-strong">
            {row.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <Card data-testid="master-import">
      <CardHeader title={t('adminCourtMaster.import.title')} description={t('adminCourtMaster.import.intro', { columns: MASTER_FIELDS.join(', ') })} />
      <CardBody className="flex flex-col gap-4">
        <form
          className="flex flex-col gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            commit.reset()
            if (file) preview.mutate(file)
          }}
        >
          <label
            htmlFor={inputId}
            className="inline-flex h-11 cursor-pointer items-center gap-2 self-start rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground shadow-card focus-within:ring-2 focus-within:ring-primary/30 hover:bg-surface-muted"
          >
            <Upload size={16} aria-hidden />
            {t('adminCourtMaster.import.choose')}
            <input
              id={inputId}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                pick(event.target.files?.[0])
                event.target.value = ''
              }}
              data-testid="master-csv"
            />
          </label>
          <p className="text-xs text-muted">{file ? t('adminAi.library.fileChosen', { name: file.name }) : t('adminCourtMaster.import.hint', { kb: CSV_MAX_KB })}</p>
          {problem || previewError ? (
            <Alert tone="danger" role="alert">
              {problem ?? previewError}
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" icon={FileSearch} disabled={!file} loading={preview.isPending}>
              {t('adminCourtMaster.import.check')}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {t('practice.cancel')}
            </Button>
          </div>
        </form>
        {data ? (
          <div className="flex flex-col gap-3" data-testid="master-preview">
            <p className="flex flex-wrap gap-2">
              {(['new', 'duplicate', 'invalid'] as const).map((outcome) => (
                <Badge key={outcome} tone={OUTCOME_TONE[outcome]}>
                  {t(`adminCourtMaster.import.outcomes.${outcome}`)} · {data.counts[outcome] ?? 0}
                </Badge>
              ))}
            </p>
            <p className="text-xs text-muted">{t('adminCourtMaster.import.expires', { date: formatDateTime(data.expires_at, language) })}</p>
            <Table<MasterPreviewRow> caption={t('adminCourtMaster.import.caption')} columns={columns} rows={data.rows} rowKey={(row) => String(row.line)} />
            {commit.data ? (
              <Alert tone="success" role="status">
                <span data-testid="master-imported">{t('adminCourtMaster.import.done', { created: commit.data.created, skipped: commit.data.skipped })}</span>
              </Alert>
            ) : data.expired ? (
              <Alert tone="warning">{t('adminCourtMaster.import.expired')}</Alert>
            ) : fresh === 0 ? (
              <Alert tone="info">{t('adminCourtMaster.import.nothing')}</Alert>
            ) : (
              <>
                {commitError ? (
                  <Alert tone="danger" role="alert">
                    {commitError}
                  </Alert>
                ) : null}
                <Button
                  icon={Send}
                  className="self-start"
                  loading={commit.isPending}
                  onClick={() => commit.mutate(data.uuid, { onSuccess: (result) => void toast.show({ title: t('adminCourtMaster.import.done', { created: result.created, skipped: result.skipped }), tone: 'success' }) })}
                >
                  {t('adminCourtMaster.import.commit', { count: fresh })}
                </Button>
              </>
            )}
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}
