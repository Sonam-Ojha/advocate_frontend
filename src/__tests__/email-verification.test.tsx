import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { bodyOf, calls, invalid, mockApi, ok, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

const unverified = () => advocateUser({ email: 'asha@example.com', email_verified_at: null })

/** Settings page data; `extra` answers first (other cards may report load errors). */
function settingsApi(extra: ApiHandler) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    if (request.method === 'GET' && request.path === '/account/devices') return ok([])
  })
}

const sentEnvelope = (data: Record<string, unknown>, message: string) => ({ status: 200, body: { success: true, data, message } })

describe('email verification (account settings)', () => {
  it('sends a code, explains a missing mail provider, shows the local test code and verifies', async () => {
    const fetchMock = settingsApi(({ method, path }) => {
      if (method === 'POST' && path === '/account/email/verification') {
        return sentEnvelope(
          { delivery: 'pending_provider', expires_at: '2026-12-09T10:10:00+00:00', resend_after: 60, test_code: '482913' },
          'Email delivery is not configured on this server yet.',
        )
      }
      if (method === 'POST' && path === '/account/email/verify') {
        return sentEnvelope({ user: advocateUser({ email: 'asha@example.com', email_verified_at: '2026-12-09T10:01:00+00:00' }) }, 'Your email address has been verified.')
      }
    })
    renderRoute('/advocate/settings', unverified())

    const card = await screen.findByTestId('email-verification')
    expect(within(card).getByTestId('email-verification-status')).toHaveTextContent('Not verified')
    expect(card).toHaveTextContent('Chamber invitations sent to this address reach your account only after it is verified.')

    await userEvent.click(within(card).getByRole('button', { name: 'Send verification code' }))
    expect(await within(card).findByText('Email delivery is not configured on this server yet.')).toBeInTheDocument()
    expect(within(card).getByTestId('email-pending-provider')).toHaveTextContent('no email was sent')
    expect(within(card).getByTestId('email-test-code')).toHaveTextContent('482913')
    expect(within(card).getByRole('button', { name: /Resend code in \d+ s/ })).toBeDisabled()

    await userEvent.type(within(card).getByLabelText('Verification code'), '48a2913')
    expect(within(card).getByLabelText('Verification code')).toHaveValue('482913')
    await userEvent.click(within(card).getByRole('button', { name: 'Verify email' }))

    expect(await within(card).findByText('Your email address has been verified.')).toBeInTheDocument()
    expect(within(card).getByTestId('email-verification-status')).toHaveTextContent('Verified')
    expect(bodyOf(calls(fetchMock, 'POST', '/account/email/verify')[0])).toEqual({ code: '482913' })
  })

  it('shows a wrong code next to the field and the cooldown on the button', async () => {
    settingsApi(({ method, path }) => {
      if (method === 'POST' && path === '/account/email/verification') {
        return sentEnvelope({ delivery: 'sent', expires_at: '2026-12-09T10:10:00+00:00', resend_after: 0 }, 'We sent a code to your email.')
      }
      if (method === 'POST' && path === '/account/email/verify') return invalid({ code: ['The code is not correct.'] })
    })
    renderRoute('/advocate/settings', unverified())

    const card = await screen.findByTestId('email-verification')
    await userEvent.click(within(card).getByRole('button', { name: 'Send verification code' }))
    expect(await within(card).findByText('We sent a code to your email.')).toBeInTheDocument()
    expect(within(card).queryByTestId('email-test-code')).toBeNull()
    expect(within(card).queryByTestId('email-pending-provider')).toBeNull()

    await userEvent.type(within(card).getByLabelText('Verification code'), '111111')
    await userEvent.click(within(card).getByRole('button', { name: 'Verify email' }))
    expect(await within(card).findByText('The code is not correct.')).toBeInTheDocument()
    expect(within(card).getByLabelText('Verification code')).toHaveAttribute('aria-invalid', 'true')
  })

  it('mirrors the server cooldown when a code was requested too recently', async () => {
    settingsApi(({ method, path }) =>
      method === 'POST' && path === '/account/email/verification'
        ? { status: 429, body: { success: false, code: 'email_code_cooldown', message: 'Wait 42 seconds before asking for a new code.', meta: { retry_after: 42 } } }
        : undefined,
    )
    renderRoute('/advocate/settings', unverified())
    const card = await screen.findByTestId('email-verification')
    await userEvent.click(within(card).getByRole('button', { name: 'Send verification code' }))
    expect(await within(card).findByText('Wait 42 seconds before asking for a new code.')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: /Resend code in 4\d s/ })).toBeDisabled()
  })

  it('shows a verified email without the code form', async () => {
    settingsApi(() => undefined)
    renderRoute('/advocate/settings', advocateUser({ email: 'asha@example.com', email_verified_at: '2026-12-01T10:00:00+00:00' }))
    const card = await screen.findByTestId('email-verification')
    expect(within(card).getByTestId('email-verification-status')).toHaveTextContent('Verified')
    expect(card).toHaveTextContent('asha@example.com was verified on')
    expect(within(card).queryByRole('button', { name: 'Send verification code' })).toBeNull()
  })
})

describe('chamber invitations inbox', () => {
  const inboxApi = (needed: boolean) =>
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chamber-invitations') return ok({ items: [], email_verification_needed: needed })
      if (method === 'GET' && path === '/practices') return ok({ items: [], default: null })
    })

  it('says invitations to an unverified email appear after verification, with a link to settings', async () => {
    inboxApi(true)
    renderRoute('/advocate/chambers', unverified())
    const hint = await screen.findByTestId('invitations-verify-email')
    expect(hint).toHaveTextContent('Invitations sent to your email address appear here after you verify it.')
    expect(within(hint).getByRole('link', { name: 'Verify your email in Settings' })).toHaveAttribute('href', '/advocate/settings')
  })

  it('shows no hint when the email is verified', async () => {
    inboxApi(false)
    renderRoute('/advocate/chambers', advocateUser({ email_verified_at: '2026-12-01T10:00:00+00:00' }))
    expect(await screen.findByText('No pending invitations.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('invitations-verify-email')).toBeNull())
  })
})
