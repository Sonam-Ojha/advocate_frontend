/**
 * Subscription refusals (Phase 11, docs/SUBSCRIPTIONS.md). The server answers
 * 402 when the advocate's access does not allow a request:
 *
 * - `subscription_read_only` — the account is in read-only mode;
 * - `feature_not_in_plan`    — the plan does not include the feature;
 * - `plan_limit_reached`     — a usage limit of the plan is reached.
 *
 * The API client reports them here so the portal can reload the access
 * state (e.g. the subscription ran out while the page was open).
 */
export const SUBSCRIPTION_REFUSALS = ['subscription_read_only', 'feature_not_in_plan', 'plan_limit_reached'] as const

export type SubscriptionRefusal = (typeof SUBSCRIPTION_REFUSALS)[number]

const listeners = new Set<(code: SubscriptionRefusal) => void>()

export function isSubscriptionRefusal(status: number, code: string): code is SubscriptionRefusal {
  return status === 402 && (SUBSCRIPTION_REFUSALS as readonly string[]).includes(code)
}

export function reportSubscriptionRefusal(code: SubscriptionRefusal): void {
  // After the failing request has settled, so listeners can safely reload data.
  setTimeout(() => listeners.forEach((listener) => listener(code)), 0)
}

export function onSubscriptionRefusal(listener: (code: SubscriptionRefusal) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
