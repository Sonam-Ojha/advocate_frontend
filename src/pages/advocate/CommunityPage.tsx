import { Newspaper, PenSquare, UserCheck, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, ErrorState, FilterBar, PageHeader, Pagination, SearchField, Select, Skeleton, Tabs } from '@/components/ui'
import { FilterChips } from '@/features/chat/components'
import { errorText } from '@/features/chat/format'
import { AuthorLine, PostCard, PostCardSkeleton } from '@/features/community/components'
import { useCommunityAdvocate, useCommunityOverview, useFeed, useFollow } from '@/features/community/queries'
import { POST_KINDS, type FeedScope, type FeedSort, type PostKind } from '@/features/community/types'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

const KEYS = ['category', 'kind', 'sort', 'scope', 'q', 'author'] as const

/** Advocate community feed: categories, kinds, sort, scope, search, an author's posts, guidelines. */
export function CommunityPage() {
  const { t } = useTranslation()
  const { values, page, set, setPage } = useListParams(KEYS, { sort: 'latest', scope: 'all' })
  const overview = useCommunityOverview()
  const [q, setQ] = useState(values.q)
  const term = useDebouncedValue(q)
  useEffect(() => {
    if (term !== values.q) set('q', term)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [term])
  const feed = useFeed({
    category: values.category || undefined,
    kind: (values.kind as PostKind) || undefined,
    sort: (values.sort as FeedSort) || 'latest',
    scope: (values.scope as FeedScope) || 'all',
    q: values.q || undefined,
    author: values.author || undefined,
    page,
  })
  const items = feed.data?.items ?? []
  const scopeLabel = t('community.scope.label')
  const filtered = Boolean(values.q || values.category || values.kind || values.scope !== 'all')

  return (
    <div className="flex flex-col gap-6" data-testid="community-page">
      <PageHeader
        title={t('community.title')}
        description={t('community.description')}
        actions={
          <ButtonLink to={paths.advocate.newCommunityPost} icon={PenSquare}>
            {t('community.newPost')}
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Tabs
            label={scopeLabel}
            value={(values.scope as FeedScope) || 'all'}
            onChange={(value) => set('scope', value)}
            items={(['all', 'following', 'bookmarked', 'mine'] as FeedScope[]).map((value) => ({ value, label: t(`community.scope.${value}`) }))}
          />
          {overview.data ? (
            <FilterChips
              label={t('community.categories')}
              value={values.category || ''}
              onChange={(value) => set('category', value)}
              options={[{ value: '', label: t('community.allCategories') }, ...overview.data.categories.map((category) => ({ value: category.slug, label: category.name }))]}
            />
          ) : (
            <Skeleton className="h-8 w-full" />
          )}
          <FilterBar>
            <SearchField label={t('community.search')} placeholder={t('community.search')} value={q} onChange={setQ} className="sm:col-span-2 lg:min-w-64 lg:flex-1" />
            <Select label={t('community.kind')} hideLabel value={values.kind} onChange={(event) => set('kind', event.target.value)} className="lg:w-48">
              <option value="">{t('community.allKinds')}</option>
              {POST_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`community.kinds.${kind}`)}
                </option>
              ))}
            </Select>
            {/* A Select, not a SegmentedControl: the options were cut short at desktop width and in Hindi. */}
            <Select label={t('community.sort.label')} hideLabel value={(values.sort as FeedSort) || 'latest'} onChange={(event) => set('sort', event.target.value)} className="lg:w-48">
              {(['latest', 'trending', 'top'] as FeedSort[]).map((value) => (
                <option key={value} value={value}>
                  {t(`community.sort.${value}`)}
                </option>
              ))}
            </Select>
          </FilterBar>
          {values.author ? <AuthorCard uuid={values.author} onClear={() => set('author', '')} /> : null}
          {feed.isPending ? (
            <div className="flex flex-col gap-4" role="status" aria-label={t('chat.loading')}>
              <PostCardSkeleton />
              <PostCardSkeleton />
              <PostCardSkeleton />
            </div>
          ) : feed.isError ? (
            <ErrorState description={errorText(feed.error, t) ?? t('chat.errors.load')} onRetry={() => void feed.refetch()} retrying={feed.isFetching} />
          ) : items.length === 0 ? (
            <Card>
              <EmptyState
                icon={Newspaper}
                title={t('community.emptyTitle')}
                description={filtered ? t('community.emptyFiltered') : t('community.emptyHint')}
                action={
                  filtered ? undefined : (
                    <ButtonLink to={paths.advocate.newCommunityPost} variant="secondary" icon={PenSquare}>
                      {t('community.newPost')}
                    </ButtonLink>
                  )
                }
              />
            </Card>
          ) : (
            <ul className="flex flex-col gap-4">
              {items.map((post) => (
                <li key={post.uuid}>
                  <PostCard post={post} />
                </li>
              ))}
            </ul>
          )}
          {feed.data && feed.data.pagination.last_page > 1 ? (
            <Pagination page={feed.data.pagination.page} lastPage={feed.data.pagination.last_page} total={feed.data.pagination.total} perPage={feed.data.pagination.per_page} onChange={setPage} />
          ) : null}
        </div>
        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader title={t('community.guidelines.title')} description={overview.data ? t('community.guidelines.version', { version: overview.data.guidelines.version }) : undefined} />
            <CardBody>
              {overview.isPending ? (
                <Skeleton className="h-24 w-full" />
              ) : (
                <p className="max-h-72 overflow-y-auto text-sm break-words whitespace-pre-line text-foreground">{overview.data?.guidelines.text || t('community.guidelines.none')}</p>
              )}
            </CardBody>
          </Card>
          {overview.data ? (
            <Card className="p-4">
              <p className="text-sm text-muted-strong">{t('community.myStats', { posts: overview.data.me.posts, followers: overview.data.me.followers, following: overview.data.me.following })}</p>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

/** The author whose posts are shown, with Follow / Following. */
function AuthorCard({ uuid, onClear }: { uuid: string; onClear: () => void }) {
  const { t } = useTranslation()
  const advocate = useCommunityAdvocate(uuid)
  const follow = useFollow()
  if (!advocate.data) return advocate.isPending ? <Skeleton className="h-20 w-full rounded-card" /> : null
  const data = advocate.data
  return (
    <Card className="flex flex-wrap items-center gap-3 p-4" data-testid="author-card">
      <div className="min-w-0 basis-full sm:flex-1">
        <AuthorLine author={data} size="md" />
        <p className="mt-2 text-xs text-muted">{t('community.authorStats', { posts: data.posts, followers: data.followers })}</p>
      </div>
      {!data.me ? (
        <Button
          size="sm"
          variant={data.followed_by_me ? 'secondary' : 'primary'}
          icon={data.followed_by_me ? UserCheck : UserPlus}
          loading={follow.isPending}
          aria-pressed={data.followed_by_me}
          onClick={() => follow.mutate({ advocate: data.uuid, on: !data.followed_by_me })}
        >
          {data.followed_by_me ? t('community.following') : t('community.follow')}
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" icon={X} onClick={onClear}>
        {t('community.allAuthors')}
      </Button>
    </Card>
  )
}
