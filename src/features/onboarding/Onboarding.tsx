import { CheckCircle2, ChevronRight, Circle, Compass, PartyPopper, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button, Card, IconButton, IconTile, ProgressBar } from '@/components/ui'
import { useOnboardingAction } from '@/features/preferences/queries'
import type { OnboardingState } from '@/features/preferences/types'
import { cn } from '@/lib/cn'
import { STEP_TARGETS, TOUR_KEY, TOUR_TIPS, type TourTip } from './steps'

type Portal = 'advocate' // no client portal on the website (#190)

/**
 * Dashboard onboarding (Phase 15, D6): the setup checklist card and the coach-mark tour. Everything
 * comes from `GET /account/preferences` → `onboarding`; steps are completed by real actions (no
 * demonstration records), `seen` steps when opened. Skipping hides the card (resume from Settings / Help).
 */
export function DashboardOnboarding({ portal, onboarding }: { portal: Portal; onboarding: OnboardingState }) {
  const tourSeen = onboarding.seen_tips.includes(TOUR_KEY) || onboarding.steps.some((step) => step.key === 'dashboard_tour' && step.done)
  const active = !onboarding.dismissed_at && !onboarding.completed_at
  const [tour, setTour] = useState<'auto' | 'open' | 'closed'>('auto')
  const tourOpen = tour === 'open' || (tour === 'auto' && active && !tourSeen)

  return (
    <>
      {active ? <OnboardingCard portal={portal} onboarding={onboarding} onStartTour={() => setTour('open')} /> : null}
      {tourOpen ? <CoachMarks portal={portal} onClose={() => setTour('closed')} /> : null}
    </>
  )
}

function OnboardingCard({ portal, onboarding, onStartTour }: { portal: Portal; onboarding: OnboardingState; onStartTour: () => void }) {
  const { t } = useTranslation()
  const headingId = useId()
  const action = useOnboardingAction()
  const { done, total } = onboarding.progress
  const finished = total > 0 && done >= total
  const targets = STEP_TARGETS[portal]

  const openStep = (step: OnboardingState['steps'][number]) => {
    // Only `seen` steps may be marked by opening them (the server refuses `action` steps).
    if (step.kind === 'seen' && !step.done && !targets[step.key]?.tour) action.mutate({ action: 'seen', tip: step.key })
    if (targets[step.key]?.tour) onStartTour()
  }

  return (
    <Card role="region" aria-labelledby={headingId} className="overflow-hidden" data-testid="onboarding-card">
      <div className="flex items-start gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
        <IconTile icon={finished ? PartyPopper : Compass} tone={finished ? 'success' : 'primary'} size="sm" />
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            {finished ? t('onboarding.doneTitle') : t(`onboarding.title.${portal}`)}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{finished ? t('onboarding.doneBody') : t('onboarding.description')}</p>
        </div>
        <IconButton icon={X} label={t('onboarding.skip')} onClick={() => action.mutate({ action: 'dismiss' })} className="-mt-2 -mr-2" />
      </div>
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <ProgressBar value={done} max={total} label={t('onboarding.progressLabel')} tone={finished ? 'success' : 'primary'} />
          <span className="shrink-0 text-xs font-medium text-muted-strong tabular-nums">{t('onboarding.progress', { done, total })}</span>
        </div>
        {finished ? (
          <div>
            <Button onClick={() => action.mutate({ action: 'complete' })} loading={action.isPending}>
              {t('onboarding.finish')}
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {onboarding.steps.map((step) => {
              const target = targets[step.key]
              const label = t(`onboarding.steps.${step.key}.title`)
              const content = (
                <>
                  {step.done ? (
                    <CheckCircle2 size={18} aria-hidden className="shrink-0 text-success-strong" />
                  ) : (
                    <Circle size={18} aria-hidden className="shrink-0 text-muted" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm font-medium', step.done ? 'text-muted line-through' : 'text-foreground')}>{label}</span>
                    {!step.done ? <span className="block text-xs text-muted">{t(`onboarding.steps.${step.key}.hint`)}</span> : null}
                  </span>
                  <span className="sr-only">{step.done ? t('onboarding.stepDone') : t('onboarding.stepTodo')}</span>
                  {!step.done && (target?.to || target?.tour) ? <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" /> : null}
                </>
              )
              const className = 'flex min-h-14 w-full items-center gap-3 rounded-control border border-border bg-surface px-3 py-2 text-left transition-colors'
              return (
                <li key={step.key} data-testid={`onboarding-step-${step.key}`}>
                  {step.done || (!target?.to && !target?.tour) ? (
                    <div className={cn(className, 'bg-surface-muted')}>{content}</div>
                  ) : target.to ? (
                    <Link to={target.to} onClick={() => openStep(step)} className={cn(className, 'hover:border-primary hover:bg-primary-soft')}>
                      {content}
                    </Link>
                  ) : (
                    <button type="button" onClick={() => openStep(step)} className={cn(className, 'hover:border-primary hover:bg-primary-soft')}>
                      {content}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {!finished ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">{t('onboarding.realActions')}</p>
            <Button variant="ghost" size="sm" onClick={() => action.mutate({ action: 'dismiss' })}>
              {t('onboarding.skip')}
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  )
}

/** First visible element for a tour anchor (`data-tour`). */
function findAnchor(tip: TourTip): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${tip}"]`))
  return candidates.find((el) => (typeof el.checkVisibility === 'function' ? el.checkVisibility() : true)) ?? null
}

/**
 * Coach marks: one short tip at a time next to the control it explains (search, customize, AI, chat).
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
