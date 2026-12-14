import type { TFunction } from 'i18next'
import type { Tone } from '@/components/ui'
import { formError } from '@/features/auth/formErrors'
import { ApiError } from '@/lib/api/client'
import type { AdminFeedbackEvent, AdminTicketEvent, AnnouncementPriority, AnnouncementState, FeedbackStatus, SupportPriority, SupportStatus } from './types'

export const announcementStateTone: Record<AnnouncementState, Tone> = {
  draft: 'neutral',
  scheduled: 'primary',
  active: 'success',
  ended: 'neutral',
  archived: 'neutral',
}

export const announcementPriorityTone: Record<AnnouncementPriority, Tone> = { low: 'neutral', normal: 'primary', high: 'warning', critical: 'danger' }

export const ticketStatusTone: Record<SupportStatus, Tone> = {
  open: 'primary',
  assigned: 'primary',
  in_progress: 'accent',
  waiting_for_user: 'warning',
  resolved: 'success',
  closed: 'neutral',
}

/** A ticket status as the support team reads it ("waiting for the user"; the shared label speaks to the requester). */
export function adminTicketStatus(t: TFunction, status: SupportStatus): string {
  return status === 'waiting_for_user' ? t('supportCenter.adminWaitingForUser') : t(`supportCenter.statuses.${status}`)
}

export const supportPriorityTone: Record<SupportPriority, Tone> = { low: 'neutral', normal: 'primary', high: 'warning', urgent: 'danger' }

export const feedbackStatusTone: Record<FeedbackStatus, Tone> = {
  new: 'primary',
  under_review: 'accent',
  planned: 'primary',
  in_development: 'warning',
  completed: 'success',
  rejected: 'neutral',
}

/** Error codes of the content modules that get their own translated explanation (`contentErrors.<code>`). */
const KNOWN_ERRORS = new Set([
  'announcement_not_draft',
  'announcement_archived',
  'announcement_ended',
  'announcement_acknowledge_first',
  'announcement_not_dismissible',
  'announcement_no_acknowledgement',
  'ticket_finished',
  'ticket_not_finished',
  'ticket_reopen_expired',
  'ticket_already_rated',
  'cms_draft_exists',
  'cms_no_draft',
  'cms_no_content',
  'page_not_found',
])

/** Message for a failed content write: a known error code in the UI language, otherwise the server's message. */
export function contentError(error: unknown, t: TFunction): string | null {
  if (error instanceof ApiError && KNOWN_ERRORS.has(error.code)) return t(`contentErrors.${error.code}`)
  return formError(error, t('auth.genericError'), t('auth.networkError'))
}

/** "2 h 5 min" / "3 d 4 h" from seconds; an em dash when there is no figure. */
export function formatDuration(seconds: number | null | undefined, t: TFunction): string {
  if (seconds === null || seconds === undefined) return '—'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return t('adminContent.duration.minutes', { count: Math.max(minutes, 0) })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('adminContent.duration.hours', { hours, minutes: minutes % 60 })
  return t('adminContent.duration.days', { days: Math.floor(hours / 24), hours: hours % 24 })
}

const pad = (n: number) => String(n).padStart(2, '0')

/** An ISO timestamp as the value of a `datetime-local` input (the browser's time zone). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** A `datetime-local` value (local time) as an ISO timestamp; null when empty. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Plain-text paragraphs (blank lines separate them); rendered as text nodes, never as HTML. */
export function paragraphs(text: string | null | undefined): string[] {
  return (text ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
}

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

/** One line for a ticket history entry in the UI language (the API sends a type and properties). */
export function describeTicketEvent(event: AdminTicketEvent, t: TFunction): string {
  const p = event.properties ?? {}
  const status = (value: unknown) => (value ? t(`supportCenter.statuses.${str(value)}`) : '')
  switch (event.type) {
    case 'created':
      return t('adminContent.support.events.created', { category: t(`supportCenter.categories.${str(p.category)}`) })
    case 'user_replied':
      return t('adminContent.support.events.user_replied')
    case 'admin_replied':
      return t('adminContent.support.events.admin_replied')
    case 'internal_note':
      return t('adminContent.support.events.internal_note')
    case 'reopened':
      return t('adminContent.support.events.reopened')
    case 'rated':
      return t('adminContent.support.events.rated', { rating: str(p.rating) })
    case 'assigned':
      return t('adminContent.support.events.assigned', { name: str(p.to_name) })
    case 'transferred':
      return t('adminContent.support.events.transferred', { from: str(p.from_name), to: str(p.to_name) })
    case 'unassigned':
      return t('adminContent.support.events.unassigned')
    case 'priority_changed':
      return t('adminContent.support.events.priority_changed', {
        from: t(`supportCenter.priorities.${str(p.from)}`),
        to: t(`supportCenter.priorities.${str(p.to)}`),
      })
    case 'status_changed':
      return t('adminContent.support.events.status_changed', { from: status(p.status_from), to: status(p.status_to) })
    default:
      return t('adminContent.support.events.other')
  }
}

/** One line for a feedback history entry in the UI language. */
export function describeFeedbackEvent(event: AdminFeedbackEvent, t: TFunction): string {
  const p = event.properties ?? {}
  switch (event.type) {
    case 'created':
      return t('adminContent.feedback.events.created')
    case 'status_changed':
      return t('adminContent.feedback.events.status_changed', {
        from: t(`feedbackCenter.statuses.${str(p.from)}`),
        to: t(`feedbackCenter.statuses.${str(p.to)}`),
      })
    case 'priority_changed':
      return t('adminContent.feedback.events.priority_changed', {
        from: t(`supportCenter.priorities.${str(p.from)}`),
        to: t(`supportCenter.priorities.${str(p.to)}`),
      })
    case 'category_changed':
      return t('adminContent.feedback.events.category_changed', {
        from: t(`feedbackCenter.categories.${str(p.from)}`),
        to: t(`feedbackCenter.categories.${str(p.to)}`),
      })
    case 'responded':
      return t('adminContent.feedback.events.responded')
    case 'response_removed':
      return t('adminContent.feedback.events.response_removed')
    case 'note_updated':
      return t('adminContent.feedback.events.note_updated')
    case 'duplicate_marked':
      return t('adminContent.feedback.events.duplicate_marked')
    case 'duplicate_cleared':
      return t('adminContent.feedback.events.duplicate_cleared')
    default:
      return t('adminContent.feedback.events.other')
  }
}
