import { Crown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Checkbox, type Tone } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { permissionDescription, permissionLabel, roleLabel } from './format'
import { CHAMBER_PERMISSIONS, type ChamberInvitationStatus, type Workload } from './types'

const roleTone: Record<string, Tone> = {
  owner: 'primary',
  admin: 'primary',
  senior_advocate: 'accent',
  advocate: 'success',
  junior_advocate: 'neutral',
  staff: 'neutral',
}

export function RoleBadge({ role }: { role: string }) {
  const { t } = useTranslation()
  return (
    <Badge tone={roleTone[role] ?? 'neutral'} icon={role === 'owner' ? Crown : undefined} data-testid="role-badge">
      {roleLabel(role, t)}
    </Badge>
  )
}

const invitationTone: Record<ChamberInvitationStatus, Tone> = {
  pending: 'primary',
  accepted: 'success',
  rejected: 'neutral',
  cancelled: 'neutral',
  expired: 'warning',
}

export function InvitationStatusBadge({ status }: { status: ChamberInvitationStatus }) {
  const { t } = useTranslation()
  return <Badge tone={invitationTone[status] ?? 'neutral'}>{t(`chambers.invitations.status.${status}`, { defaultValue: status })}</Badge>
}

/** Labelled figures in a responsive grid (real values from the API; zero is a real zero). */
export function FigureGrid({ items, className }: { items: { key: string; label: string; value: number; alert?: boolean }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4', className)}>
      {items.map((item) => (
        <div key={item.key} className="min-w-0 rounded-control bg-background p-3">
          <dt className="text-xs leading-tight break-words text-muted">{item.label}</dt>
          <dd className={cn('mt-1 text-2xl font-bold text-foreground', item.alert && item.value > 0 && 'text-danger-strong')}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Checkbox per permission with its label and short description. Used for a
 * member's custom permissions (and read-only lists).
 */
export function PermissionChecklist({
  value,
  onChange,
  disabled,
  permissions = CHAMBER_PERMISSIONS,
}: {
  value: string[]
  onChange?: (next: string[]) => void
  disabled?: boolean
  permissions?: readonly string[]
}) {
  const { t } = useTranslation()
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {permissions.map((permission) => (
        <li key={permission} className="flex flex-col gap-0.5">
          <Checkbox
            label={permissionLabel(permission, t)}
            checked={value.includes(permission)}
            disabled={disabled || !onChange}
            onChange={(event) =>
              onChange?.(event.target.checked ? [...value, permission] : value.filter((item) => item !== permission))
            }
          />
          <p className="pl-6 text-xs text-muted">{permissionDescription(permission, t)}</p>
        </li>
      ))}
    </ul>
  )
}

const WORKLOAD_FIGURES = ['active_cases', 'hearings_next_7_days', 'overdue_hearings', 'open_tasks', 'overdue_tasks', 'documents_30_days'] as const

/**
 * Member workload: one row per member (name, role, last activity) with six
 * figures; the figures wrap to three per row on phones.
 */
export function WorkloadList({ items, chamberUuid, compact = false }: { items: Workload[]; chamberUuid: string; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  if (items.length === 0) return <p className="text-sm text-muted">{t('chambers.workload.empty')}</p>
  const figures = compact ? (['active_cases', 'hearings_next_7_days', 'open_tasks'] as const) : WORKLOAD_FIGURES
  return (
    <ul className="divide-y divide-border" data-testid="workload-list">
      {items.map((row) => (
        <li key={row.user.uuid} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0" data-testid="workload-row">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <Link to={paths.advocate.chamberMember(chamberUuid, row.user.uuid)} className="truncate text-sm font-medium text-primary hover:underline">
                {row.user.name}
              </Link>
              <RoleBadge role={row.role} />
            </span>
            <span className="text-xs text-muted">
              {row.last_activity_at
                ? t('chambers.workload.lastActivity', { date: formatDateTime(row.last_activity_at, i18n.resolvedLanguage) })
                : t('chambers.workload.noActivity')}
            </span>
          </div>
          <dl className={cn('grid grid-cols-3 gap-2', !compact && 'lg:grid-cols-6')}>
            {figures.map((key) => {
              const alert = (key === 'overdue_hearings' || key === 'overdue_tasks') && row[key] > 0
              return (
                <div key={key} className="flex min-w-0 flex-col justify-between gap-1 rounded-control bg-background px-2 py-1.5">
                  <dt className="text-xs leading-tight break-words text-muted">{t(`chambers.workload.${key}`)}</dt>
                  <dd className={cn('text-base font-semibold text-foreground', alert && 'text-danger-strong')}>{row[key]}</dd>
                </div>
              )
            })}
          </dl>
        </li>
      ))}
    </ul>
  )
}

