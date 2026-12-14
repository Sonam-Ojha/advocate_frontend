/**
 * Feature availability of the signed-in person (Phase 16; same rules as the app's `features/auth/featureAccess.ts`):
 * `auth/me` carries `data.features` = `{key: {enabled, reason}}`, decided by the server (`FeatureGate`: platform switch,
 * user / role / plan overrides, verification requirement). The website only explains a disabled feature; the server still
 * refuses every request for it. A key the server did not send counts as enabled.
 */
import type { AuthUser } from './types'

export const FEATURE_KEYS = ['ai_assistant', 'billing', 'network', 'court_tracker', 'messaging', 'community'] as const
export type FeatureKey = (typeof FEATURE_KEYS)[number]
export type FeatureReason = 'disabled' | 'restricted' | 'verification_required'

export interface FeatureState {
  enabled: boolean
  reason: FeatureReason | null
}

const ENABLED: FeatureState = { enabled: true, reason: null }

export function featureState(user: Pick<AuthUser, 'features'> | null | undefined, key: FeatureKey): FeatureState {
  const state = user?.features?.[key]
  if (!state || typeof state.enabled !== 'boolean') return ENABLED
  return { enabled: state.enabled, reason: state.enabled ? null : (state.reason ?? 'disabled') }
}

/** Portal pages that belong to a switchable feature, by path prefix. */
const FEATURE_PAGES: { prefix: string; feature: FeatureKey }[] = [
  { prefix: '/advocate/ai', feature: 'ai_assistant' },
  { prefix: '/advocate/network', feature: 'network' },
  { prefix: '/advocate/referrals', feature: 'network' },
  { prefix: '/advocate/courts', feature: 'court_tracker' },
  { prefix: '/advocate/chat', feature: 'messaging' },
  { prefix: '/advocate/community', feature: 'community' },
]

/** The feature a portal page belongs to, or null. */
export function featureForPath(pathname: string): FeatureKey | null {
  const match = FEATURE_PAGES.find(({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  return match?.feature ?? null
}

/** The disabled feature of this page for this person (with the reason), or null when the page may open. */
export function blockedFeature(user: Pick<AuthUser, 'features'> | null | undefined, pathname: string): { feature: FeatureKey; reason: FeatureReason } | null {
  const feature = featureForPath(pathname)
  if (!feature) return null
  const state = featureState(user, feature)
  return state.enabled ? null : { feature, reason: state.reason ?? 'disabled' }
}
