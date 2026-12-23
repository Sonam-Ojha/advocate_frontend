import { Archive, FileText, Pencil, Plus, Siren, UserPlus, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  Dialog,
  EmptyState,
  FormActions,
  FormSection,
  Input,
  QueryStates,
  SearchField,
  Select,
  SkeletonList,
  Table,
  Textarea,
  useToast,
  type TableColumn,
  type Tone,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { useDebouncedValue } from '@/features/practice/hooks'
import { CAMPAIGN_AUDIENCES, CAMPAIGN_CHANNELS, MAX_SELECTED } from './constants'
import { PhonePreview } from './PhonePreview'
import { useAudienceCounts, useCampaignPeople, useControlWrite, useNotificationTemplates } from './queries'
import type { CampaignAudience, CampaignChannel, CampaignDetail, CampaignPerson, CampaignReport as Report, CampaignStatus, NotificationTemplate } from './types'


const STATUS_TONES: Record<CampaignStatus, Tone> = { draft: 'neutral', scheduled: 'accent', sending: 'warning', sent: 'success', cancelled: 'neutral' }

export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  const { t } = useTranslation()
  return <Badge tone={STATUS_TONES[status]}>{t(`adminControl.campaigns.statuses.${status}`)}</Badge>
}

export function EmergencyBadge() {
  const { t } = useTranslation()
  return (
    <Badge tone="danger" icon={Siren}>
      {t('adminControl.campaigns.emergency')}
    </Badge>
  )
}

export interface CampaignInput {
  template?: string
  title_en: string
  title_hi: string | null
  body_en: string
  body_hi: string | null
  audience: CampaignAudience
  filters: { verified_only: boolean }
  channels: CampaignChannel[]
  emergency: boolean
  users: string[]
}

interface CampaignFormProps {
  initial?: CampaignDetail
  availableChannels: Record<string, boolean>
  submitLabel: string
  pending: boolean
  error: unknown
  onSubmit: (input: CampaignInput) => void
  /** Reports whether the form differs from what is saved (sending waits for a save). */
  onDirtyChange?: (dirty: boolean) => void
}

/**
 * The campaign editor (Phase 18, D9–D10): English text required, Hindi optional; audience (everyone, a role, or chosen people found by
 * name, email or phone — contacts are masked); channels (in-app always; push and email when configured); emergency (ignores the
 * person's notification preferences, never email). The recipient count is the server's, for the audience as it is now.
 */
