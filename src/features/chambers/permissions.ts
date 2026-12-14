import type { Chamber, ChamberPermission } from './types'

/** My permission in a chamber (from GET /chambers/{chamber}); the owner always has all. */
export function chamberCan(chamber: Pick<Chamber, 'role' | 'permissions'>, permission: ChamberPermission): boolean {
  return chamber.role === 'owner' || chamber.role === 'admin' || chamber.permissions.includes(permission)
}
