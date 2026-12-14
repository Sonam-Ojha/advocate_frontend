import {
  Briefcase,
  CalendarClock,
  FileText,
  Handshake,
  History,
  Library,
  ListTodo,
  MessagesSquare,
  Newspaper,
  StickyNote,
  Trash2,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import type { SearchItem, SearchType } from './types'
import { highlightParts, resultSubtitle } from './utils'

const searchIcons: Record<SearchType, LucideIcon> = {
  cases: Briefcase,
  clients: Users,
  hearings: CalendarClock,
  tasks: ListTodo,
  documents: FileText,
  notes: StickyNote,
  advocates: UserRound,
  referrals: Handshake,
  chats: MessagesSquare,
  groups: UsersRound,
  posts: Newspaper,
  library: Library,
}

/** Text with the query's words wrapped in `<mark>` — text nodes only, never HTML from the server. */
export function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, index) => (part.match ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>))}
    </>
  )
}

/** One result: type icon, highlighted title and subtitle. */
export function ResultContent({ item, query, showType = false }: { item: SearchItem; query: string; showType?: boolean }) {
  const { t, i18n } = useTranslation()
  const subtitle = resultSubtitle(item, i18n.resolvedLanguage)
  const Icon = searchIcons[item.type] ?? FileText
  return (
    <>
      <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">
          <Highlight text={item.title} query={query} />
        </span>
        {subtitle || showType ? (
          <span className="block truncate text-xs text-muted">
            {showType ? `${t(`search.types.${item.type}`)}${subtitle ? ' · ' : ''}` : null}
            {subtitle ? <Highlight text={subtitle} query={query} /> : null}
          </span>
        ) : null}
      </span>
    </>
  )
}

/** Category chips ("All" + each type). `aria-pressed` buttons in a labelled group. */
export function TypeChips({
  types,
  value,
  onChange,
  counts,
  className,
}: {
  types: readonly SearchType[]
  value: SearchType | null
  onChange: (type: SearchType | null) => void
  counts?: Partial<Record<SearchType, number>>
  className?: string
}) {
  const { t } = useTranslation()
  const chip = (active: boolean) =>
    cn(
      'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-pill border px-3 text-xs font-medium transition-colors',
      active ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-muted-strong hover:border-primary hover:text-foreground',
    )
  return (
    <div role="group" aria-label={t('search.filterLabel')} className={cn('flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]', className)}>
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className={chip(value === null)}>
        {t('search.all')}
      </button>
      {types.map((type) => (
        <button key={type} type="button" aria-pressed={value === type} onClick={() => onChange(type)} className={chip(value === type)}>
          {t(`search.types.${type}`)}
          {counts?.[type] ? <span className="tabular-nums opacity-80">{counts[type]}</span> : null}
        </button>
      ))}
    </div>
  )
}

/** Recent searches on this device, with a "clear history" control. */
export function RecentSearches({ items, onPick, onClear }: { items: string[]; onPick: (query: string) => void; onClear: () => void }) {
  const { t } = useTranslation()
  if (items.length === 0) return <p className="px-1 py-4 text-sm text-muted">{t('search.hint')}</p>
  return (
    <div className="flex flex-col gap-2" data-testid="recent-searches">
      <div className="flex items-center justify-between gap-2 px-1">
        <h3 className="text-xs font-semibold tracking-wide text-muted-strong uppercase">{t('search.recent')}</h3>
        <button type="button" onClick={onClear} className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-primary hover:underline">
          <Trash2 size={14} aria-hidden />
          {t('search.clearHistory')}
        </button>
      </div>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item}>
            <button
              type="button"
              onClick={() => onPick(item)}
              className="flex min-h-10 w-full items-center gap-3 rounded-control px-2 text-left text-sm text-foreground hover:bg-surface-muted"
            >
              <History size={16} aria-hidden className="shrink-0 text-muted" />
              <span className="truncate">{item}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="px-1 text-xs text-muted">{t('search.recentPrivacy')}</p>
    </div>
  )
}
