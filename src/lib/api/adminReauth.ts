/**
 * Phase 16 (docs/ADMIN_SECURITY.md): sensitive Super Admin actions answer 403
 * `reauth_required` when the password was not confirmed in the last few
 * minutes. The admin layout registers a handler that asks for the password
 * (POST /admin/session/reauth); the API client then sends the request once
 * more. Without a handler (or when the admin cancels) the error stands.
 */
type ReauthHandler = () => Promise<boolean>

let handler: ReauthHandler | null = null
let pending: Promise<boolean> | null = null

export function isReauthRequired(status: number, code: string): boolean {
  return status === 403 && code === 'reauth_required'
}

export function setReauthHandler(next: ReauthHandler | null): () => void {
  handler = next
  return () => {
    if (handler === next) handler = null
  }
}

/** Asks once for the password even when several requests are refused together. */
export function requestReauth(): Promise<boolean> {
  if (!handler) return Promise.resolve(false)
  pending ??= handler().finally(() => {
    pending = null
  })
  return pending
}
