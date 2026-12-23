import type { UseQueryResult } from '@tanstack/react-query'
import { MessagesSquare, Search, SquarePen } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Button, EmptyState, ErrorState, IconTile, Pagination, SearchField, SkeletonRows } from '@/components/ui'
import { FilterChips } from '@/features/chat/components'
import { formatListTime } from '@/features/chat/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { aiLang, aiLanguageName, uiAiLanguage } from './format'
import { useAiConversations } from './queries'
import { KindBadge } from './Setup'
import { AiUsageSummary } from './StatusPanels'
import { AI_CONVERSATION_KINDS, type AiConversation, type AiConversationKind, type AiStatus } from './types'

const PER_PAGE = 20

/** Second line of a row: the case / document it is about, or how many messages a general chat has. */
function RowContext({ item }: { item: AiConversation }) {
  const { t, i18n } = useTranslation()
  const kind = item.kind ?? 'general'
  const caseContext = item.context?.case
  const context =
    kind === 'case' && caseContext
      ? [caseContext.title, caseContext.case_number].filter(Boolean).join(' · ')
      : kind === 'document'
        ? (item.context?.document?.title ?? '')
        : t('ai.list.messages', { count: item.message_count })
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
      {kind !== 'general' ? <KindBadge kind={kind} /> : null}
      <span className="min-w-0 flex-1 truncate">{context}</span>
      {/* Only a language fixed to other than the app's is worth a badge. */}
      {item.language !== 'auto' && item.language !== uiAiLanguage(i18n.resolvedLanguage) ? (
        <Badge className="shrink-0">
          <span lang={aiLang(item.language)}>{aiLanguageName(item.language, t)}</span>
        </Badge>
      ) : null}
    </span>
  )
}

/**
 * Chat history (the left rail; on its own at /advocate/ai/history below 1024 px): "New chat", search and
 * kind chips once there is something to search, the conversations newest first, and today's usage.
 * Search and filter live in state, never in the URL, so a typed question in the chat pane is kept.
 */
export function ConversationList({
  activeUuid,
  newChatActive = false,
  status,
  className,
}: {
  activeUuid: string | null
  /** The new chat is open next to the list (desktop). */
  newChatActive?: boolean
  status: UseQueryResult<AiStatus>
  className?: string
}) {
  const { t, i18n } = useTranslation()
  const headingId = useId()
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<AiConversationKind | ''>('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAiConversations({ search: q, kind, page, per_page: PER_PAGE })
  const searchRef = useRef<HTMLInputElement>(null)
  const data = query.data
  // Judged by the page on screen too: while a cleared search is debounced (or its list loads) the old
  // page is still shown, so the search field must stay (it has the focus) and "no matches" still applies.
  const filtered = search.trim() !== '' || q !== '' || kind !== '' || query.isPlaceholderData
  const showFilters = (data?.pagination.total ?? 0) > 0 || filtered

  const clearFilters = () => {
    setSearch('')
    setKind('')
    setPage(1)
    searchRef.current?.focus()
  }

  return (
    <section role="region" aria-labelledby={headingId} className={cn('flex min-h-0 min-w-0 flex-col bg-surface', className)} data-testid="ai-conversations">
      <div className="px-4 pt-4">
        <h2 id={headingId} className="truncate text-lg font-semibold text-foreground">
          {t('ai.history.title')}
        </h2>
      </div>

      <div className="px-2 pt-3" data-testid="ai-new-chat">
        <Link
          to={paths.advocate.ai}
          aria-current={newChatActive ? 'page' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-control px-3 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
            newChatActive ? 'bg-primary-soft text-primary' : 'text-foreground hover:bg-console',
          )}
        >
          <IconTile icon={SquarePen} size="sm" tone="primary" />
          <span className="text-sm font-semibold">{t('ai.list.newChat')}</span>
        </Link>
      </div>

      {showFilters ? (
        <div className="flex flex-col gap-2 border-b border-border px-4 py-3">
          <SearchField
            label={t('ai.list.search')}
            placeholder={t('ai.list.searchPlaceholder')}
            inputRef={searchRef}
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
          />
          <div data-testid="ai-kind-filter">
            <FilterChips<AiConversationKind | ''>
              label={t('ai.list.kind')}
              scroll
              value={kind}
              onChange={(value) => {
                setKind(value)
                setPage(1)
              }}
              options={[{ value: '', label: t('ai.list.allKinds') }, ...AI_CONVERSATION_KINDS.map((value) => ({ value, label: t(`ai.kinds.${value}`) }))]}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3 border-b border-border" />
      )}

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {!data ? (
          query.isError ? (
            <ErrorState className="mx-2 px-4 py-6 shadow-none" onRetry={() => void query.refetch()} retrying={query.isFetching} />
          ) : (
            <SkeletonRows rows={6} label={t('practice.loading')} />
          )
        ) : data.items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={Search}
              title={t('ai.list.noMatches')}
              description={t('ai.list.noMatchesHint')}
              as="h3"
              className="px-4 py-8"
              action={
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  {t('ai.list.clearFilters')}
                </Button>
              }
            />
          ) : (
            <EmptyState icon={MessagesSquare} title={t('ai.list.emptyTitle')} description={t('ai.list.empty')} as="h3" className="px-4 py-8" />
          )
        ) : (
          <ul className="flex flex-col gap-0.5" aria-label={t('ai.history.title')}>
            {data.items.map((item) => {
              const active = item.uuid === activeUuid
              return (
                <li key={item.uuid}>
                  <Link
                    to={paths.advocate.aiConversation(item.uuid)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-w-0 flex-col gap-0.5 rounded-control px-3 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
                      active ? 'bg-primary-soft' : 'hover:bg-console',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', active ? 'text-primary' : 'text-foreground')}>{item.title}</span>
                      <span className="shrink-0 text-xs text-muted">{formatListTime(item.last_message_at ?? item.created_at, t, i18n.resolvedLanguage)}</span>
                    </span>
                    <RowContext item={item} />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {data ? (
          <Pagination
            className="px-2 pt-3"
            page={data.pagination.page}
            lastPage={data.pagination.last_page}
            total={data.pagination.total}
            perPage={data.pagination.per_page}
            onChange={setPage}
          />
        ) : null}
      </div>

      {status.data ? (
        <div className="shrink-0 border-t border-border p-3">
          <AiUsageSummary status={status.data} />
        </div>
      ) : null}
    </section>
  )
}
