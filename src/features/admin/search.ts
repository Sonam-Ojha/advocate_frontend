import { paths } from '@/routes/paths'

/** One result of `GET /admin/search` (account-level data only, contact details masked by the server). */
export interface AdminSearchResult {
  type: 'advocate' | 'client' | 'ticket' | 'feedback' | 'announcement' | 'admin'
  uuid: string
  title: string
  subtitle: string | null
}

export function adminResultHref(result: AdminSearchResult): string {
  switch (result.type) {
    case 'advocate':
      return paths.admin.advocate(result.uuid)
    case 'client':
      return paths.admin.client(result.uuid)
    case 'ticket':
      return paths.admin.supportTicket(result.uuid)
    case 'feedback':
      return paths.admin.feedbackItem(result.uuid)
    case 'announcement':
      return paths.admin.announcement(result.uuid)
    case 'admin':
      return paths.admin.admins
  }
}
