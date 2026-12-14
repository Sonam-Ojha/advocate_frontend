/** Phase 19 security center (docs/SECURITY_CENTER.md): console types (web only, English only). */
import type { AuthUser } from '@/features/auth/types'
import type { Pagination } from '@/features/practice/types'

/** `POST auth/admin/login` → what comes after the password. */
export type TwoFactorNext = 'setup' | 'challenge' | null

export interface TwoFactorSetup {
  secret: string
  otpauth_uri: string
  issuer: string
  account: string
}

export interface TwoFactorConfirmed {
  recovery_codes: string[]
  user: AuthUser
}

export interface TwoFactorVerified {
  method: 'totp' | 'recovery'
  recovery_codes_left: number
  user: AuthUser
}

export const ALERT_STATUSES = ['open', 'acknowledged', 'resolved'] as const
export type AlertStatus = (typeof ALERT_STATUSES)[number]

export const ALERT_SEVERITIES = ['low', 'medium', 'high'] as const
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number]

export const ALERT_RULES = ['new_device', 'failed_attempts_account', 'failed_attempts_network', 'admin_new_device', 'admin_two_factor_failures'] as const
export type AlertRule = (typeof ALERT_RULES)[number]

export interface SecurityPerson {
  uuid: string
  name: string | null
  /** Masked. */
  email: string | null
  role: string | null
  is_admin: boolean
}

export interface SecurityAlert {
  uuid: string
  rule: AlertRule | string
  severity: AlertSeverity
  status: AlertStatus
  user: SecurityPerson | null
  /** Masked network (/24 or /48), never a full address. */
  network: string | null
  device: string | null
  channel: string | null
  occurrences: number
  /** Counts only. */
  details: Record<string, number | string>
  first_seen_at: string | null
  last_seen_at: string | null
  acknowledged: { by: string | null; at: string } | null
  resolved: { by: string | null; at: string; note: string | null } | null
}

export interface SecurityAlertList {
  items: SecurityAlert[]
  pagination: Pagination
  counts: { open: number; open_high: number; acknowledged: number }
}

export interface AdminSessionItem {
  uuid: string
  admin: { uuid: string; name: string | null; email: string | null; is_owner: boolean; is_me: boolean; two_factor_enabled: boolean }
  device: string | null
  network: string | null
  console_opened_at: string | null
  last_seen_at: string | null
  recently_active: boolean
  created_at: string | null
}

export interface PersonSessionItem {
  id: string
  kind: 'app' | 'web'
  device: string | null
  network: string | null
  last_seen_at: string | null
  created_at: string | null
}

export interface PersonSessions {
  user: SecurityPerson
  items: PersonSessionItem[]
}
