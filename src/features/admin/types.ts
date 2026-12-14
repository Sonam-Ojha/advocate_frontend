/** Phase 16: Super Admin console — admins, roles and the admin audit log (mirrors `App\Http\Controllers\Api\V1\Admin`). */

export const ADMIN_STATUSES = ['active', 'suspended', 'revoked'] as const
export type AdminStatus = (typeof ADMIN_STATUSES)[number]

export interface AdminRoleRef {
  uuid: string
  key: string
  name: string
}

export interface AdminAccount {
  uuid: string
  user: {
    uuid: string | null
    name: string | null
    email: string | null
    status: string | null
    is_advocate: boolean
    last_login_at: string | null
  }
  level: 'owner' | 'admin'
  is_owner: boolean
  is_me: boolean
  role: AdminRoleRef | null
  status: AdminStatus
  status_reason: string | null
  status_changed_at: string | null
  granted_by: string | null
  granted_at: string | null
  /** Phase 19 (D1): whether the admin has set up two-factor authentication. */
  two_factor?: { enabled: boolean; confirmed_at: string | null }
}

export interface AdminInvitationItem {
  uuid: string
  name: string | null
  email: string | null
  role: { uuid: string | null; name: string }
  expires_at: string
  created_at: string | null
}

export interface AdminRole {
  uuid: string
  key: string
  name: string
  description: string | null
  is_preset: boolean
  permissions: string[]
  admins_count: number
}

export interface AdminRolesPayload {
  roles: AdminRole[]
  /** Every module with its actions, e.g. `{key: 'advocates', actions: ['view', 'edit', 'suspend', 'export']}`. */
  modules: { key: string; actions: string[] }[]
  /** Permissions the signed-in admin may grant (a role can never hold more than its maker). */
  grantable: string[]
}

export const AUDIT_RESULTS = ['succeeded', 'refused', 'failed'] as const
export type AuditResult = (typeof AUDIT_RESULTS)[number]

export interface AdminAuditEntry {
  uuid: string
  admin: { uuid: string; name: string; email: string | null } | null
  admin_level: string | null
  admin_role: string | null
  action: string
  module: string
  target_type: string | null
  target_uuid: string | null
  changes: { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null } | null
  reason: string | null
  result: AuditResult
  request_id: string | null
  ip_address: string | null
  created_at: string | null
}

export interface AdminAuditFilters {
  module?: string
  result?: string
  from?: string
  to?: string
  search?: string
  page?: number
}
