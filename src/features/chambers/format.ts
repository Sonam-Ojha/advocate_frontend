import type { TFunction } from 'i18next'
import { describeDocumentActivity } from '@/features/documents/format'
import type { DocumentActivity } from '@/features/documents/types'
import { describeActivity } from '@/features/practice/format'
import type { CaseActivity } from '@/features/practice/types'
import type { AuditEntry, MemberActivity, PracticeMember } from './types'

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

/** "Senior advocate" for a membership role key. */
export function roleLabel(role: string | null | undefined, t: TFunction): string {
  if (!role) return ''
  return t(`chambers.roleNames.${role}`, { defaultValue: role })
}

/** i18n key segment for a permission ("cases.manage" → "cases_manage"). */
export const permissionKey = (permission: string) => permission.replace(/\./g, '_')

export function permissionLabel(permission: string, t: TFunction): string {
  return t(`chambers.permissions.${permissionKey(permission)}.label`, { defaultValue: permission })
}

export function permissionDescription(permission: string, t: TFunction): string {
  return t(`chambers.permissions.${permissionKey(permission)}.description`, { defaultValue: '' })
}

interface ChamberActivityContext {
  type: string
  properties: Record<string, unknown>
  /** Member the entry is about (invited, removed, assigned …). */
  subjectUser: string | null
  /** Record the entry is about (case title, task title …). */
  subjectLabel: string | null
  actor: string | null
}

/**
 * One-line description of a chamber audit entry in the UI language. The API
 * stores only the type and structured properties (`{role}`, `{from, to}`,
 * `{contact}` masked, `{permissions}`, `{reassigned_to, counts}`).
 */
export function describeChamberActivity(entry: ChamberActivityContext, t: TFunction): string {
  const p = entry.properties ?? {}
  const name = entry.subjectUser ?? entry.actor ?? t('chambers.activity.someone')
  const role = roleLabel(str(p.role), t)
  switch (entry.type) {
    case 'member_invited':
    case 'invitation_cancelled':
    case 'invitation_rejected':
    case 'invitation_expired':
      return t(`chambers.activity.${entry.type}`, { contact: str(p.contact) || entry.subjectLabel || name, role })
    case 'invitation_accepted':
      return t('chambers.activity.invitation_accepted', { name, role })
    case 'member_role_changed':
      return t('chambers.activity.member_role_changed', { name, from: roleLabel(str(p.from), t), to: roleLabel(str(p.to), t) })
    case 'member_permissions_changed':
      return p.permissions === null
        ? t('chambers.activity.member_permissions_reset', { name })
        : t('chambers.activity.member_permissions_changed', { name })
    case 'role_permissions_changed':
    case 'role_permissions_reset':
      return t(`chambers.activity.${entry.type}`, { role: role || entry.subjectLabel || '' })
    case 'member_removed':
    case 'member_left': {
      const text = t(`chambers.activity.${entry.type}`, { name })
      const counts = p.counts as Record<string, unknown> | undefined
      if (!counts || typeof counts !== 'object') return text
      const moved = t('chambers.activity.reassigned', {
        cases: Number(counts.cases ?? 0),
        clients: Number(counts.clients ?? 0),
        hearings: Number(counts.hearings ?? 0),
        tasks: Number(counts.tasks ?? 0),
      })
      return `${text} · ${moved}`
    }
    case 'case_assigned':
    case 'client_assigned':
    case 'hearing_assigned':
    case 'task_assigned':
      return t(`chambers.activity.${entry.type}`, { subject: entry.subjectLabel ?? '', name })
    default:
      return t(`chambers.activity.${entry.type}`, { defaultValue: entry.type })
  }
}

export function describeAuditEntry(entry: AuditEntry, t: TFunction): string {
  return describeChamberActivity(
    {
      type: entry.type,
      properties: entry.properties,
      subjectUser: entry.subject_user?.name ?? null,
      subjectLabel: entry.subject?.label ?? null,
      actor: entry.actor?.name ?? null,
    },
    t,
  )
}

/**
 * Member activity: chamber entries plus case and document activity (reusing
 * their timeline texts). `memberName` names the member when an entry has no
 * other subject (e.g. they left).
 */
export function describeMemberActivity(item: MemberActivity, t: TFunction, language: string | undefined, memberName?: string): string {
  if (item.source === 'case') {
    const activity: CaseActivity = {
      uuid: '',
      type: item.type as CaseActivity['type'],
      title: str(item.properties?.title) || null,
      description: null,
      properties: item.properties ?? {},
      actor: null,
      occurred_at: item.created_at,
    }
    return describeActivity(activity, t, language)
  }
  if (item.source === 'document') {
    const activity: DocumentActivity = {
      uuid: '',
      type: item.type as DocumentActivity['type'],
      properties: item.properties ?? {},
      actor: null,
      occurred_at: item.created_at,
    }
    return describeDocumentActivity(activity, t)
  }
  return describeChamberActivity(
    {
      type: item.type,
      properties: item.properties,
      subjectUser: item.subject_user?.name ?? null,
      subjectLabel: item.case?.title ?? null,
      actor: memberName ?? null,
    },
    t,
  )
}

/** Option label for a practice member in assignment pickers: "Vikram Rao (Junior advocate)", "Asha Verma (you)". */
export function memberOptionLabel(member: PracticeMember, t: TFunction): string {
  if (member.me) return t('chambers.assign.memberMe', { name: member.name })
  if (member.role) return t('chambers.assign.memberOption', { name: member.name, role: roleLabel(member.role, t) })
  return member.name
}