export function CampaignForm({ initial, availableChannels, submitLabel, pending, error, onSubmit, onDirtyChange }: CampaignFormProps) {
  const { t } = useTranslation()
  const c = 'adminControl.campaigns.form'
  const templates = useNotificationTemplates(false)
  const [template, setTemplate] = useState('')
  const [titleEn, setTitleEn] = useState(initial?.title_en ?? '')
  const [titleHi, setTitleHi] = useState(initial?.title_hi ?? '')
  const [bodyEn, setBodyEn] = useState(initial?.body_en ?? '')
  const [bodyHi, setBodyHi] = useState(initial?.body_hi ?? '')
  const [audience, setAudience] = useState<CampaignAudience>(initial?.audience ?? 'advocates')
  const [verifiedOnly, setVerifiedOnly] = useState(Boolean(initial?.filters.verified_only))
  const [channels, setChannels] = useState<CampaignChannel[]>(initial?.channels ?? ['in_app'])
  const [emergency, setEmergency] = useState(initial?.emergency ?? false)
  const [people, setPeople] = useState<CampaignPerson[]>(initial?.selected ?? [])
  const errors = fieldErrors(error)
  const failure = formError(error, t('auth.genericError'), t('auth.networkError'))
  const blank = (value: string) => (value.trim() === '' ? null : value.trim())

  const input: CampaignInput = {
    ...(template ? { template } : {}),
    title_en: titleEn.trim(),
    title_hi: blank(titleHi),
    body_en: bodyEn.trim(),
    body_hi: blank(bodyHi),
    audience,
    filters: { verified_only: verifiedOnly },
    channels: emergency ? channels.filter((channel) => channel !== 'email') : channels,
    emergency,
    users: audience === 'selected' ? people.map((person) => person.uuid) : [],
  }
  const countBody = useDebouncedValue({ audience, filters: { verified_only: verifiedOnly }, users: input.users }, 400)
  const counts = useAudienceCounts(countBody, audience !== 'selected' || countBody.users.length > 0)

  const dirty = initial
    ? JSON.stringify([titleEn, titleHi ?? '', bodyEn, bodyHi ?? '', audience, verifiedOnly, [...channels].sort(), emergency, input.users]) !==
      JSON.stringify([initial.title_en, initial.title_hi ?? '', initial.body_en, initial.body_hi ?? '', initial.audience, Boolean(initial.filters.verified_only), [...initial.channels].sort(), initial.emergency, initial.selected.map((p) => p.uuid)])
    : true
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange])

  const applyTemplate = (uuid: string) => {
    setTemplate(uuid)
    const chosen = templates.data?.items.find((item) => item.uuid === uuid)
    if (chosen) {
      setTitleEn(chosen.title_en)
      setTitleHi(chosen.title_hi ?? '')
      setBodyEn(chosen.body_en)
      setBodyHi(chosen.body_hi ?? '')
    }
  }
  const toggleChannel = (channel: CampaignChannel, on: boolean) =>
    setChannels((current) => (on ? [...new Set([...current, channel])] : current.filter((value) => value !== channel)))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit(input)
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-6" data-testid="campaign-form">
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <FormSection id="campaign-content" columns={1} title={t(`${c}.content`)}>
          {!initial && (templates.data?.items.length ?? 0) > 0 ? (
            <Select label={t(`${c}.template`)} value={template} onChange={(event) => applyTemplate(event.target.value)}>
              <option value="">{t(`${c}.noTemplate`)}</option>
              {templates.data?.items.map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {item.name}
                </option>
              ))}
            </Select>
          ) : null}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input label={t(`${c}.titleEn`)} value={titleEn} maxLength={150} onChange={(event) => setTitleEn(event.target.value)} error={errors.title_en} required />
            <Input label={t(`${c}.titleHi`)} value={titleHi} maxLength={150} lang="hi" onChange={(event) => setTitleHi(event.target.value)} error={errors.title_hi} />
            <Textarea label={t(`${c}.bodyEn`)} value={bodyEn} rows={4} maxLength={1000} onChange={(event) => setBodyEn(event.target.value)} error={errors.body_en} required />
            <Textarea label={t(`${c}.bodyHi`)} value={bodyHi} rows={4} maxLength={1000} lang="hi" onChange={(event) => setBodyHi(event.target.value)} error={errors.body_hi} />
          </div>
        </FormSection>

        <FormSection id="campaign-audience" columns={1} title={t(`${c}.audience`)}>
          <Select label={t(`${c}.audienceLabel`)} hint={t('consoleAudience.appOnly')} value={audience} onChange={(event) => setAudience(event.target.value as CampaignAudience)} error={errors.audience}>
            {CAMPAIGN_AUDIENCES.map((value) => (
              <option key={value} value={value}>
                {t(`adminControl.campaigns.audiences.${value}`)}
              </option>
            ))}
          </Select>
          {audience === 'all' || audience === 'advocates' ? (
            <div className="flex flex-col gap-1">
              <Checkbox label={t(`${c}.verifiedOnly`)} checked={verifiedOnly} onChange={(event) => setVerifiedOnly(event.target.checked)} />
              {audience === 'all' ? <p className="text-xs text-muted">{t(`${c}.verifiedOnlyHint`)}</p> : null}
            </div>
          ) : null}
          {audience === 'selected' ? <PeoplePicker people={people} onChange={setPeople} error={errors.users} /> : null}
          <p className="text-sm font-medium text-foreground" role="status" aria-live="polite" data-testid="audience-count">
            {counts.data ? t(`${c}.count`, { ...counts.data }) : counts.isFetching ? t(`${c}.counting`) : ''}
          </p>
        </FormSection>

        <FormSection id="campaign-delivery" columns={1} title={t(`${c}.delivery`)}>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-foreground">{t(`${c}.channelsLabel`)}</legend>
            {CAMPAIGN_CHANNELS.map((channel) => {
              const blocked = channel === 'email' && emergency
              return (
                <div key={channel} className="flex flex-col gap-0.5">
                  <Checkbox
                    label={t(`adminControl.campaigns.channels.${channel}`)}
                    checked={channel === 'in_app' || (!blocked && channels.includes(channel))}
                    disabled={channel === 'in_app' || blocked}
                    onChange={(event) => toggleChannel(channel, event.target.checked)}
                  />
                  {channel === 'in_app' ? <p className="text-xs text-muted">{t(`${c}.inAppAlways`)}</p> : null}
                  {channel !== 'in_app' && availableChannels[channel] === false ? <p className="text-xs text-warning-strong">{t(`${c}.channelUnavailable`)}</p> : null}
                </div>
              )
            })}
          </fieldset>
          <div className="flex flex-col gap-1 rounded-control border border-border p-3">
            <Checkbox label={t(`${c}.emergency`)} checked={emergency} onChange={(event) => setEmergency(event.target.checked)} />
            <p className="text-xs text-muted">{t(`${c}.emergencyHint`)}</p>
          </div>
        </FormSection>

        <FormActions>
          <Button type="submit" loading={pending} disabled={titleEn.trim().length < 3 || bodyEn.trim().length < 3 || (initial !== undefined && !dirty)}>
            {submitLabel}
          </Button>
        </FormActions>
      </form>
      <aside className="xl:sticky xl:top-24">
        <PhonePreview titleEn={titleEn} titleHi={titleHi} bodyEn={bodyEn} bodyHi={bodyHi} emergency={emergency} />
      </aside>
    </div>
  )
}

