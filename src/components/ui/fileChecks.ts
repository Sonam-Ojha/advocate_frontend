import { fileProblem } from '@/features/documents/format'

/** True when every file passes the client-side checks (use before enabling "Upload"). */
export function filesAreValid(files: File[], limits: { allowed: string[]; maxMb: number }, t: Parameters<typeof fileProblem>[2]): boolean {
  return files.every((file) => fileProblem(file, limits, t) === null)
}
