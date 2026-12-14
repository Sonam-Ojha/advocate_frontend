import { BookOpen, ChevronDown, ChevronUp, ExternalLink, Library, Search, Trash2 } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Pagination, SearchField, Select, SkeletonCard, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction, QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useAdminLibrary, useAdminLibraryCategories, useAdminLibraryEntry, useDeleteLibraryEntry } from '../adminQueries'
import { LIBRARY_PUBLICATIONS, type AdminLibraryWorkflowFields, type LibraryPublication } from '../adminTypes'
import { useRepealLine } from '../lawFormat'
import { AmendmentsList, JudgmentBody, LawBadges, SectionsList } from '../LibraryFacts'
import type { AiLawStatus, AiLibraryEntry, AiLibraryKind, AiLibrarySummary, AiLibraryTextStatus } from '../types'
import { EntryWorkflow, PublicationBadge } from './Workflow'

const PER_PAGE = 15
/** Sections shown before "Show all" (acts can have thousands). */
const SECTION_PREVIEW = 20

function metaLine(item: AiLibrarySummary, t: TFunction, lang: string | undefined): string {
  const parts =
    item.kind === 'act'
      ? [
          item.short_name,
          item.act_number && item.year ? t('adminAi.library.actNumber', { number: item.act_number, year: item.year }) : item.year ? String(item.year) : null,
          item.text_status === 'link_only' ? null : t('adminAi.library.sections', { count: item.sections_count }),
          item.commenced_on ? t('adminAi.library.inForceFrom', { date: formatDate(item.commenced_on, lang) }) : null,
        ]
      : [item.citations.length > 0 ? item.citations.join('; ') : item.case_number, item.court, item.decided_on ? formatDate(item.decided_on, lang) : null]
  return parts.filter(Boolean).join(' · ')
}

export function LibraryEntries() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<AiLibraryKind | ''>('')
  const [text, setText] = useState<AiLibraryTextStatus | ''>('')
  const [status, setStatus] = useState<AiLawStatus | ''>('')
  const [publication, setPublication] = useState<LibraryPublication | ''>('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const q = useDebouncedValue(search.trim())
  const query = useAdminLibrary({ search: q, kind, text_status: text, status, publication, category, page, per_page: PER_PAGE })
  const categories = useAdminLibraryCategories()
  const canDelete = useAdminAccess().can('legal.edit')
  const remove = useDeleteLibraryEntry()
  const toast = useToast()
  const removeError = formError(remove.error, t('adminAi.library.deleteError'), t('auth.networkError'))
  const data = query.data
  const filtered = Boolean(q || kind || text || status || publication || category)

  return (
    <Card role="region" aria-labelledby="library-list-heading" data-testid="library-list">
      <CardHeader id="library-list-heading" title={t('adminAi.library.listTitle')} description={t('adminAi.library.listDescription')} />
      <CardBody className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          <SearchField
            label={t('adminAi.library.search')}
            showLabel
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            className="sm:col-span-2 lg:min-w-72 lg:flex-1"
          />
          <Select
            label={t('adminAi.library.kind')}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as AiLibraryKind | '')
              setPage(1)
            }}
          >
            <option value="">{t('adminAi.library.allKinds')}</option>
            <option value="act">{t('adminAi.library.kinds.act')}</option>
            <option value="judgment">{t('adminAi.library.kinds.judgment')}</option>
          </Select>
          <Select
            label={t('adminAi.library.textFilter')}
            value={text}
            onChange={(event) => {
              setText(event.target.value as AiLibraryTextStatus | '')
              setPage(1)
            }}
          >
            <option value="">{t('adminAi.library.textAll')}</option>
            <option value="imported">{t('adminAi.library.textImported')}</option>
            <option value="link_only">{t('adminAi.library.textLinkOnly')}</option>
          </Select>
          <Select
            label={t('adminAi.library.statusFilter')}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as AiLawStatus | '')
              setPage(1)
            }}
          >
            <option value="">{t('adminAi.library.statusAll')}</option>
            <option value="in_force">{t('adminAi.library.statusInForce')}</option>
            <option value="repealed">{t('adminAi.library.statusRepealed')}</option>
          </Select>
          <Select
            label={t('adminLegalWorkflow.publicationFilter')}
            value={publication}
            onChange={(event) => {
              setPublication(event.target.value as LibraryPublication | '')
              setPage(1)
            }}
          >
            <option value="">{t('adminLegalWorkflow.publicationAll')}</option>
            {LIBRARY_PUBLICATIONS.map((value) => (
              <option key={value} value={value}>
                {t(`adminLegalWorkflow.publication.${value}`)}
              </option>
            ))}
          </Select>
          {categories.data ? (
            <Select
              label={t('adminLegalWorkflow.category')}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value)
                setPage(1)
              }}
            >
              <option value="">{t('adminLegalWorkflow.categoryAll')}</option>
              {categories.data.items.map((item) => (
                <option key={item.key} value={item.key}>
                  {t('adminLegalWorkflow.withCount', { label: item.label, count: item.entries })}
                </option>
              ))}
              <option value="none">{t('adminLegalWorkflow.withCount', { label: t('adminLegalWorkflow.noCategory'), count: categories.data.uncategorised })}</option>
            </Select>
          ) : null}
        </div>
        {removeError ? (
          <Alert tone="danger" role="alert">
            {removeError}
          </Alert>
        ) : null}
        {!data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : data.items.length === 0 ? (
          filtered ? (
            <EmptyState icon={Search} title={t('adminAi.library.noMatches')} as="h3" className="py-6" />
          ) : (
            <EmptyState icon={Library} title={t('adminAi.library.emptyTitle')} description={t('adminAi.library.empty')} as="h3" className="py-6" />
          )
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('adminAi.library.listTitle')}>
            {data.items.map((item) => (
              <LibraryRow
                key={item.uuid}
                item={item}
                open={open === item.uuid}
                onToggle={() => setOpen((current) => (current === item.uuid ? null : item.uuid))}
                canDelete={canDelete}
                deleting={remove.isPending && remove.variables === item.uuid}
                onDelete={() =>
                  remove.mutate(item.uuid, {
                    onSuccess: () => {
                      setOpen((current) => (current === item.uuid ? null : current))
                      toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                    },
                  })
                }
              />
            ))}
          </ul>
        )}
        {data ? (
          <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
        ) : null}
      </CardBody>
    </Card>
  )
}

