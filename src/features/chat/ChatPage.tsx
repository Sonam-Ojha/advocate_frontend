import { Compass, MessageCirclePlus, MessagesSquare, Newspaper, Search, SquarePen, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Button, ButtonLink, Card, EmptyState, ErrorState, IconTile, SearchField, SkeletonRows, TabPanel, Tabs } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { useDebouncedValue } from '@/features/practice/hooks'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { ConversationListItem, FilterChips, UnreadBadge } from './components'
import { ConversationView } from './ConversationView'
import { ContactPicker } from './Dialogs'
import { formatListTime, previewText } from './format'
import { useChatSearch, useGroupInvitations, useInbox } from './queries'
import { useHeartbeat } from './realtime'
import type { ConversationFilter } from './types'

type Portal = 'advocate' // no client portal on the website (#190)
type ChatTab = 'chats' | 'groups' | 'community'

const ADVOCATE_FILTERS: ConversationFilter[] = ['all', 'unread', 'direct', 'case', 'group', 'archived']

function chatPaths(portal: Portal) {
  return { list: paths[portal].chat, conversation: paths[portal].conversation }
}

/**
 * Messages (Phase 14): inbox with tabs (Chats / Groups / Community for advocates), search and
 * filters, and the open conversation. Split view from 1024 px; below that the list and the
 * conversation are separate screens (the conversation has a back button).
 */
export function ChatPage({ portal }: { portal: Portal }) {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const routes = chatPaths(portal)
  const search = params.toString() ? `?${params.toString()}` : ''
  useHeartbeat(true)

  const conversation = uuid ? (
    <ConversationView
      key={uuid}
      uuid={uuid}
      me={user?.uuid ?? null}
      onBack={desktop ? undefined : () => navigate(`${routes.list}${search}`)}
      groupInfoPath={portal === 'advocate' ? paths.advocate.groupInfo : undefined}
    />
  ) : (
    <div className="hidden h-full flex-col items-center justify-center bg-console p-6 lg:flex" data-testid="chat-select">
      <EmptyState icon={MessagesSquare} title={t('chat.selectTitle')} description={t('chat.selectHint')} />
    </div>
  )

  return (
    <div className="flex flex-col gap-4" data-testid="chat-page">
      <h1 className="sr-only">{t('chat.title')}</h1>
      <Card
        className={cn(
          'grid min-h-[28rem] grid-cols-1 overflow-hidden p-0',
          'h-[calc(100dvh-12.5rem)] md:h-[calc(100dvh-8rem)] lg:h-[calc(100dvh-8.5rem)] lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]',
        )}
      >
        {desktop || !uuid ? <ChatSidebar portal={portal} activeUuid={uuid} className="lg:border-r lg:border-border" /> : null}
        {desktop || uuid ? <div className="min-h-0 min-w-0">{conversation}</div> : null}
      </Card>
    </div>
  )
}

