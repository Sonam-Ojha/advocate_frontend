import type { SubscriptionAccess } from '@/features/billing/types'
import type { StartupPreferences } from '@/features/preferences/types'

/**
 * Roles mirror the backend roles seeded by `RolesAndPermissionsSeeder`.
 * Keep the two lists in sync.
 */
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADVOCATE: 'advocate',
  CLIENT: 'client',
} as const

export type Role = (typeof ROLES)[keyof typeof ROLES]

/** Roles that may self-register (never Super Admin). */
export type RegistrableRole = Exclude<Role, 'super_admin'>

export type AdvocateVerificationStatus = 'unverified' | 'pending' | 'verified'

/** Mirrors backend `App\Http\Resources\UserResource`. */
export interface AuthUser {
  uuid: string
  name: string
  email: string | null
  phone: string | null
  email_verified_at: string | null
  phone_verified_at: string | null
  locale: string
  status: 'active' | 'suspended' | 'deactivated'
  has_password: boolean
  roles: Role[]
  permissions: string[]
  advocate_profile: {
    enrollment_number: string | null
    bar_council: string | null
    verification_status: AdvocateVerificationStatus
  } | null
  last_login_at: string | null
  created_at: string | null
  /** Advocates only (Phase 11): subscription access when the session was loaded. */
  subscription?: SubscriptionAccess | null
  /** Phase 15: theme and text size saved on the server (applied at start-up, synced across devices). */
  preferences?: StartupPreferences | null
  /** Phase 16: Super Admin console access (web sessions only; null without admin access). */
  admin?: AdminSummary | null
  /**
   * Phase 16 (docs/FEATURE_CONTROL.md): each feature as this person has it, from `FeatureGate` (global switch, user / role /
   * plan override, verification). The server enforces it; the client only reads it.
   */
  features?: Record<string, UserFeatureState>
}

/** One entry of `auth/me` `data.features`. */
export interface UserFeatureState {
  enabled: boolean
  reason: 'disabled' | 'restricted' | 'verification_required' | null
}

/** Mirrors `UserResource::admin()` (backend `App\Services\Admin\AdminAccess::summary`). */
export interface AdminSummary {
  level: 'owner' | 'admin'
  /** Admin role key (null for the Owner Admin). */
  role: string | null
  role_name: string | null
  /** `AdminPermission` keys, e.g. `advocates.view`. */
  permissions: string[]
  /** False for advocate / client accounts until they use the admin sign-in (or after the idle timeout). */
  session_active: boolean
  reauth_fresh: boolean
  /** Phase 19 (D1–D2): two-factor state; the console opens only when `passed` (absent from older payloads). */
  two_factor?: AdminTwoFactorState | null
}

/** Mirrors `AdminSession::twoFactorState()` (`auth/me` `data.admin.two_factor`, `GET admin/session`, `GET admin/two-factor`). */
export interface AdminTwoFactorState {
  /** Two-factor applies to this account (always outside local / testing). */
  required: boolean
  /** A secret is confirmed. */
  enabled: boolean
  /** The code was entered in this session (the console is open). */
  passed: boolean
  /** The password was checked and the code step is open. */
  pending: boolean
  recovery_codes_left: number
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  hasRole: (role: Role | Role[]) => boolean
  hasPermission: (permission: string) => boolean
  /** Stores the user returned by a sign-in, registration or profile update. */
  setUser: (user: AuthUser | null) => void
  /** Ends this browser session (or every session with `everywhere`). */
  signOut: (options?: { everywhere?: boolean }) => Promise<void>
}

/** Where each role lands after signing in. */
export const ROLE_HOME: Record<Role, string> = {
  super_admin: '/admin',
  advocate: '/advocate',
  // KNOWN_ISSUES #190: no client portal on the website; a signed-in client sees "use the mobile app".
  client: '/client-app',
}

/** Account settings page of each role's portal. */
export const ROLE_SETTINGS: Record<Role, string> = {
  super_admin: '/admin/settings',
  advocate: '/advocate/settings',
  client: '/client-app',
}

export function homeFor(user: Pick<AuthUser, 'roles'>): string {
  const role = (['super_admin', 'advocate', 'client'] as Role[]).find((r) => user.roles.includes(r))
  return role ? ROLE_HOME[role] : '/'
}

export function settingsFor(user: Pick<AuthUser, 'roles'>): string {
  const role = (['super_admin', 'advocate', 'client'] as Role[]).find((r) => user.roles.includes(r))
  return role ? ROLE_SETTINGS[role] : '/'
}
