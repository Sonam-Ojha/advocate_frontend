import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Dialog, IconButton, Spinner } from '@/components/ui'
import { useDebouncedValue } from '@/features/practice/hooks'
import { apiRequest } from '@/lib/api/client'
import { cn } from '@/lib/cn'
import type { NavItem } from '@/routes/navigation'
import { adminResultHref, type AdminSearchResult } from './search'

/**
 * Phase 16: the console's header search (Ctrl/⌘ K). Jumps to a module the admin may open, and searches accounts,
 * tickets, feedback and announcements through the server (which applies the admin's permissions per type).
 */
export function AdminSearch({ items }: { items: NavItem[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const inputId = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const query = useDebouncedValue(text.trim(), 300)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const results = useQuery({
    queryKey: ['admin-search', query],
    queryFn: ({ signal }) => apiRequest<{ items: AdminSearchResult[] }>(`/admin/search?q=${encodeURIComponent(query)}`, { signal }),
    enabled: open && query.length >= 2,
    staleTime: 30_000,
  })

  const needle = text.trim().toLocaleLowerCase()
  const modules = needle ? items.filter((item) => t(item.labelKey).toLocaleLowerCase().includes(needle)) : items.slice(0, 8)

  const go = (to: string) => {
    setOpen(false)
    setText('')
    navigate(to)
  }

  const rowClass = 'flex w-full flex-col items-start gap-0.5 rounded-control px-3 py-2 text-left text-sm hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none'

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="hidden h-10 w-56 shrink-0 items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm text-muted shadow-card transition-colors hover:border-primary hover:text-foreground md:flex xl:w-72"
        data-testid="admin-search"
      >
        <Search size={16} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{t('adminConsole.search.placeholder')}</span>
      </button>
      <IconButton icon={Search} label={t('adminConsole.search.placeholder')} className="md:hidden" onClick={() => setOpen(true)} />
      <Dialog open={open} onClose={() => setOpen(false)} title={t('adminConsole.search.title')} closeLabel={t('ui.close')} size="lg">
        <div className="flex flex-col gap-4">
          <label htmlFor={inputId} className="sr-only">
            {t('adminConsole.search.placeholder')}
          </label>
          <input
            id={inputId}
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('adminConsole.search.placeholder')}
            autoComplete="off"
            className="h-11 w-full rounded-control border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
          />
          {modules.length > 0 ? (
            <section aria-label={t('adminConsole.search.modules')}>
              <h3 className="mb-1 px-3 text-xs font-semibold text-muted-strong">{t('adminConsole.search.modules')}</h3>
              <ul className="flex flex-col">
                {modules.map((item) => (
                  <li key={item.to}>
                    <button type="button" className={cn(rowClass, 'flex-row items-center gap-3')} onClick={() => go(item.to)}>
                      <item.icon size={16} aria-hidden className="text-muted" />
                      <span className="font-medium text-foreground">{t(item.labelKey)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {query.length >= 2 ? (
            <section aria-label={t('adminConsole.search.records')} aria-live="polite">
              <h3 className="mb-1 px-3 text-xs font-semibold text-muted-strong">{t('adminConsole.search.records')}</h3>
              {results.isPending ? (
                <div className="flex justify-center py-4 text-primary">
                  <Spinner size={18} />
                </div>
              ) : results.isError ? (
                <p className="px-3 py-2 text-sm text-danger-strong">{t('adminConsole.search.error')}</p>
              ) : results.data.items.length === 0 ? (
                <p className="px-3 py-2 text-sm text-muted">{t('adminConsole.search.empty')}</p>
              ) : (
                <ul className="flex flex-col">
                  {results.data.items.map((result) => (
                    <li key={`${result.type}-${result.uuid}`}>
                      <button type="button" className={rowClass} onClick={() => go(adminResultHref(result))}>
                        <span className="font-medium text-foreground">{result.title}</span>
                        <span className="text-xs text-muted">
                          {t(`adminConsole.search.types.${result.type}`)}
                          {result.subtitle ? ` · ${result.subtitle}` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <p className="px-3 text-xs text-muted">{t('adminConsole.search.hint')}</p>
          )}
        </div>
      </Dialog>
    </>
  )
}
