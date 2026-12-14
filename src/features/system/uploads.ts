import type { TFunction } from 'i18next'
import { usePublicConfig } from './queries'

/** Phase 19 (D6): the upload limits set in the console, from `GET /config` `data.app.uploads` (MB). */
export type UploadKind = 'documents' | 'chat' | 'photo' | 'verification' | 'support'

/**
 * The largest file (MB) people may upload for `kind`: the console setting from the public config, else `fallback` (the limit the
 * feature's own payload reports) while the config loads or on an older server. The server still checks every file.
 */
export function useUploadLimitMb(kind: UploadKind, fallback: number): number {
  const value = usePublicConfig().data?.app?.uploads?.[kind]
  return typeof value === 'number' && value > 0 ? value : fallback
}

/** True when the file is larger than `mb` megabytes. */
export function exceedsUploadLimit(file: Pick<File, 'size'>, mb: number): boolean {
  return file.size > mb * 1024 * 1024
}

/** "Up to 2 MB per file" in the reader's language. */
export function uploadLimitText(t: TFunction, mb: number): string {
  return t('uploadLimits.upTo', { mb })
}

/** The message for a file over the limit, or null. */
export function uploadSizeProblem(t: TFunction, file: Pick<File, 'size' | 'name'>, mb: number): string | null {
  return exceedsUploadLimit(file, mb) ? t('uploadLimits.tooLarge', { name: file.name, mb }) : null
}
