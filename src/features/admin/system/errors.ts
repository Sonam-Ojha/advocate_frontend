import type { Tone } from '@/components/ui'
import type { ErrorSource, ErrorStatus } from './types'

/** Phase 19 console constants of error monitoring (shared by the list and detail pages). */
export const ERROR_STATUSES: ErrorStatus[] = ['open', 'resolved', 'ignored']
export const ERROR_SOURCES: ErrorSource[] = ['server', 'web', 'app']
export const SINCE_HOURS = [1, 24, 168, 720] as const
export const ERROR_SORTS = ['last_seen', 'count', 'first_seen'] as const
export const ERROR_STATUS_TONES: Record<ErrorStatus, Tone> = { open: 'warning', resolved: 'success', ignored: 'neutral' }
