/**
 * Notification channels, preferences and delivery history (Phase 07).
 * Keep in sync with backend NotificationSettingsController / DeliveryResource
 * and docs/HEARINGS_AND_REMINDERS.md.
 */
import type { Paginated } from '@/features/practice/types'

export const NOTIFICATION_CHANNELS = ['in_app', 'push', 'email', 'sms', 'whatsapp'] as const
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number]

export const DELIVERY_STATUSES = ['pending', 'sent', 'logged', 'delivered', 'failed', 'skipped'] as const
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]

/** Advocates: hearing_reminders, chamber_updates (Phase 08), subscription (Phase 11), court_updates (Phase 12), network_updates and fee_updates (Phase 13), account_updates (Phase 16, both roles); clients: hearing_reminders, hearing_updates and fee_updates. */
export type NotificationCategory = 'hearing_reminders' | 'hearing_updates' | 'chamber_updates' | 'subscription' | 'court_updates' | 'network_updates' | 'fee_updates' | 'account_updates'

export interface ChannelPreference {
  channel: NotificationChannel
  enabled: boolean
  /** The deployment has this channel switched on. */
  available: boolean
  /** Always on (in-app). */
  locked: boolean
}

export interface NotificationPreferences {
  categories: { key: NotificationCategory; channels: ChannelPreference[] }[]
}

/** PUT body: only the channels that change. */
export interface NotificationPreferencesInput {
  categories: Partial<Record<NotificationCategory, Partial<Record<NotificationChannel, boolean>>>>
}

export interface NotificationDelivery {
  uuid: string
  category: NotificationCategory
  kind: string
  /** Already translated by the API into the request language. */
  title: string
  channel: NotificationChannel
  provider: string | null
  status: DeliveryStatus
  /** Skip reason (no_email, no_phone, no_push_token) or the provider's error code. */
  error_code: string | null
  created_at: string | null
  sent_at: string | null
  delivered_at: string | null
  failed_at: string | null
}

export type DeliveryPage = Paginated<NotificationDelivery>

/** An in-app notification (`GET /account/notifications`), already translated by the API. */
export interface InAppNotification {
  id: string
  kind: string
  title: string
  body: string
  read: boolean
  created_at: string | null
  /** Where a tap leads: a `type` plus uuids only (e.g. `{type: 'post', post: uuid}`), or null. */
  link?: NotificationLink | null
}

export type NotificationLink = { type: string } & Record<string, string>

export interface InAppNotifications {
  items: InAppNotification[]
  unread_count: number
}
