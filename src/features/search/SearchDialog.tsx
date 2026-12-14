import { ArrowRight, SearchX, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ErrorState, IconButton, SearchField, SkeletonRows } from '@/components/ui'
import { trapTab, useModalSurface } from '@/components/ui/modal'
import { useAuth } from '@/features/auth/context'
import { useDebouncedValue } from '@/features/practice/hooks'
import { cn } from '@/lib/cn'
import { RecentSearches, ResultContent, TypeChips } from './components'
import { normaliseQuery, useSearchGroups, useSearchType } from './queries'
import { SEARCH_DEBOUNCE_MS, SEARCH_MAX_LENGTH, searchTypesFor, type SearchItem, type SearchPortal, type SearchType } from './types'
import { addRecentSearch, clearRecentSearches, readRecentSearches, searchHref, searchPagePath } from './utils'

/**
 * Command-style search dialog (Phase 15, D5/D8; Ctrl/⌘ K). Typing is debounced (300 ms); results are
 * grouped by type with the matches highlighted; ↑/↓ move through results, Enter opens one, Escape
 * closes. Recent searches stay on this device only.
 */
export function SearchDialog({ open, onClose, portal }: { open: boolean; onClose: () => void; portal: SearchPortal }) {
  // Mounted only while open, so every opening starts empty.
  return open ? <SearchDialogPanel onClose={onClose} portal={portal} /> : null
}

function SearchDialogPanel({ onClose, portal }: { onClose: () => void; portal: SearchPortal }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const listId = useId()
  const [text, setText] = useState('')
  const [type, setType] = useState<SearchType | null>(null)
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches(user?.uuid))
  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS)
  const q = normaliseQuery(debounced)
  // The highlighted result; it starts at the top again whenever the query or the type changes.
  const resultsKey = `${q}|${type ?? ''}`
  const [cursor, setCursor] = useState({ key: resultsKey, index: 0 })
  const active = cursor.key === resultsKey ? cursor.index : 0
  const setActive = (update: (index: number) => number) => setCursor({ key: resultsKey, index: update(active) })
  useModalSurface(true, panel, onClose, 'input[type="search"]')

  const groups = useSearchGroups(q, type === null)
  const typed = useSearchType(q, type, 1, 10)
  const loading = q !== '' && (type === null ? groups.isPending : typed.isPending)
  const failed = type === null ? groups.isError : typed.isError

  const sections = useMemo(() => {
    if (q === '') return []
    if (type === null) return (groups.data?.groups ?? []).filter((group) => group.items.length > 0).map((group) => ({ type: group.type, total: group.total, items: group.items }))
    const page = typed.data
    return page && page.items.length > 0 ? [{ type, total: page.pagination.total, items: page.items }] : []
  }, [q, type, groups.data, typed.data])
  const flat = useMemo(() => sections.flatMap((section) => section.items), [sections])
  const offsets = useMemo(() => sections.map((_, i) => sections.slice(0, i).reduce((sum, section) => sum + section.items.length, 0)), [sections])

  const openItem = (item: SearchItem) => {
    const href = searchHref(item.link, portal)
    if (!href) return
    addRecentSearch(user?.uuid, text)
    onClose()
    void navigate(href)
  }
  const seeAll = () => {
    addRecentSearch(user?.uuid, text)
    onClose()
    void navigate(searchPagePath(portal, text.trim(), type))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (flat.length === 0) return
      event.preventDefault()
      setActive((index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = flat[active]
      if (item && searchHref(item.link, portal)) openItem(item)
      else if (text.trim().length >= 2) seeAll()
    }
  }

  const optionId = (index: number) => `${listId}-option-${index}`

  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center bg-overlay p-0 sm:p-6 sm:pt-[10vh]">
      <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => trapTab(event, panel.current)}
        className="relative flex h-dvh w-full animate-pop-in flex-col bg-surface shadow-raised focus:outline-none sm:h-auto sm:max-h-[75dvh] sm:max-w-2xl sm:rounded-card sm:border sm:border-border"
        data-testid="search-dialog"
      >
        <div className="flex items-center gap-2 border-b border-border p-3 sm:p-4">
          <h2 id={titleId} className="sr-only">
            {t('search.title')}
          </h2>
          <SearchField
            label={t('search.label')}
            placeholder={t('search.placeholder')}
            value={text}
            onChange={setText}
            size="lg"
            className="min-w-0 flex-1"
            maxLength={SEARCH_MAX_LENGTH}
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={flat.length > 0 ? optionId(active) : undefined}
            onKeyDown={onKeyDown}
          />
          <IconButton icon={X} label={t('ui.close')} onClick={onClose} />
        </div>
        <div className="border-b border-border px-3 py-2 sm:px-4">
          <TypeChips types={searchTypesFor(portal)} value={type} onChange={setType} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
          {text.trim().length < 2 ? (
            <RecentSearches
              items={recent}
              onPick={(query) => setText(query)}
              onClear={() => {
                clearRecentSearches(user?.uuid)
                setRecent([])
              }}
            />
          ) : loading || q === '' ? (
            <SkeletonRows rows={4} label={t('search.loading')} />
          ) : failed ? (
            <ErrorState description={t('search.error')} onRetry={() => void (type === null ? groups.refetch() : typed.refetch())} className="border-0 shadow-none" />
          ) : flat.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center" role="status">
              <SearchX size={28} aria-hidden className="text-muted" />
              <p className="text-sm font-medium text-foreground">{t('search.empty', { query: q })}</p>
              <p className="text-xs text-muted">{t('search.emptyHint')}</p>
            </div>
          ) : (
            <div id={listId} role="listbox" aria-label={t('search.results')} className="flex flex-col gap-3">
              {sections.map((section, sectionIndex) => (
                <div key={section.type} role="group" aria-label={t(`search.types.${section.type}`)}>
                  <p aria-hidden className="px-2 pb-1 text-xs font-semibold tracking-wide text-muted-strong uppercase">
                    {t(`search.types.${section.type}`)} <span className="tabular-nums">· {section.total}</span>
                  </p>
                  {section.items.map((item, itemIndex) => {
                    const index = offsets[sectionIndex] + itemIndex
                    const href = searchHref(item.link, portal)
                    return (
                      <div
                        key={`${item.type}-${item.uuid}`}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === active}
                        aria-disabled={href ? undefined : true}
                        onMouseEnter={() => setActive(() => index)}
                        onClick={() => openItem(item)}
                        className={cn(
                          'flex min-h-12 items-center gap-3 rounded-control px-2 py-1.5',
                          href ? 'cursor-pointer' : 'cursor-default opacity-80',
                          index === active && 'bg-primary-soft',
                        )}
                        data-testid="search-option"
                      >
                        <ResultContent item={item} query={q} />
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-muted">
          <span className="hidden sm:inline">{t('search.keyboardHint')}</span>
          <button
            type="button"
            onClick={seeAll}
            disabled={text.trim().length < 2}
            className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline disabled:opacity-50"
          >
            {t('search.seeAll')}
            <ArrowRight size={14} aria-hidden />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
