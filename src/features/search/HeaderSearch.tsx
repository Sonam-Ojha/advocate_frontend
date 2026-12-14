import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchDialog } from './SearchDialog'
import type { SearchPortal } from './types'

function isMac(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
}

/**
 * Header search (Phase 15, D8): a search field on wide screens, an icon on phones, and Ctrl/⌘ K from
 * anywhere in the portal. Opens the search dialog.
 */
export function HeaderSearch({ portal }: { portal: SearchPortal }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const shortcut = isMac() ? '⌘K' : 'Ctrl K'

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

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="hidden h-10 w-56 shrink-0 items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm text-muted shadow-card transition-colors hover:border-primary hover:text-foreground md:flex xl:w-72"
        data-tour="search"
        data-testid="header-search"
      >
        <Search size={16} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{t('search.trigger')}</span>
        <kbd aria-hidden className="rounded-sm border border-border bg-surface-muted px-1.5 py-0.5 font-sans text-[11px] text-muted-strong">
          {shortcut}
        </kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('search.trigger')}
        title={t('search.trigger')}
        className="inline-flex size-11 items-center justify-center rounded-control text-muted transition-colors hover:bg-primary-soft hover:text-primary md:hidden"
        data-tour="search"
      >
        <Search size={20} aria-hidden />
      </button>
      <SearchDialog open={open} onClose={() => setOpen(false)} portal={portal} />
    </>
  )
}
