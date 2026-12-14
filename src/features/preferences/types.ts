/**
 * User preferences (Phase 15, D2–D6). Contract: docs/PHASE_15_PLAN.md §3, backend
 * `GET|PATCH /account/preferences`, `POST /account/preferences/reset`, `PATCH /account/onboarding`.
 * The app keeps a copy of these types — keep in sync.
 */
import type { FontSize } from '@/lib/fontSize'
import type { ThemePreference } from '@/lib/theme'

/** Why a widget or quick action cannot be used (the server decides). */
export type AvailabilityReason = 'permission' | 'subscription' | 'feature' | 'module' | (string & {})

export const ADVOCATE_WIDGETS = [
  'today_hearings',
  'upcoming_hearings',
  'active_cases',
  'pending_tasks',
  'recent_clients',
  'court_tracker',
  'income_summary',
  'expense_summary',
  'pending_fees',
  'recent_documents',
  'unread_messages',
  'notifications',
  'quick_actions',
  'ai_shortcuts',
  'chambers',
  'account_setup',
] as const

export const CLIENT_WIDGETS = [
  'next_hearing',
  'my_cases',
  'case_status',
  'my_advocate',
  'shared_documents',
  'my_fees',
  'unread_messages',
  'notifications',
  'account_setup',
] as const

export type AdvocateWidgetKey = (typeof ADVOCATE_WIDGETS)[number]
export type ClientWidgetKey = (typeof CLIENT_WIDGETS)[number]
export type WidgetKey = AdvocateWidgetKey | ClientWidgetKey

export interface WidgetPreference {
  key: WidgetKey
  visible: boolean
  available: boolean
  module: string | null
  reason: AvailabilityReason | null
}

export const QUICK_ACTION_KEYS = [
  'new_case',
  'add_client',
  'schedule_hearing',
  'upload_document',
  'add_task',
  'add_case_note',
  'record_income',
  'record_expense',
  'record_payment',
  'new_message',
  'create_reminder',
  'ask_legal_ai',
  'edit_profile',
] as const

export type QuickActionPrefKey = (typeof QUICK_ACTION_KEYS)[number]

export interface QuickActionCatalogueItem {
  key: QuickActionPrefKey
  available: boolean
  module: string | null
  reason: AvailabilityReason | null
}

export type OnboardingRole = 'advocate' | 'client'

export const ADVOCATE_STEPS = [
  'welcome',
  'profile',
  'dashboard_tour',
  'first_client',
  'first_case',
  'first_hearing',
  'first_document',
  'ai_intro',
  'chat_intro',
  'notification_settings',
] as const
export const CLIENT_STEPS = ['profile', 'case_access', 'hearing_info', 'advocate_chat', 'documents_notifications'] as const
export type OnboardingStepKey = (typeof ADVOCATE_STEPS)[number] | (typeof CLIENT_STEPS)[number]

export type OnboardingStepKind = 'action' | 'seen'

export interface OnboardingState {
  role: OnboardingRole
  /** `seen` steps are marked with `PATCH /account/onboarding {action:'seen', tip:<key>}`; `action` steps only by doing them. */
  steps: { key: OnboardingStepKey; kind: OnboardingStepKind; done: boolean }[]
  progress: { done: number; total: number }
  dismissed_at: string | null
  completed_at: string | null
  seen_tips: string[]
}

export interface Preferences {
  theme: ThemePreference
  font_size: FontSize
  dashboard: { widgets: WidgetPreference[]; is_default: boolean }
  quick_actions: { selected: QuickActionPrefKey[]; catalogue: QuickActionCatalogueItem[]; is_default: boolean }
  onboarding: OnboardingState
}

export interface PreferencesInput {
  theme?: ThemePreference
  font_size?: FontSize
  dashboard?: { widgets: { key: WidgetKey; visible: boolean }[] }
  quick_actions?: { selected: QuickActionPrefKey[] }
}

export type OnboardingAction = 'dismiss' | 'resume' | 'replay' | 'complete' | 'seen'

/** `auth/me` (`UserResource`) since Phase 15. */
export interface StartupPreferences {
  theme: ThemePreference
  font_size: FontSize
}