function PeoplePicker({ people, onChange, error }: { people: CampaignPerson[]; onChange: (people: CampaignPerson[]) => void; error?: string }) {
  const { t } = useTranslation()
  const c = 'adminControl.campaigns.form'
  const [search, setSearch] = useState('')
  const term = useDebouncedValue(search.trim(), 300)
  const results = useCampaignPeople(term)
  const chosen = new Set(people.map((person) => person.uuid))
  const describe = (person: CampaignPerson) =>
    [person.roles.map((role) => t(`${c}.roles.${role}`, { defaultValue: role })).join(', '), person.email, person.phone].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-3" data-testid="people-picker">
      <p className="text-sm text-muted">{t(`${c}.peopleHelp`, { max: MAX_SELECTED })}</p>
      <SearchField label={t(`${c}.peopleSearch`)} value={search} onChange={setSearch} showLabel />
      {term.length >= 2 ? (
        results.isPending ? (
          <SkeletonList rows={2} avatar={false} label={t(`${c}.peopleSearch`)} />
        ) : (results.data?.items.length ?? 0) === 0 ? (
          <p className="text-sm text-muted">{t(`${c}.peopleNone`)}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t(`${c}.peopleSearch`)}>
            {results.data?.items.map((person) => (
              <li key={person.uuid} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 basis-full sm:flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{person.name}</p>
                  <p className="truncate text-xs text-muted">{describe(person)}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={UserPlus}
                  disabled={chosen.has(person.uuid) || people.length >= MAX_SELECTED}
                  onClick={() => onChange([...people, person])}
                  aria-label={`${t(`${c}.add`)}: ${person.name}`}
                >
                  {t(`${c}.add`)}
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      <div>
        <p className="mb-2 text-sm font-medium text-foreground">
          {t(`${c}.people`)} ({people.length})
        </p>
        {people.length === 0 ? (
          <p className="text-sm text-muted">{t(`${c}.peopleEmpty`)}</p>
        ) : (
          <ul className="flex flex-wrap gap-2" data-testid="chosen-people">
            {people.map((person) => (
              <li key={person.uuid} className="inline-flex items-center gap-1 rounded-control border border-border bg-surface py-1 pr-1 pl-2 text-sm">
                <span className="max-w-48 truncate">{person.name}</span>
                <button
                  type="button"
                  className="rounded-control p-1 text-muted hover:bg-background hover:text-foreground"
                  aria-label={t(`${c}.remove`, { name: person.name })}
                  onClick={() => onChange(people.filter((other) => other.uuid !== person.uuid))}
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error ? <p className="text-xs font-medium text-danger-strong">{error}</p> : null}
    </div>
  )
}

const DELIVERY_STATUSES = ['pending', 'sent', 'logged', 'delivered', 'failed', 'skipped'] as const

/** Deliveries per channel and status, and failure reasons by error code (codes only; never message text or contacts). */
export function CampaignReportCard({ report, sending }: { report: Report; sending: boolean }) {
  const { t } = useTranslation()
  const r = 'adminControl.campaigns.report'
  const rows = Object.entries(report.channels).map(([channel, counts]) => ({ channel, counts }))
  const failures = Object.entries(report.failures).map(([code, count]) => ({ code, count }))
  const columns: TableColumn<(typeof rows)[number]>[] = [
    { key: 'channel', header: t(`${r}.channel`), cell: (row) => t(`adminControl.campaigns.channels.${row.channel}`, { defaultValue: row.channel }) },
    ...DELIVERY_STATUSES.map<TableColumn<(typeof rows)[number]>>((status) => ({
      key: status,
      header: t(`${r}.statuses.${status}`),
      align: 'right',
      cell: (row) => <span className="tabular-nums">{row.counts[status] ?? 0}</span>,
    })),
  ]

  return (
    <Card role="region" aria-labelledby="campaign-report" data-testid="campaign-report">
      <CardHeader id="campaign-report" title={t(`${r}.title`)} action={<Badge tone="neutral">{t(`${r}.total`, { count: report.total })}</Badge>} />
      <CardBody className="flex flex-col gap-4">
        {sending ? <Alert tone="info">{t(`${r}.sending`)}</Alert> : null}
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{t(`${r}.none`)}</p>
        ) : (
          <Table caption={t(`${r}.caption`)} columns={columns} rows={rows} rowKey={(row) => row.channel} />
        )}
        {failures.length > 0 ? (
          <Table
            caption={t(`${r}.failuresCaption`)}
            columns={[
              { key: 'code', header: t(`${r}.code`), cell: (row) => <code className="text-xs">{row.code}</code> },
              { key: 'count', header: t(`${r}.count`), align: 'right', cell: (row) => <span className="tabular-nums">{row.count}</span> },
            ]}
            rows={failures}
            rowKey={(row) => row.code}
          />
        ) : null}
      </CardBody>
    </Card>
  )
}

// ── Templates ──

interface TemplateInput {
  name: string
  title_en: string
  title_hi: string | null
  body_en: string
  body_hi: string | null
}

/** Saved texts a campaign can start from (a campaign keeps its own copy). Archived templates are kept, not deleted. */
export function TemplatesPanel() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<NotificationTemplate | 'new' | null>(null)
  const [archiving, setArchiving] = useState<NotificationTemplate | null>(null)
  const query = useNotificationTemplates(archived)
  const archive = useControlWrite((uuid: string) => ({ path: `/admin/notification-templates/${uuid}/archive`, method: 'POST' }))
  const tp = 'adminControl.campaigns.templates'
  const editable = can('notifications.create')

  return (
    <div className="flex flex-col gap-4" data-testid="campaign-templates">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox label={t(`${tp}.showArchived`)} checked={archived} onChange={(event) => setArchived(event.target.checked)} />
        {editable && !archived ? (
          <Button icon={Plus} onClick={() => setEditing('new')}>
            {t(`${tp}.new`)}
          </Button>
        ) : null}
      </div>
      {query.data ? (
        query.data.items.length === 0 ? (
          <EmptyState icon={FileText} title={archived ? t(`${tp}.archivedEmpty`) : t(`${tp}.empty`)} description={archived ? undefined : t(`${tp}.emptyHelp`)} />
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {query.data.items.map((item) => (
              <li key={item.uuid}>
                <Card className="h-full">
                  <CardHeader
                    title={item.name}
                    action={item.archived ? <Badge tone="neutral">{t(`${tp}.archived`)}</Badge> : undefined}
                  />
                  <CardBody className="flex flex-col gap-2">
                    <p className="text-sm font-medium break-words text-foreground">{item.title_en}</p>
                    <p className="line-clamp-3 text-sm break-words whitespace-pre-line text-muted">{item.body_en}</p>
                    {editable && !item.archived ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(item)} aria-label={t(`${tp}.edit`, { name: item.name })}>
                          {t('adminControl.common.edit')}
                        </Button>
                        <Button size="sm" variant="ghost" icon={Archive} onClick={() => setArchiving(item)}>
                          {t(`${tp}.archive`)}
                        </Button>
                      </div>
                    ) : null}
                  </CardBody>
                </Card>
              </li>
            ))}
          </ul>
        )
      ) : (
        <QueryStates skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
      <Dialog
        open={editing !== null}
        title={editing === 'new' ? t(`${tp}.new`) : editing ? t(`${tp}.edit`, { name: editing.name }) : ''}
        closeLabel={t('ui.close')}
        onClose={() => setEditing(null)}
        size="lg"
      >
        {editing !== null ? <TemplateForm key={editing === 'new' ? 'new' : editing.uuid} template={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </Dialog>
      <ConfirmDialog
        open={archiving !== null}
        title={t(`${tp}.archiveTitle`)}
        description={t(`${tp}.archiveHelp`)}
        confirmLabel={t(`${tp}.archive`)}
        tone="danger"
        loading={archive.isPending}
        onCancel={() => setArchiving(null)}
        onConfirm={() =>
          archiving &&
          archive.mutate(archiving.uuid, {
            onSuccess: ({ message }) => {
              setArchiving(null)
              toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
            },
          })
        }
      />
    </div>
  )
}

function TemplateForm({ template, onDone }: { template: NotificationTemplate | null; onDone: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const c = 'adminControl.campaigns.form'
  const [name, setName] = useState(template?.name ?? '')
  const [titleEn, setTitleEn] = useState(template?.title_en ?? '')
  const [titleHi, setTitleHi] = useState(template?.title_hi ?? '')
  const [bodyEn, setBodyEn] = useState(template?.body_en ?? '')
  const [bodyHi, setBodyHi] = useState(template?.body_hi ?? '')
  const save = useControlWrite((input: TemplateInput) =>
    template ? { path: `/admin/notification-templates/${template.uuid}`, method: 'PATCH', body: input } : { path: '/admin/notification-templates', method: 'POST', body: input },
  )
  const errors = fieldErrors(save.error)
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const blank = (value: string) => (value.trim() === '' ? null : value.trim())

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      { name: name.trim(), title_en: titleEn.trim(), title_hi: blank(titleHi), body_en: bodyEn.trim(), body_hi: blank(bodyHi) },
      {
        onSuccess: ({ message }) => {
          toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
          onDone()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="template-form">
      {failure ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <Input label={t('adminControl.campaigns.templates.name')} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} error={errors.name} required />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input label={t(`${c}.titleEn`)} value={titleEn} maxLength={150} onChange={(event) => setTitleEn(event.target.value)} error={errors.title_en} required />
        <Input label={t(`${c}.titleHi`)} value={titleHi} maxLength={150} lang="hi" onChange={(event) => setTitleHi(event.target.value)} error={errors.title_hi} />
        <Textarea label={t(`${c}.bodyEn`)} value={bodyEn} rows={4} maxLength={1000} onChange={(event) => setBodyEn(event.target.value)} error={errors.body_en} required />
        <Textarea label={t(`${c}.bodyHi`)} value={bodyHi} rows={4} maxLength={1000} lang="hi" onChange={(event) => setBodyHi(event.target.value)} error={errors.body_hi} />
      </div>
      <FormActions>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t('adminControl.common.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={name.trim().length < 3 || titleEn.trim().length < 3 || bodyEn.trim().length < 3}>
          {t('adminControl.campaigns.templates.save')}
        </Button>
      </FormActions>
    </form>
  )
}
