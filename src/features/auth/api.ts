import { apiEnvelope, apiRequest } from '@/lib/api/client'
import type { AuthUser, RegistrableRole } from './types'

/**
 * Authentication endpoints (`/api/v1/auth/*`, `/api/v1/account/*`).
 *
 * The web app always uses the Sanctum cookie session: sign-in responses carry
 * only the user, never a token.
 */
export interface SessionPayload {
  user: AuthUser
}

export interface OtpSent {
  phone: string
  expires_in: number
  resend_in: number
  /** Only returned by the development test adapter (never in production). */
  test_code?: string | null
}

export type OtpPurpose = 'login' | 'register'

/** POST /account/email/verification (Phase 09). */
export interface EmailCodeSent {
  /** `pending_provider`: no mailer is configured on the server, so no email was sent. */
  delivery: 'sent' | 'pending_provider'
  expires_at: string
  resend_after: number
  /** Only in local development with test codes turned on (never in production). */
  test_code?: string
}

export interface Device {
  /** App sign-in id (numeric string) or website session uuid. */
  id: string
  /** Phase 19 (D3): `app` = mobile app sign-in, `web` = website session (older payloads: app only). */
  kind?: 'app' | 'web'
  name: string
  /** Masked network of a website session (never a full address). */
  network?: string | null
  last_used_at: string | null
  created_at: string | null
  expires_at: string | null
  current: boolean
}

/** The website registers advocates only (KNOWN_ISSUES #190: clients register in the mobile app). */
interface RegistrationFields {
  name: string
  role: Extract<RegistrableRole, 'advocate'>
  locale?: string
  enrollment_number?: string | null
  bar_council?: string | null
  /** Phase 17 group C: the platform referral code from an invite link (`?ref=`); optional, ignored by the server when not valid. */
  referral_code?: string | null
}

const post = <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'POST', body })

export const authApi = {
  me: () => apiRequest<AuthUser>('/auth/me'),

  login: (body: { email: string; password: string; remember?: boolean }) => post<SessionPayload>('/auth/login', body),
  /** Phase 19 (D2): `two_factor` says what comes after the password (`setup`, `challenge`, or null when the console is open). */
  adminLogin: (body: { email: string; password: string }) =>
    post<SessionPayload & { two_factor?: 'setup' | 'challenge' | null }>('/auth/admin/login', body),

  sendOtp: (body: { phone: string; purpose: OtpPurpose }) => post<OtpSent>('/auth/otp/send', body),
  otpLogin: (body: { phone: string; code: string }) => post<SessionPayload>('/auth/otp/login', body),

  registerEmail: (body: RegistrationFields & { email: string; password: string; password_confirmation: string }) =>
    post<SessionPayload>('/auth/register/email', body),
  registerMobile: (body: RegistrationFields & { phone: string; code: string; email?: string | null }) =>
    post<SessionPayload>('/auth/register/mobile', body),

  forgotPassword: (body: { email: string }) => post<null>('/auth/password/forgot', body),
  resetPassword: (body: { token: string; email: string; password: string; password_confirmation: string }) =>
    post<null>('/auth/password/reset', body),

  logout: () => post<null>('/auth/logout'),
  logoutAll: () => post<null>('/auth/logout-all'),
}

export const accountApi = {
  updateProfile: (body: { name?: string; email?: string | null; locale?: string }) =>
    apiRequest<AuthUser>('/account/profile', { method: 'PATCH', body }),
  updatePassword: (body: { current_password?: string; password: string; password_confirmation: string }) =>
    apiRequest<AuthUser>('/account/password', { method: 'PUT', body }),
  updateAdvocateProfile: (body: { enrollment_number: string | null; bar_council: string | null }) =>
    apiRequest<AuthUser>('/account/advocate-profile', { method: 'PATCH', body }),
  devices: () => apiRequest<Device[]>('/account/devices'),
  /** Sends a one-time code to the profile email; the envelope carries the server's message. */
  sendEmailCode: () => apiEnvelope<EmailCodeSent>('/account/email/verification', { method: 'POST' }),
  verifyEmail: (body: { code: string }) => apiEnvelope<{ user: AuthUser }>('/account/email/verify', { method: 'POST', body }),
  revokeDevice: (id: string) => apiRequest<null>(`/account/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** Phase 19 (D3): ends one website session (ending the current one signs out here). */
  endSession: (uuid: string) => apiRequest<null>(`/account/sessions/${encodeURIComponent(uuid)}`, { method: 'DELETE' }),
}
