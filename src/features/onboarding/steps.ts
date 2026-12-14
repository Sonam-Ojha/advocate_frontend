import { paths } from '@/routes/paths'
import type { OnboardingStepKey } from '@/features/preferences/types'

/**
 * Where each onboarding step leads (Phase 15, D6). Whether a step is completed by the real action on
 * that page (`kind: 'action'`) or marked as seen when opened (`kind: 'seen'`,
 * `PATCH /account/onboarding {action: 'seen', tip: <step>}`) comes from the server. `tour` starts the
 * dashboard coach marks.
 */
export interface StepTarget {
  to?: string
  tour?: boolean
}

/** Website onboarding: advocates only (#190; the client steps live in the mobile app). */
export const STEP_TARGETS: Record<'advocate', Partial<Record<OnboardingStepKey, StepTarget>>> = {
  advocate: {
    welcome: { to: paths.advocate.help },
    profile: { to: paths.advocate.settings },
    dashboard_tour: { tour: true },
    first_client: { to: paths.advocate.newClient },
    first_case: { to: paths.advocate.newCase },
    first_hearing: { to: paths.advocate.newHearing() },
    first_document: { to: paths.advocate.newDocument() },
    ai_intro: { to: paths.advocate.ai },
    chat_intro: { to: paths.advocate.chat },
    notification_settings: { to: `${paths.advocate.settings}#notifications` },
  },
}

/** Coach-mark tips of the dashboard tour, in order; a tip whose anchor is not on screen is skipped. */
export const TOUR_TIPS = {
  advocate: ['search', 'customize', 'ai', 'chat'],
} as const

export type TourTip = 'search' | 'customize' | 'ai' | 'chat'

/** The value sent with `seen` when the dashboard tour is finished or skipped. */
export const TOUR_KEY = 'dashboard_tour'
