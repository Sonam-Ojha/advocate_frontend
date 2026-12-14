import { ArrowRight, SearchX } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Card, CardBody, ErrorState, PageHeader, Pagination, SearchField, SkeletonRows } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { useDebouncedValue } from '@/features/practice/hooks'
import { RecentSearches, ResultContent, TypeChips } from './components'
import { normaliseQuery, useSearchGroups, useSearchType } from './queries'
import { isSearchType, SEARCH_DEBOUNCE_MS, SEARCH_MAX_LENGTH, searchTypesFor, type SearchItem, type SearchPortal, type SearchType } from './types'
import { addRecentSearch, clearRecentSearches, readRecentSearches, searchHref } from './utils'

/** One result as a link (or plain text when the client has no page for it). */
function ResultRow({ item, query, portal, onOpen }: { item: SearchItem; query: string; portal: SearchPortal; onOpen: () => void }) {
  const href = searchHref(item.link, portal)
  const className = 'flex min-h-14 items-center gap-3 px-4 py-2.5'
  return (
    <li>
      {href ? (
        <Link to={href} onClick={onOpen} className={`${className} transition-colors hover:bg-surface-muted`} data-testid="search-result">
          <ResultContent item={item} query={query} />
          <ArrowRight size={16} aria-hidden className="shrink-0 text-muted" />
        </Link>
      ) : (
        <div className={className} data-testid="search-result">
          <ResultContent item={item} query={query} />
        </div>
      )}
    </li>
  )
}

/**
 * Full search results (Phase 15, D5): `/advocate/search`, `/client/search`. The query, type and page
 * are kept in the URL; without a type every type shows its first results with "Show all"; with a type
 * the list is paginated. The server decides what each account may find.
 */
export function SearchResultsPage({ portal }: { portal: SearchPortal }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  const rawType = params.get('type')
  const type: SearchType | null = isSearchType(rawType, portal) ? rawType : null
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const [text, setText] = useState(urlQuery)
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches(user?.uuid))
  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS)

  const update = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )

  // The typed text reaches the URL (and the request) 300 ms after the last key press.
  useEffect(() => {
    if (debounced.trim() !== urlQuery) update({ q: debounced.trim(), page: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [debounced])

  const q = normaliseQuery(urlQuery)
  const groups = useSearchGroups(q, type === null)
  const typed = useSearchType(q, type, page)
  const remember = () => setRecent(addRecentSearch(user?.uuid, urlQuery))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    update({ q: text.trim(), page: null })
    remember()
  }

  const counts = Object.fromEntries((groups.data?.groups ?? []).map((group) => [group.type, group.total])) as Partial<Record<SearchType, number>>
  const loading = q !== '' && (type === null ? groups.isPending : typed.isPending)
  const failed = type === null ? groups.isError : typed.isError

  return (
    <div className="flex flex-col gap-6" data-testid="search-page">
      <PageHeader title={t('search.pageTitle')} description={t(`search.pageDescription.${portal}`)} />
      <Card>
        <CardBody className="flex flex-col gap-4">
          <form role="search" onSubmit={submit}>
            <SearchField label={t('search.label')} placeholder={t('search.placeholder')} value={text} onChange={setText} size="lg" maxLength={SEARCH_MAX_LENGTH} autoFocus />
          </form>
          <TypeChips types={searchTypesFor(portal)} value={type} counts={type === null ? counts : undefined} onChange={(next) => update({ type: next, page: null })} />
        </CardBody>
      </Card>

      {q === '' ? (
        <Card>
          <CardBody>
            <RecentSearches
              items={recent}
              onPick={(query) => {
                setText(query)
                update({ q: query, page: null })
              }}
              onClear={() => {
                clearRecentSearches(user?.uuid)
                setRecent([])
              }}
            />
          </CardBody>
        </Card>
      ) : loading ? (
        <Card>
          <SkeletonRows rows={6} label={t('search.loading')} />
        </Card>
      ) : failed ? (
        <ErrorState description={t('search.error')} onRetry={() => void (type === null ? groups.refetch() : typed.refetch())} retrying={groups.isFetching || typed.isFetching} />
      ) : type === null ? (
        <GroupedResults portal={portal} query={q} groups={groups.data?.groups ?? []} onShowAll={(next) => update({ type: next, page: null })} onOpen={remember} />
      ) : (
        <TypedResults portal={portal} query={q} type={type} data={typed.data} onPage={(next) => update({ page: next > 1 ? String(next) : null })} onOpen={remember} />
      )}
    </div>
  )
}

function NoResults({ query }: { query: string }) {
  const { t } = useTranslation()
  return (
    <Card>
      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center" role="status">
        <SearchX size={32} aria-hidden className="text-muted" />
        <p className="text-base font-semibold text-foreground">{t('search.empty', { query })}</p>
        <p className="max-w-md text-sm text-muted">{t('search.emptyHint')}</p>
      </div>
    </Card>
  )
}

function GroupedResults({
  portal,
  query,
  groups,
  onShowAll,
  onOpen,
}: {
  portal: SearchPortal
  query: string
  groups: { type: SearchType; total: number; items: SearchItem[] }[]
  onShowAll: (type: SearchType) => void
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const visible = groups.filter((group) => group.items.length > 0)
  if (visible.length === 0) return <NoResults query={query} />
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {visible.map((group) => (
        <Card key={group.type} role="region" aria-label={t(`search.types.${group.type}`)} className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              {t(`search.types.${group.type}`)} <span className="font-normal text-muted tabular-nums">· {group.total}</span>
            </h2>
            {group.total > group.items.length ? (
              <button type="button" onClick={() => onShowAll(group.type)} className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline">
                {t('search.showAll', { count: group.total })}
                <ArrowRight size={14} aria-hidden />
              </button>
            ) : null}
          </div>
          <ul className="divide-y divide-border">
            {group.items.map((item) => (
              <ResultRow key={`${item.type}-${item.uuid}`} item={item} query={query} portal={portal} onOpen={onOpen} />
            ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}

function TypedResults({
  portal,
  query,
  type,
  data,
  onPage,
  onOpen,
}: {
  portal: SearchPortal
  query: string
  type: SearchType
  data: { items: SearchItem[]; pagination: { page: number; per_page: number; total: number; last_page: number } } | undefined
  onPage: (page: number) => void
  onOpen: () => void
}) {
  const { t } = useTranslation()
  if (!data || data.items.length === 0) return <NoResults query={query} />
  return (
    <Card role="region" aria-label={t(`search.types.${type}`)} className="overflow-hidden">
      <ul className="divide-y divide-border">
        {data.items.map((item) => (
          <ResultRow key={`${item.type}-${item.uuid}`} item={item} query={query} portal={portal} onOpen={onOpen} />
        ))}
      </ul>
      <Pagination
        className="border-t border-border px-4 py-3"
        page={data.pagination.page}
        lastPage={data.pagination.last_page}
        total={data.pagination.total}
        perPage={data.pagination.per_page}
        onChange={onPage}
      />
    </Card>
  )
}
