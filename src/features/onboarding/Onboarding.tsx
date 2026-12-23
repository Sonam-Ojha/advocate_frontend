import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { useOnboardingAction } from '@/features/preferences/queries'
import type { OnboardingState } from '@/features/preferences/types'
import { cn } from '@/lib/cn'
import { TOUR_KEY, TOUR_TIPS, type TourTip } from './steps'

type Portal = 'advocate' // no client portal on the website (#190)

/**
 * Dashboard onboarding (Phase 15, D6): the coach-mark tour, shown until it is finished or skipped (as the app's
 * coach marks). The setup checklist card was removed (2026-12-23): the app has none. State comes from
 * `GET /account/preferences` → `onboarding`.
 */
export function DashboardOnboarding({ portal, onboarding }: { portal: Portal; onboarding: OnboardingState }) {
  const tourSeen = onboarding.seen_tips.includes(TOUR_KEY) || onboarding.steps.some((step) => step.key === 'dashboard_tour' && step.done)
  const [closed, setClosed] = useState(false)
  return !tourSeen && !closed ? <CoachMarks portal={portal} onClose={() => setClosed(true)} /> : null
}

/** First visible element for a tour anchor (`data-tour`). */
function findAnchor(tip: TourTip): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${tip}"]`))
  return candidates.find((el) => (typeof el.checkVisibility === 'function' ? el.checkVisibility() : true)) ?? null
}

/**
 * Coach marks: one short tip at a time next to the control it explains (search, AI, chat).
 * A non-modal dialog; Escape or "Skip tour" ends it; finishing or skipping marks the tour as seen.
 */
function CoachMarks({ portal, onClose }: { portal: Portal; onClose: () => void }) {
  const { t } = useTranslation()
  const action = useOnboardingAction()
  const titleId = useId()
  const card = useRef<HTMLDivElement>(null)
  const [tips] = useState<TourTip[]>(() => TOUR_TIPS[portal].filter((tip) => findAnchor(tip) !== null))
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const tip = tips[index]

  const finish = useCallback(() => {
    action.mutate({ action: 'seen', tip: TOUR_KEY })
    onClose()
  }, [action, onClose])

  useLayoutEffect(() => {
    if (!tip) return
    const anchor = findAnchor(tip)
    const measure = () => setRect(anchor?.getBoundingClientRect() ?? null)
    anchor?.scrollIntoView?.({ block: 'nearest' })
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [tip])

  useEffect(() => {
    card.current?.focus()
  }, [index])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [finish])

  if (!tip) return null
  const last = index === tips.length - 1
  const width = 320
  const below = rect ? rect.bottom + 12 + 180 < window.innerHeight : true
  const style =
    rect && rect.width > 0
      ? {
          top: below ? rect.bottom + 12 : undefined,
          bottom: below ? undefined : window.innerHeight - rect.top + 12,
          left: Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 12),
          width,
        }
      : undefined

  return (
    <>
      {rect && rect.width > 0 ? (
        <span
          aria-hidden
          className="pointer-events-none fixed z-[55] rounded-control ring-4 ring-primary/60 transition-all"
          style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}
        />
      ) : null}
      <div
        ref={card}
        role="dialog"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={style}
        className={cn(
          'fixed z-[56] flex animate-pop-in flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-raised focus:outline-none',
          !style && 'inset-x-3 bottom-24 md:inset-x-auto md:right-6 md:bottom-6 md:w-80',
        )}
        data-testid="coach-mark"
      >
        <p className="text-xs font-medium text-primary">{t('onboarding.tour.counter', { current: index + 1, total: tips.length })}</p>
        <h2 id={titleId} className="text-sm font-semibold text-foreground">
          {t(`onboarding.tour.${tip}.title`)}
        </h2>
        <p className="text-sm text-muted-strong">{t(`onboarding.tour.${tip}.body`)}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={finish} className="rounded-sm text-sm font-medium text-muted-strong hover:text-foreground hover:underline">
            {t('onboarding.tour.skip')}
          </button>
          <div className="flex gap-2">
            {index > 0 ? (
              <Button size="sm" variant="secondary" onClick={() => setIndex(index - 1)}>
                {t('onboarding.tour.back')}
              </Button>
            ) : null}
            <Button size="sm" onClick={() => (last ? finish() : setIndex(index + 1))}>
              {last ? t('onboarding.tour.done') : t('onboarding.tour.next')}
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
