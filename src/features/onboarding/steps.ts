/** Coach-mark tips of the dashboard tour, in order; a tip whose anchor is not on screen is skipped. */
export const TOUR_TIPS = {
  advocate: ['search', 'ai', 'chat'],
} as const

export type TourTip = 'search' | 'ai' | 'chat'

/** The value sent with `seen` when the dashboard tour is finished or skipped. */
export const TOUR_KEY = 'dashboard_tour'