function ChatSidebar({ portal, activeUuid, className }: { portal: Portal; activeUuid: string; className?: string }) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const routes = chatPaths(portal)
  const advocate = portal === 'advocate'
  const requested = params.get('tab') as ChatTab | null
  const tab: ChatTab = advocate && (requested === 'groups' || requested === 'community') ? requested : 'chats'
  const filters = ADVOCATE_FILTERS
  const requestedFilter = params.get('filter') as ConversationFilter | null
  const filter: ConversationFilter = tab === 'groups' ? 'group' : requestedFilter && filters.includes(requestedFilter) ? requestedFilter : 'all'
  const [q, setQ] = useState('')
  const term = useDebouncedValue(q)
  // `?new=1` (the dashboard's "New message" action) opens the contact picker.
  const [picking, setPicking] = useState(() => params.get('new') === '1')

  const inbox = useInbox(filter, term, tab !== 'community')
  const hits = useChatSearch(tab === 'community' ? '' : term)
  const invitations = useGroupInvitations(advocate)
  const conversations = inbox.data?.pages.flatMap((page) => page.items) ?? []
  const search = params.toString() ? `?${params.toString()}` : ''
  const tabsLabel = t('chat.tabs.label')

  const setParam = (key: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === null) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )

  return (
    <div className={cn('relative flex min-h-0 flex-col bg-surface', className)} data-testid="chat-sidebar">
      <div className="flex items-center gap-2 px-4 pt-4">
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-foreground">{t('chat.title')}</h2>
        <Button size="sm" variant="secondary" icon={SquarePen} onClick={() => setPicking(true)} className="hidden lg:inline-flex">
          {t('chat.newChat.button')}
        </Button>
      </div>
      {advocate ? (
        <Tabs
          label={tabsLabel}
          value={tab}
          onChange={(value) => setParam('tab', value === 'chats' ? null : value)}
          fill
          className="mx-4 mt-3"
          items={[
            { value: 'chats', label: t('chat.tabs.chats') },
            { value: 'groups', label: t('chat.tabs.groups') },
            { value: 'community', label: t('chat.tabs.community') },
          ]}
        />
      ) : null}
      <TabPanel label={tabsLabel} value={tab} className="flex min-h-0 flex-1 flex-col">
        {tab === 'community' ? (
          <div className="p-4">
            <Card className="flex flex-col items-start gap-3 p-4 shadow-none">
              <div className="flex items-center gap-3">
                <IconTile icon={Newspaper} />
                <p className="text-sm font-semibold text-foreground">{t('chat.community.title')}</p>
              </div>
              <p className="text-sm text-muted">{t('chat.community.description')}</p>
              <ButtonLink to={paths.advocate.community()} size="sm" block>
                {t('chat.community.open')}
              </ButtonLink>
            </Card>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 border-b border-border px-4 pt-3 pb-3">
              <SearchField
                label={tab === 'groups' ? t('chat.search.groups') : t('chat.search.conversations')}
                placeholder={tab === 'groups' ? t('chat.search.groups') : t('chat.search.conversations')}
                value={q}
                onChange={setQ}
              />
              {tab === 'chats' ? (
                <FilterChips
                  scroll
                  label={t('chat.filters.label')}
                  value={filter}
                  onChange={(value) => setParam('filter', value === 'all' ? null : value)}
                  options={filters.map((value) => ({ value, label: t(`chat.filters.${value}`) }))}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <ButtonLink to={paths.advocate.newGroup} size="sm" icon={UsersRound}>
                    {t('chat.groups.create')}
                  </ButtonLink>
                  <ButtonLink to={paths.advocate.discoverGroups} size="sm" variant="secondary" icon={Compass}>
                    {t('chat.groups.discover')}
                    <UnreadBadge count={invitations.data?.items.length ?? 0} label={t('chat.groups.invitationCount', { count: invitations.data?.items.length ?? 0 })} />
                  </ButtonLink>
                </div>
              )}
            </div>
            <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pt-2 pb-24 lg:pb-4">
              {inbox.isPending ? (
                <SkeletonRows rows={6} label={t('chat.loading')} />
              ) : inbox.isError ? (
                <ErrorState className="mx-2 shadow-none" description={t('chat.errors.load')} onRetry={() => void inbox.refetch()} retrying={inbox.isFetching} />
              ) : conversations.length === 0 ? (
                term || (tab === 'chats' && filter !== 'all') ? (
                  <p className="px-4 py-8 text-center text-sm text-muted">{t('chat.inbox.noMatch')}</p>
                ) : (
                  <EmptyState
                    icon={tab === 'groups' ? UsersRound : MessagesSquare}
                    title={tab === 'groups' ? t('chat.groups.emptyTitle') : t('chat.inbox.emptyTitle')}
                    description={tab === 'groups' ? t('chat.groups.emptyHint') : t(`chat.inbox.emptyHint.${portal}`)}
                    action={
                      tab === 'groups' ? undefined : (
                        <Button icon={MessageCirclePlus} onClick={() => setPicking(true)}>
                          {t('chat.newChat.button')}
                        </Button>
                      )
                    }
                  />
                )
              ) : (
                <ul className="flex flex-col gap-0.5" aria-label={t('chat.inbox.label')}>
                  {conversations.map((conversation) => (
                    <li key={conversation.uuid}>
                      <ConversationListItem conversation={conversation} to={`${routes.conversation(conversation.uuid)}${search}`} active={conversation.uuid === activeUuid} />
                    </li>
                  ))}
                </ul>
              )}
              {inbox.hasNextPage ? (
                <div className="flex justify-center py-2">
                  <Button variant="ghost" size="sm" loading={inbox.isFetchingNextPage} onClick={() => void inbox.fetchNextPage()}>
                    {t('chat.inbox.loadMore')}
                  </Button>
                </div>
              ) : null}
              {term.trim().length >= 2 && (hits.data?.items.length ?? 0) > 0 ? (
                <section aria-label={t('chat.search.results')} className="mt-3 border-t border-border pt-3">
                  <h3 className="flex items-center gap-2 px-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                    <Search size={14} aria-hidden />
                    {t('chat.search.messages')}
                  </h3>
                  <ul className="flex flex-col">
                    {hits.data?.items.map((hit) => (
                      <li key={hit.message.uuid}>
                        <Link to={`${routes.conversation(hit.conversation.uuid)}${search}`} className="block rounded-control px-3 py-2 hover:bg-surface-muted" data-testid="search-hit">
                          <span className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{hit.conversation.title}</span>
                            <span className="shrink-0 text-xs text-muted">{formatListTime(hit.message.created_at, t, i18n.resolvedLanguage)}</span>
                          </span>
                          <span className="block truncate text-sm text-muted">{previewText(hit.message, hit.conversation, t)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </>
        )}
      </TabPanel>
      {tab !== 'community' ? (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="absolute right-4 bottom-4 inline-flex h-12 items-center gap-2 rounded-pill bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-raised hover:bg-primary-hover lg:hidden"
          data-testid="new-chat-fab"
        >
          <MessageCirclePlus size={20} aria-hidden />
          {t('chat.newChat.button')}
        </button>
      ) : null}
      <ContactPicker
        open={picking}
        onClose={() => {
          setPicking(false)
          if (params.has('new')) setParam('new', null)
        }}
        chatPath={(uuid) => routes.conversation(uuid)}
        newGroupPath={advocate ? paths.advocate.newGroup : undefined}
      />
    </div>
  )
}
