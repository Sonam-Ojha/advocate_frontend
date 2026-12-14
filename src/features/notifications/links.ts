import { paths } from '@/routes/paths'
import type { NotificationLink } from './types'

type Portal = 'advocate' | 'admin' // no client portal on the website (#190)

/**
 * Where a tap on an in-app notification leads (Phase 14). The API sends only a
 * `type` and uuids; an unknown type, a missing uuid or a portal without that
 * page gives null (the notification is just marked read). Phase 15 adds the link types
 * of search results (client, task, document, note, conversation, library); search uses the same mapping.
 */
export function notificationHref(link: NotificationLink | null | undefined, portal: Portal): string | null {
  if (!link) return null
  const id = (key: string) => (typeof link[key] === 'string' && link[key] !== '' ? link[key] : null)
  // Phase 16 (group C): announcements, my support tickets and my feedback (advocates and clients); a ticket in the console.
  if (portal === 'admin') {
    if (link.type === 'admin_support_ticket' && id('ticket')) return paths.admin.supportTicket(id('ticket')!)
    // Phase 17 (D18): a scheduled business report is ready (download from the run history).
    if (link.type === 'report_run') return paths.admin.reports
    // Phase 19 (W2): system notices (health check changed, error group to review, backup failed).
    if (link.type === 'system_health') return paths.admin.systemHealth
    if (link.type === 'system_error') return id('error') ? paths.admin.systemError(id('error')!) : paths.admin.systemErrors
    if (link.type === 'system_backup') return paths.admin.systemBackups
    // Phase 19 (W1): a new high security alert opens it; the admin's own new console sign-in or wrong codes open two-factor.
    if (link.type === 'security_alert') return id('alert') ? paths.admin.securityAlert(id('alert')!) : paths.admin.securityAlerts
    if (link.type === 'account_security') return paths.admin.securityTwoFactor
  } else {
    // Phase 19 (W1): a new sign-in or repeated failed sign-ins (`security_new_sign_in`, `security_failed_attempts`) open the
    // devices and sessions list in the settings.
    if (link.type === 'account_security') return `${paths[portal].settings}#devices`
    if (link.type === 'announcement') return paths[portal].announcements
    if (link.type === 'support_ticket' && id('ticket')) return paths[portal].supportTicket(id('ticket')!)
    if (link.type === 'feedback' && id('feedback')) return paths[portal].feedbackItem(id('feedback')!)
  }
  // Phase 16 (group D): appeal decisions (advocates and clients); library entries published or waiting for approval (console).
  if (portal === 'admin') {
    if (link.type === 'legal_source' || link.type === 'legal_library') return paths.admin.aiLibrary
  } else if (link.type === 'appeal') {
    return paths[portal].appeals
  }
  if (portal !== 'advocate') return null
  switch (link.type) {
    // Phase 16: verification decisions and deletion request answers are shown in the advocate's settings.
    case 'verification':
    case 'deletion_request':
      return paths.advocate.settings
    case 'chat':
    case 'conversation':
      return id('conversation') ? paths.advocate.conversation(id('conversation')!) : null
    case 'group':
      return id('group') ? paths.advocate.conversation(id('group')!) : id('conversation') ? paths.advocate.conversation(id('conversation')!) : null
    case 'group_invitation':
      return paths.advocate.discoverGroups
    case 'post':
      return id('post') ? paths.advocate.communityPost(id('post')!) : null
    case 'advocate':
    case 'connection':
      return id('advocate') ? paths.advocate.networkAdvocate(id('advocate')!) : null
    case 'case':
      return id('case') ? paths.advocate.case(id('case')!) : null
    case 'court':
      return id('courtroom') ? paths.advocate.courtRoom(id('courtroom')!) : id('case') ? paths.advocate.caseCourt(id('case')!) : null
    case 'hearing':
      return id('hearing') ? paths.advocate.hearing(id('hearing')!) : id('case') ? paths.advocate.case(id('case')!) : null
    case 'client':
      return id('client') ? paths.advocate.client(id('client')!) : null
    case 'task':
      return id('task') ? paths.advocate.editTask(id('task')!) : null
    case 'document':
      return id('document') ? paths.advocate.document(id('document')!) : null
    case 'note':
      return id('case') ? `${paths.advocate.case(id('case')!)}?tab=notes` : null
    case 'library':
      return id('source') ? paths.advocate.aiLibraryEntry(id('source')!, id('section')) : null
    case 'chamber':
      return id('chamber') ? paths.advocate.chamber(id('chamber')!) : null
    case 'referral':
      return id('referral') ? paths.advocate.referral(id('referral')!) : null
    case 'fee':
      return id('fee') ? paths.advocate.fee(id('fee')!) : null
    case 'payment':
      return paths.advocate.payments
    // Phase 16: extra AI allowance (`ai_usage.extra_day|extra_month`) opens the assistant, which shows what is left.
    case 'ai_usage':
      return paths.advocate.ai
    default:
      return null
  }
}