function LibraryRow({
  item,
  open,
  onToggle,
  canDelete,
  deleting,
  onDelete,
}: {
  item: AiLibrarySummary & AdminLibraryWorkflowFields
  open: boolean
  onToggle: () => void
  canDelete: boolean
  deleting: boolean
  onDelete: () => void
}) {
  const { t, i18n } = useTranslation()
  const repeal = useRepealLine()(item)

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-testid="library-row">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <Badge tone={item.kind === 'act' ? 'primary' : 'accent'}>{t(`adminAi.library.kinds.${item.kind}`)}</Badge>
            <LawBadges status={item.status} textStatus={item.text_status} />
            <PublicationBadge status={item.publication_status} />
            <span className="min-w-0 text-sm font-medium break-words text-foreground">{item.title}</span>
          </p>
          {item.title_hi ? (
            <p className="mt-1 text-sm break-words text-foreground" lang="hi">
              {item.title_hi}
            </p>
          ) : null}
          <p className="mt-1 text-xs break-words text-muted">{metaLine(item, t, i18n.resolvedLanguage)}</p>
          {repeal ? <p className="mt-1 text-xs break-words text-danger-strong">{repeal}</p> : null}
          {item.source_url ? (
            <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 text-xs font-medium text-primary hover:underline">
              <ExternalLink size={12} aria-hidden className="shrink-0" />
              <span className="truncate">{item.source_url}</span>
            </a>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={open ? ChevronUp : BookOpen} aria-expanded={open} onClick={onToggle} aria-label={t(open ? 'adminAi.library.hideLabel' : 'adminAi.library.viewLabel', { title: item.title })}>
            {open ? t('adminAi.library.hide') : t('adminAi.library.view')}
          </Button>
          {canDelete ? (
            <ConfirmAction
              label={t('adminAi.library.delete')}
              question={t('adminAi.library.deleteConfirm', { title: item.title })}
              confirmLabel={t('adminAi.library.delete')}
              icon={Trash2}
              variant="danger"
              pending={deleting}
              onConfirm={onDelete}
            />
          ) : null}
        </div>
      </div>
      {open ? <EntryDetail uuid={item.uuid} /> : null}
    </li>
  )
}

/** Where the entry came from, when it was fetched and checked, and whether it is searchable. */
function Provenance({ entry }: { entry: AiLibraryEntry }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const linkOnly = entry.text_status === 'link_only'
  const rows: [string, string | null | undefined][] = [
    [t('adminAi.library.facts.origin'), entry.origin ? t(`adminAi.library.origins.${entry.origin}`) : null],
    [t('adminAi.library.facts.enacted'), entry.enacted_on ? formatDate(entry.enacted_on, lang) : null],
    [t('adminAi.library.facts.commenced'), entry.commenced_on ? formatDate(entry.commenced_on, lang) : null],
    [t('adminAi.library.facts.caseNumber'), entry.case_number],
    [t('adminAi.library.facts.bench'), entry.bench],
    [t('adminAi.library.facts.version'), entry.version ? String(entry.version) : null],
    [t('adminAi.library.facts.fetched'), entry.fetched_at ? formatDateTime(entry.fetched_at, lang) : null],
    [t('adminAi.library.facts.verified'), linkOnly ? t('adminAi.library.facts.notVerifiedLink') : entry.verified_at ? formatDateTime(entry.verified_at, lang) : null],
    [t('adminAi.library.facts.indexed'), linkOnly || entry.indexed === undefined ? null : t(entry.indexed ? 'adminAi.library.facts.indexedYes' : 'adminAi.library.facts.indexedNo')],
    [t('adminAi.library.facts.license'), [entry.license, entry.attribution].filter(Boolean).join(' · ') || null],
  ]
  const shown = rows.filter(([, value]) => value)
  if (shown.length === 0) return null
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2" data-testid="library-facts">
      {shown.map(([label, value]) => (
        <div key={label} className="flex min-w-0 gap-2">
          <dt className="shrink-0 text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function EntryDetail({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const query = useAdminLibraryEntry(uuid)
  const [all, setAll] = useState(false)
  const entry = query.data

  if (!entry) {
    return query.isError ? (
      <Alert tone="danger" role="alert">
        {t('adminAi.library.entryError')}
      </Alert>
    ) : (
      <SkeletonCard label={t('ui.loading')} lines={4} />
    )
  }
  const sections = all ? entry.sections : entry.sections.slice(0, SECTION_PREVIEW)

  return (
    <div className="flex flex-col gap-3 rounded-control border border-border bg-background p-4 text-sm" data-testid="library-entry">
      {entry.publication_status ? <EntryWorkflow key={`${entry.publication_status}-${entry.title_hi ?? ''}-${entry.category ?? ''}`} uuid={uuid} entry={entry} /> : null}
      {entry.text_status === 'link_only' ? <p className="text-xs font-medium text-warning-strong">{t('adminAi.library.linkOnlyNote')}</p> : null}
      {entry.status_note ? <p className="text-xs break-words text-muted">{entry.status_note}</p> : null}
      {entry.aliases.length > 0 ? (
        <p className="text-xs text-muted">
          <span className="font-medium text-foreground">{t('adminAi.library.aliases')}:</span> {entry.aliases.join(', ')}
        </p>
      ) : null}
      <Provenance entry={entry} />
      <AmendmentsList amendments={entry.amendments ?? []} />
      {entry.summary ? <p className="whitespace-pre-wrap text-foreground">{entry.summary}</p> : null}
      <SectionsList sections={sections} />
      {entry.sections.length > SECTION_PREVIEW ? (
        <Button variant="ghost" size="sm" icon={all ? ChevronUp : ChevronDown} className="self-start" onClick={() => setAll((value) => !value)}>
          {all ? t('adminAi.library.showFewer') : t('adminAi.library.showAll', { count: entry.sections.length })}
        </Button>
      ) : null}
      {entry.body ? <JudgmentBody body={entry.body} truncated={entry.body_truncated} /> : null}
    </div>
  )
}
