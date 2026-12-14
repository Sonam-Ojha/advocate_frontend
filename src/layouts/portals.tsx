import { portals } from '@/routes/navigation'
import { PortalLayout } from './PortalLayout'

/** Advocate portal — /advocate/* — role: advocate. */
export function AdvocateLayout() {
  return <PortalLayout portal={portals.advocate} />
}

/** Super Admin panel — /admin/* — role: super_admin. */
export function AdminLayout() {
  return <PortalLayout portal={portals.admin} />
}
