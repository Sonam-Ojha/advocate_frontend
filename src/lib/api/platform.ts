/**
 * Phase 18 (D4): while maintenance mode is on the server answers 503 `maintenance` (with its message in the request language and
 * `meta.ends_at`). The API client reports it here so the portal can show the maintenance screen at once instead of a page error.
 */
export interface MaintenanceReport {
  message: string
  endsAt: string | null
}

const listeners = new Set<(report: MaintenanceReport) => void>()

export function isMaintenance(status: number, code: string): boolean {
  return status === 503 && code === 'maintenance'
}

export function reportMaintenance(report: MaintenanceReport): void {
  // After the failing request has settled, so listeners can safely update state.
  setTimeout(() => listeners.forEach((listener) => listener(report)), 0)
}

export function onMaintenance(listener: (report: MaintenanceReport) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
