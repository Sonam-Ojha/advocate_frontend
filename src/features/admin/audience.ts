import type { TFunction } from 'i18next'

/**
 * Phase 19 (D11): campaigns and announcements name their audience the same way in the console — "Advocates and clients",
 * "Advocates only", "Clients only" (and "Selected people" for campaigns). Strings in `consoleAudience` (console, English only).
 */
export type AudienceKind = 'all' | 'advocates' | 'clients' | 'selected'

/** The audience of an announcement's role list (null when no role is ticked: the server refuses it). */
export function audienceOfRoles(roles: readonly string[]): Exclude<AudienceKind, 'selected'> | null {
  const advocates = roles.includes('advocate')
  const clients = roles.includes('client')
  if (advocates && clients) return 'all'
  if (advocates) return 'advocates'
  if (clients) return 'clients'
  return null
}

export function audienceLabel(t: TFunction, kind: AudienceKind | null): string {
  return t(kind ? `consoleAudience.${kind}` : 'consoleAudience.none')
}
