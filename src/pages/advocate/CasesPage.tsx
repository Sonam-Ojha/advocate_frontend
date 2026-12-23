import { Briefcase, CalendarClock, ChevronRight, FolderPlus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, EmptyState, PageHeader, Pagination, Select, SearchField, useFilterPanel } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { ArchivedBadge, CaseStatusBadge, ListToolbar, PriorityBadge, QueryState } from '@/features/practice/components'
import { daysUntil, formatDate, relativeDay } from '@/features/practice/format'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { useCases } from '@/features/practice/queries'
import { CASE_CATEGORIES, CASE_PRIORITIES, CASE_STATUSES } from '@/features/practice/types'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

const KEYS = ['q', 'status', 'priority', 'category', 'hearing', 'state', 'sort'] as const

/** Advocate: case list with search, filters, sorting and pagination. */
export function CasesPage() {
  const { t, i18n } = useTranslation()
  const filterPanel = useFilterPanel('cases-filters')
  const { can } = useCurrentPractice()
  const { values, page, set, setPage } = useListParams(KEYS, { state: 'active', sort: 'hearing' })
  const [search, setSearch] = useState(values.q)
  const q = useDebouncedValue(search)
  useEffect(() => {
    if (q !== values.q) set('q', q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [q])

  const query = useCases({ ...values, page })
  const data = query.data
  const filtered = Boolean(values.q || values.status || values.priority || values.category || values.hearing || values.state !== 'active')

  return (
    <div className="flex flex-col gap-6" data-testid="cases-page">
      <PageHeader
        title={t('practice.cases.title')}
        actions={
          <>
            {filterPanel.button}
            {can('cases.manage') ? (
              <ButtonLink to={paths.advocate.newCase} icon={FolderPlus}>
                {t('practice.cases.add')}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {filterPanel.wrap(
        <ListToolbar>
          <SearchField
            showLabel
            label={t('practice.cases.search')}
            placeholder={t('practice.cases.searchPlaceholder')}
            value={search}
            onChange={setSearch}
            className="sm:col-span-2 lg:min-w-72 lg:flex-1"
          />
          <Select label={t('practice.cases.status')} value={values.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {CASE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`practice.status.${s}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.cases.priority')} value={values.priority} onChange={(e) => set('priority', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {CASE_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`practice.priority.${p}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.cases.category')} value={values.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {CASE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`practice.category.${c}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.filters.hearing')} value={values.hearing} onChange={(e) => set('hearing', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {(['today', 'week', 'upcoming', 'overdue', 'none'] as const).map((h) => (
              <option key={h} value={h}>
                {t(`practice.filters.hearing_${h}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.filters.state')} value={values.state} onChange={(e) => set('state', e.target.value)}>
            <option value="active">{t('practice.filters.stateActive')}</option>
            <option value="archived">{t('practice.filters.stateArchived')}</option>
            <option value="all">{t('practice.filters.stateAll')}</option>
          </Select>
          <Select label={t('practice.filters.sort')} value={values.sort} onChange={(e) => set('sort', e.target.value)}>
            <option value="hearing">{t('practice.filters.sortHearing')}</option>
            <option value="recent">{t('practice.filters.sortRecent')}</option>
            <option value="title">{t('practice.filters.sortTitle')}</option>
            <option value="created">{t('practice.filters.sortCreated')}</option>
          </Select>
        </ListToolbar>
      )}

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('practice.cases.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState
                icon={Briefcase}
                title={t('practice.cases.emptyTitle')}
                description={t('practice.cases.emptyDescription')}
                action={
                  can('cases.manage') ? (
                    <ButtonLink to={paths.advocate.newCase} icon={FolderPlus}>
                      {t('practice.cases.add')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            )
          ) : (
            <>
              <div
                aria-hidden
                className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_7.5rem_1.5rem] gap-4 border-b border-border bg-surface-muted px-5 py-2.5 text-xs font-semibold tracking-wide text-muted-strong uppercase lg:grid"
              >
                <span>{t('practice.cases.columnCase')}</span>
                <span>{t('practice.cases.columnClients')}</span>
                <span>{t('practice.cases.columnHearing')}</span>
                <span>{t('practice.cases.status')}</span>
                <span />
              </div>
              <ul className="divide-y divide-border" aria-label={t('practice.cases.title')}>
                {data.items.map((item) => {
                  const overdue = item.next_hearing_date && item.status !== 'closed' && daysUntil(item.next_hearing_date) < 0
                  return (
                    <li key={item.uuid}>
                      <Link
                        to={paths.advocate.case(item.uuid)}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_7.5rem_1.5rem] lg:gap-4"
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="line-clamp-2 min-w-0 font-medium break-words text-foreground">{item.title}</span>
                            {item.priority === 'high' || item.priority === 'urgent' ? <PriorityBadge priority={item.priority} /> : null}
                            {item.archived ? <ArchivedBadge /> : null}
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {[item.case_number, item.cnr_number, item.court_name].filter(Boolean).join(' · ') || t(`practice.category.${item.category}`)}
                          </span>
                        </span>
                        <ChevronRight size={18} className="row-span-2 justify-self-end text-muted lg:order-last lg:row-span-1" aria-hidden />
                        <span className="truncate text-sm text-foreground max-lg:text-xs max-lg:text-muted">
                          {(item.clients ?? []).map((c) => c.name).join(', ')}
                        </span>
                        <span
                          className={cn(
                            'flex items-center gap-1.5 text-sm max-lg:text-xs',
                            overdue ? 'font-medium text-danger-strong' : 'text-foreground max-lg:text-muted',
                          )}
                        >
                          <CalendarClock size={14} aria-hidden className="shrink-0" />
                          {item.next_hearing_date
                            ? `${formatDate(item.next_hearing_date, i18n.resolvedLanguage)} · ${relativeDay(item.next_hearing_date, t)}`
                            : t('practice.cases.noHearing')}
                        </span>
                        <span>
                          <CaseStatusBadge status={item.status} />
                        </span>
                      </Link>
                    </li>
                  )
                })}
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
