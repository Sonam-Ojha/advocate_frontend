import { SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { Button } from './Button'

/**
 * A "Filters" button and the panel it opens (closed at first). `button` goes in the page actions, `wrap` goes around
 * the filter bar: it slides down and fades in when opened; closed, it takes no space and is out of reach (inert).
 */
export function useFilterPanel(id: string) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  const button = (
    <Button variant="secondary" icon={SlidersHorizontal} aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
      {t('ui.filters')}
    </Button>
  )

  const wrap = (children: ReactNode) => (
    <div
      id={id}
      inert={!open}
      className={cn(
        'grid transition-all duration-300 ease-out motion-reduce:transition-none',
        open ? 'visible grid-rows-[1fr] opacity-100' : 'invisible -mb-6 grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={cn('transition-transform duration-300 ease-out', open ? 'translate-y-0' : '-translate-y-3')}>{children}</div>
      </div>
    </div>
  )

  return { open, button, wrap }
}
