import type { CampaignAudience, CampaignChannel, CampaignStatus, FeatureAudience, FeatureRequestStatus } from './types'

/** Phase 18 console constants (shared by the components and pages). */
export const BOARD_STATUSES: FeatureRequestStatus[] = ['open', 'planned', 'in_progress', 'released', 'declined', 'merged']
export const AUDIENCES: FeatureAudience[] = ['both', 'advocates', 'clients']

export const CAMPAIGN_STATUSES: CampaignStatus[] = ['draft', 'scheduled', 'sending', 'sent', 'cancelled']
export const CAMPAIGN_AUDIENCES: CampaignAudience[] = ['all', 'advocates', 'clients', 'selected']
export const CAMPAIGN_CHANNELS: CampaignChannel[] = ['in_app', 'push', 'email']
/** The most people one campaign can name (as the server allows). */
export const MAX_SELECTED = 500

/** ISO time ↔ a `datetime-local` value in the browser's time zone. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
