import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AuthUser } from '@/features/auth/types'
import { makeUser, mockFetchRoutes, renderRoute } from '@/test/utils'

const ok = <T,>(data: T, message?: string) => ({ body: { success: true, data, message } })
const invalid = (errors: Record<string, string[]>) => ({
  status: 422,
  body: { success: false, message: 'The given data was invalid.', code: 'validation_failed', errors },
})
const session = (user: AuthUser) => ok({ user })

function bodyOf(fetchMock: ReturnType<typeof mockFetchRoutes>, suffix: string): Record<string, unknown> {
  const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith(suffix))
  expect(call, `request to ${suffix}`).toBeDefined()
  return JSON.parse(String((call![1] as RequestInit).body))
}

describe('sign in', () => {
  it('signs in with email and password and opens the role portal', async () => {
    const fetchMock = mockFetchRoutes({ 'POST /auth/login': session(makeUser(['advocate'], ['portal.advocate.access'])) })
    const { router } = renderRoute('/login')

    // One field for email or mobile: no separate method tabs.
    expect(await screen.findByLabelText('Email or mobile number')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Sign-in method' })).toBeNull()
    await userEvent.type(screen.getByLabelText('Email or mobile number'), 'asha@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'not-a-real-password')
    await userEvent.click(screen.getByLabelText('Keep me signed in'))
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
    expect(bodyOf(fetchMock, '/auth/login')).toEqual({ email: 'asha@example.test', password: 'not-a-real-password', remember: true })
    // The XSRF cookie is requested before the first state-changing request.
    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls.findIndex((url) => url.endsWith('/sanctum/csrf-cookie'))).toBeLessThan(urls.findIndex((url) => url.endsWith('/auth/login')))
  })

  it('returns to the requested page of the same portal only', async () => {
    mockFetchRoutes({ 'POST /auth/login': session(makeUser(['advocate'])) })
    const { router } = renderRoute('/login?redirect=%2Fadvocate%2Fdocuments')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'c@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-secret')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/documents'))
  })

  it('ignores redirects to another portal or another site', async () => {
    mockFetchRoutes({ 'POST /auth/login': session(makeUser(['advocate'])) })
    const { router } = renderRoute('/login?redirect=%2F%2Fevil.example%2Fadvocate')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'c@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-secret')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
  })

  it('shows server validation errors next to the field', async () => {
    mockFetchRoutes({ 'POST /auth/login': invalid({ email: ['These credentials do not match our records.'] }) })
    renderRoute('/login')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'x@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('These credentials do not match our records.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email or mobile number')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows rate-limit and account errors as an alert', async () => {
    mockFetchRoutes({
      'POST /auth/login': { status: 403, body: { success: false, message: 'This account is not active.', code: 'account_inactive' } },
    })
    renderRoute('/login')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'x@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'whatever-123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not active.')
  })

  it('signs in with a mobile OTP and shows the development test code', async () => {
    const fetchMock = mockFetchRoutes({
      'POST /auth/otp/send': ok({ phone: '+919812345678', expires_in: 600, resend_in: 60, test_code: '482913' }),
      'POST /auth/otp/login': session(makeUser(['advocate'])),
    })
    const { router } = renderRoute('/login')

    await userEvent.type(await screen.findByLabelText('Email or mobile number'), '98123 45678')
    // A number needs no password: it gets a one-time code.
    expect(screen.queryByLabelText('Password')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))

    expect(await screen.findByTestId('otp-test-code')).toHaveTextContent('482913')
    expect(screen.getByRole('button', { name: /Resend code in \d+ s/ })).toBeDisabled()
    expect(bodyOf(fetchMock, '/auth/otp/send')).toEqual({ phone: '98123 45678', purpose: 'login' })

    await userEvent.type(screen.getByLabelText('One-time code'), '48a2913')
    expect(screen.getByLabelText('One-time code')).toHaveValue('482913')
    await userEvent.click(screen.getByRole('button', { name: 'Verify and sign in' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
    expect(bodyOf(fetchMock, '/auth/otp/login')).toEqual({ phone: '+919812345678', code: '482913' })
  })

  it('offers only the enabled sign-in method', async () => {
    mockFetchRoutes({
      '/config': ok({
        branding: { app_name: 'LegalWorkspace', company_name: 'RisoDev' },
        auth: { email_password_enabled: false, mobile_otp_enabled: true, advocate_self_registration: true, advocate_verification_required: false, otp_length: 6 },
      }),
    })
    renderRoute('/login')
    expect(await screen.findByLabelText('Mobile number')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Sign-in method' })).toBeNull()
    expect(screen.queryByLabelText('Password')).toBeNull()
  })

  it('sends a signed-in user from the sign-in page to their portal', async () => {
    const { router } = renderRoute('/login', makeUser(['advocate']))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
  })

  // KNOWN_ISSUES #190: no client portal on the website — a client who signs in here is pointed to the mobile app.
  it('explains a refused client sign-in and points to the app (#198: clients sign in only in the app)', async () => {
    mockFetchRoutes({
      'POST /auth/login': {
        status: 403,
        body: { success: false, message: 'Clients use the mobile app. Sign in, register and reset your password in the app.', code: 'client_app_only' },
      },
    })
    const { router } = renderRoute('/login')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'c@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-secret')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    const notice = await screen.findByTestId('sign-in-client-app')
    expect(notice).toHaveTextContent('Clients use the mobile app')
    expect(notice).toHaveTextContent(/sign in only in the mobile app/)
    // No client page on the website any more: the notice has no link and the visitor stays on the sign-in page.
    expect(within(notice).queryByRole('link')).toBeNull()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('never opens a client portal for a client session on the website', async () => {
    mockFetchRoutes({ 'POST /auth/login': session(makeUser(['client'])) })
    const { router } = renderRoute('/login?redirect=%2Fclient%2Fdocuments')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'c@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-secret')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    // Home is sign-in: a client (app only) stays there, never in a portal.
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(document.querySelector('[data-layout^="portal"]')).toBeNull()
  })
})

describe('Super Admin sign in', () => {
  it('sends signed-out visitors of the admin panel to the admin email sign-in', async () => {
    const { router } = renderRoute('/admin/users')
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/login'))
    expect(router.state.location.search).toBe('?redirect=%2Fadmin%2Fusers')
    expect(await screen.findByText('Super Admin sign in')).toBeInTheDocument()
  })

  it('shows the admin email sign-in to a signed-out visitor of /admin/login', async () => {
    const { router } = renderRoute('/admin/login')
    expect(await screen.findByText('Super Admin sign in')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/login')
  })

  it('signs a Super Admin in from the same form, through the admin endpoint', async () => {
    const fetchMock = mockFetchRoutes({
      'POST /auth/login': { status: 403, body: { success: false, message: 'Refused.', code: 'admin_sign_in_required' } },
      'POST /auth/admin/login': session(makeUser(['super_admin'])),
    })
    const { router } = renderRoute('/login')
    await userEvent.type(await screen.findByLabelText('Email or mobile number'), 'root@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'not-a-real-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'))
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/admin/login'))).toBe(true)
  })
})

describe('registration', () => {
  it('registers an advocate directly, with optional professional details', async () => {
    const fetchMock = mockFetchRoutes({
      'POST /auth/register/email': { status: 201, body: { success: true, data: { user: makeUser(['advocate']) } } },
    })
    const { router } = renderRoute('/register')

    expect(await screen.findByText(/Verification is not needed/)).toBeInTheDocument()
    // The website registers advocates only: no role choice and nothing for clients.
    expect(screen.queryByRole('radio', { name: /A client/ })).toBeNull()
    expect(screen.queryByTestId('register-client-hint')).toBeNull()
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha Rao')
    await userEvent.type(screen.getByLabelText('Email address'), 'asha@example.test')
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough-1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'long-enough-1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
    expect(bodyOf(fetchMock, '/auth/register/email')).toEqual({
      name: 'Asha Rao',
      role: 'advocate',
      locale: 'en',
      enrollment_number: null,
      bar_council: null,
      email: 'asha@example.test',
      password: 'long-enough-1',
      password_confirmation: 'long-enough-1',
    })
  })

  it('registers an advocate with a mobile number and OTP', async () => {
    const fetchMock = mockFetchRoutes({
      'POST /auth/otp/send': ok({ phone: '+919876543210', expires_in: 600, resend_in: 60 }),
      'POST /auth/register/mobile': { status: 201, body: { success: true, data: { user: makeUser(['advocate']) } } },
    })
    const { router } = renderRoute('/register')

    await userEvent.click(await screen.findByRole('radio', { name: 'Mobile OTP' }))
    await userEvent.type(screen.getByLabelText('Full name'), 'Ravi Kumar')
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))

    // Production-like response: no test code, no test-mode notice.
    await userEvent.type(await screen.findByLabelText('One-time code'), '123456')
    expect(screen.queryByText('Development test mode')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Verify and create account' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate'))
    expect(bodyOf(fetchMock, '/auth/otp/send')).toEqual({ phone: '9876543210', purpose: 'register' })
    expect(bodyOf(fetchMock, '/auth/register/mobile')).toMatchObject({ phone: '+919876543210', code: '123456', role: 'advocate', email: null })
  })

  it('shows the advocate form even for an old client registration link', async () => {
    renderRoute('/register?role=client')
    expect(await screen.findByLabelText('Full name')).toBeInTheDocument()
    expect(screen.queryByTestId('client-register-notice')).toBeNull()
  })

  it('says advocate sign-up is closed', async () => {
    mockFetchRoutes({
      '/config': ok({ branding: {}, auth: { email_password_enabled: true, mobile_otp_enabled: true, advocate_self_registration: false } }),
    })
    renderRoute('/register')
    expect(await screen.findByTestId('registration-closed')).toHaveTextContent('New advocate accounts cannot be created right now.')
    expect(screen.queryByLabelText('Full name')).toBeNull()
  })
})

describe('password reset', () => {
  it('requests a reset link', async () => {
    const fetchMock = mockFetchRoutes({ 'POST /auth/password/forgot': ok(null) })
    renderRoute('/forgot-password')
    await userEvent.type(await screen.findByLabelText('Email address'), 'asha@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/reset link has been sent/)
    expect(bodyOf(fetchMock, '/auth/password/forgot')).toEqual({ email: 'asha@example.test' })
  })

  it('sets a new password from the emailed link', async () => {
    const fetchMock = mockFetchRoutes({ 'POST /auth/password/reset': ok(null) })
    renderRoute('/reset-password?token=abc123&email=asha%40example.test')
    expect(await screen.findByLabelText('Email address')).toHaveValue('asha@example.test')
    await userEvent.type(screen.getByLabelText('New password'), 'brand-new-pass')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'brand-new-pass')
    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/password has been reset/)
    expect(bodyOf(fetchMock, '/auth/password/reset')).toEqual({
      token: 'abc123',
      email: 'asha@example.test',
      password: 'brand-new-pass',
      password_confirmation: 'brand-new-pass',
    })
  })

  it('explains an incomplete reset link', async () => {
    renderRoute('/reset-password')
    expect(await screen.findByText(/reset link is incomplete/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password')
  })
})

describe('account and sign-out', () => {
  it('signs out from the header menu', async () => {
    const fetchMock = mockFetchRoutes({ 'POST /auth/logout': ok(null) })
    const { router } = renderRoute('/advocate', makeUser(['advocate']))

    await userEvent.click(await screen.findByRole('button', { name: 'Account menu' }))
    expect(screen.getByRole('link', { name: 'Account settings' })).toHaveAttribute('href', '/advocate/settings')
    // Phones have no room for the header's language switcher: the menu carries it (shown below 640 px only).
    const menu = document.getElementById(screen.getByRole('button', { name: 'Account menu' }).getAttribute('aria-controls') ?? '')!
    expect(within(menu).getByRole('combobox', { name: 'Language' })).toHaveValue('en')
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/logout'))).toBe(true)
  })

  it('updates the profile and applies the saved language', async () => {
    const user = makeUser(['advocate'])
    const fetchMock = mockFetchRoutes({
      '/account/devices': ok([]),
      'PATCH /account/profile': ok({ ...user, name: 'New Name', locale: 'hi' }),
    })
    renderRoute('/advocate/settings', user)

    const profile = await screen.findByRole('region', { name: 'Profile' })
    const name = within(profile).getByLabelText('Full name')
    await userEvent.clear(name)
    await userEvent.type(name, 'New Name')
    await userEvent.selectOptions(within(profile).getByLabelText('Language'), 'hi')
    await userEvent.click(within(profile).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { name: 'सेटिंग्स' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('hi')
    expect(bodyOf(fetchMock, '/account/profile')).toEqual({ name: 'New Name', email: 'test@example.com', locale: 'hi' })
  })

  it('lists mobile sign-ins and signs one out', async () => {
    const fetchMock = mockFetchRoutes({
      'GET /account/devices': ok([
        { id: '7', name: 'Pixel 9', last_used_at: '2026-12-08T09:30:00+00:00', created_at: null, expires_at: null, current: false },
      ]),
      'DELETE /account/devices/7': ok(null),
    })
    renderRoute('/advocate/settings', makeUser(['advocate']))

    const devices = await screen.findByRole('region', { name: 'Devices and sessions' })
    expect(await within(devices).findByText('Pixel 9')).toBeInTheDocument()
    await userEvent.click(within(devices).getByRole('button', { name: 'Sign out Pixel 9' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/account/devices/7') && (init as RequestInit).method === 'DELETE')).toBe(true),
    )
  })

  it('shows advocate verification as optional and unverified', async () => {
    mockFetchRoutes({ '/account/devices': ok([]) })
    renderRoute('/advocate/settings', makeUser(['advocate']))
    expect(await screen.findByRole('region', { name: 'Advocate details' })).toHaveTextContent(/Verification is not required/)
    expect(screen.getByTestId('verification-status')).toHaveTextContent('Not verified')
  })

  it('asks OTP-only users without email to add one before setting a password', async () => {
    mockFetchRoutes({ '/account/devices': ok([]) })
    renderRoute('/advocate/settings', makeUser(['advocate'], [], { email: null, has_password: false }))
    const card = await screen.findByRole('region', { name: 'Password' })
    expect(card).toHaveTextContent('Add an email address to your profile before setting a password.')
    expect(within(card).queryByLabelText('New password')).toBeNull()
  })

  it('saves the language chosen in the header to the profile', async () => {
    const user = makeUser(['advocate'])
    const fetchMock = mockFetchRoutes({ 'PATCH /account/profile': ok({ ...user, locale: 'hi' }) })
    renderRoute('/advocate', user)
    const header = (await screen.findByRole('button', { name: 'Account menu' })).closest('header')!
    await userEvent.selectOptions(within(header).getByLabelText('Language'), 'hi')
    await waitFor(() => expect(bodyOf(fetchMock, '/account/profile')).toEqual({ locale: 'hi' }))
  })
})
