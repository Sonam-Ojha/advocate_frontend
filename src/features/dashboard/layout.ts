import type { QuickActionCatalogueItem, QuickActionPrefKey, WidgetKey, WidgetPreference } from '@/features/preferences/types'

/**
 * Dashboard layout helpers (Phase 15, D3/D4). The server owns the registry (valid keys, defaults,
 * availability); these only edit a draft before it is saved.
 */

/** Order used when the preferences cannot be loaded (the Phase 04–14 dashboards). */
export const FALLBACK_LAYOUT: Record<'advocate' | 'client', WidgetKey[]> = {
  advocate: [
    'quick_actions',
    'active_cases',
    'notifications',
    'upcoming_hearings',
    'pending_tasks',
    'account_setup',
    'recent_clients',
    'recent_documents',
    'chambers',
    'pending_fees',
    'court_tracker',
    'ai_shortcuts',
  ],
  client: ['my_cases', 'next_hearing', 'case_status', 'my_advocate', 'notifications', 'shared_documents', 'my_fees', 'account_setup'],
}

export function fallbackWidgets(role: 'advocate' | 'client'): WidgetPreference[] {
  return FALLBACK_LAYOUT[role].map((key) => ({ key, visible: true, available: true, module: null, reason: null }))
}

/** Moves one item `by` places (−1 up, +1 down); out of range = unchanged. */
export function move<T>(items: T[], index: number, by: number): T[] {
  const target = index + by
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items
  const next = items.slice()
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}

/** Moves the item at `from` to position `to` (drag and drop). */
export function moveTo<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const next = items.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function toggleVisible(widgets: WidgetPreference[], key: WidgetKey): WidgetPreference[] {
  return widgets.map((widget) => (widget.key === key ? { ...widget, visible: !widget.visible } : widget))
}

/** The PATCH body for the layout: keys and visibility only (availability is the server's). */
export function layoutPayload(widgets: WidgetPreference[]): { key: WidgetKey; visible: boolean }[] {
  return widgets.map(({ key, visible }) => ({ key, visible }))
}

export interface QuickActionDraftItem extends QuickActionCatalogueItem {
  selected: boolean
}

/** Selected actions first (in their saved order), then the rest of the catalogue. */
export function quickActionDraft(selected: QuickActionPrefKey[], catalogue: QuickActionCatalogueItem[]): QuickActionDraftItem[] {
  const byKey = new Map(catalogue.map((item) => [item.key, item]))
  const chosen = selected.filter((key) => byKey.has(key)).map((key) => ({ ...byKey.get(key)!, selected: true }))
  const rest = catalogue.filter((item) => !selected.includes(item.key)).map((item) => ({ ...item, selected: false }))
  return [...chosen, ...rest]
}

export function selectedKeys(draft: QuickActionDraftItem[]): QuickActionPrefKey[] {
  return draft.filter((item) => item.selected).map((item) => item.key)
}
