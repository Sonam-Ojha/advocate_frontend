import type { WidgetKey, WidgetPreference } from '@/features/preferences/types'

/**
 * Dashboard layout (Phase 15, D3). The server owns the registry (keys, order, availability); the dashboard is not
 * customizable (owner rule 2026-12-16).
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
