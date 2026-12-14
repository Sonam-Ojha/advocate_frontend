import { MessageSquare, MessageSquarePlus, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, ButtonLink, Card, EmptyState, Input, Pagination, Select } from '@/components/ui'
import { getLocale } from '@/config/locales'
import { formatDateTime } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { useDebouncedValue } from '@/features/practice/hooks'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { KindBadge } from './Setup'
import { useAiConversations } from './queries'
import { AI_CONVERSATION_KINDS, type AiConversationKind } from './types'

const PER_PAGE = 20

/** The user's conversations, newest activity first, with search, a kind filter and pages. */
export function ConversationList({ activeUuid }: { activeUuid: string | null }) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<AiConversationKind | ''>('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useAiConversations({ search: q, kind, page, per_page: PER_PAGE })
  const data = query.data

  return (
    <Card role="region" aria-labelledby="ai-conversations-heading" className="flex min-w-0 flex-col" data-testid="ai-conversations">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <h2 id="ai-conversations-heading" className="text-base font-semibold text-foreground">
          {t('ai.list.title')}
        </h2>
        <ButtonLink to={paths.advocate.newAiConversation} size="sm" variant="secondary" icon={MessageSquarePlus}>
          {t('ai.list.new')}
        </ButtonLink>
      </div>
      <div className="grid grid-cols-1 gap-2 px-4 pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)] lg:grid-cols-1">
        <Input
          type="search"
          label={t('ai.list.search')}
          hideLabel
          placeholder={t('ai.list.search')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
        <Select
          label={t('ai.list.kind')}
          hideLabel
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as AiConversationKind | '')
            setPage(1)
          }}
          data-testid="ai-kind-filter"
        >
          <option value="">{t('ai.list.allKinds')}</option>
          {AI_CONVERSATION_KINDS.map((value) => (
            <option key={value} value={value}>
              {t(`ai.kinds.${value}`)}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-3 p-4">
        {!data ? (
          <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : data.items.length === 0 ? (
          q || kind ? (
            <EmptyState icon={Search} title={t('ai.list.noMatches')} as="h3" className="py-6" />
          ) : (
            <EmptyState icon={MessageSquare} title={t('ai.list.emptyTitle')} description={t('ai.list.empty')} as="h3" className="py-6" />
          )
        ) : (
          <ul className="-mx-2 flex flex-col gap-1" aria-label={t('ai.list.title')}>
            {data.items.map((item) => {
              const active = item.uuid === activeUuid
              return (
                <li key={item.uuid}>
                  <Link
                    to={paths.advocate.aiConversation(item.uuid)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-w-0 flex-col gap-0.5 rounded-control px-3 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
                      active ? 'bg-primary-soft' : 'hover:bg-surface-muted',
                    )}
                  >
                    <span className={cn('truncate text-sm font-medium', active ? 'text-primary' : 'text-foreground')}>{item.title}</span>
                    {item.kind && item.kind !== 'general' ? (
                      <span className="flex min-w-0 items-center gap-2 text-xs text-muted">
                        <KindBadge kind={item.kind} />
                        <span className="truncate">{(item.kind === 'case' ? item.context?.case?.title : item.context?.document?.title) ?? ''}</span>
                      </span>
                    ) : null}
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted">
                      <span className="truncate">
                        {[formatDateTime(item.last_message_at ?? item.created_at, i18n.resolvedLanguage), t('ai.list.messages', { count: item.message_count })]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {item.language !== 'en' ? <Badge className="shrink-0">{getLocale(item.language).nativeName}</Badge> : null}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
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
    </Card>
  )
}
