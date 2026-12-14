import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DeletionRequest, MyVerificationState, VerificationRequest } from '@/features/admin/people/types'
import { calls, mockApi, ok, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const advocate = () => makeUser(['advocate'], ['portal.advocate.access'])

const request = (overrides: Partial<VerificationRequest> = {}): VerificationRequest => ({
  uuid: 'ver-1',
  method: 'manual',
  status: 'submitted',
  bar_council: 'Bar Council of Delhi',
  enrollment_number: 'D/1234/2018',
  enrollment_date: '2018-07-01',
  name_on_roll: 'Test User',
  note: null,
  info_request: null,
  info_requested_at: null,
  decision_reason: null,
  decided_at: null,
  cancelled_at: null,
  reverification: null,
  submitted_at: '2026-12-10T10:00:00+00:00',
  documents: [{ uuid: 'doc-1', kind: 'enrollment_certificate', original_name: 'certificate.pdf', mime_type: 'application/pdf', size_bytes: 2048, uploaded_at: '2026-12-10T10:00:00+00:00' }],
  ...overrides,
})

const state = (overrides: Partial<MyVerificationState> = {}): MyVerificationState => ({
  method: 'manual',
  status: 'unverified',
  profile: { enrollment_number: 'D/1234/2018', bar_council: 'Bar Council of Delhi' },
  current: null,
  can_submit: true,
  history: [],
  limits: { max_documents: 5, max_file_mb: 10, types: ['pdf', 'jpg', 'jpeg', 'png'] },
  document_kinds: ['enrollment_certificate', 'bar_id_card', 'practice_certificate', 'other'],
  ...overrides,
})

const deletion = (overrides: Partial<DeletionRequest> = {}): DeletionRequest => ({
  uuid: 'del-1',
  status: 'pending',
  reason: 'Moving abroad',
  response: null,
  requested_at: '2026-12-10T10:00:00+00:00',
  decided_at: null,
  cancelled_at: null,
  erases_data: false,
  ...overrides,
})

/** The settings page also loads devices, notification settings, …; only the people endpoints matter here. */
function settingsApi(handler: ApiHandler) {
  return mockApi((request) => handler(request) ?? (request.method === 'GET' && request.path === '/account/deletion-request' ? ok({ request: null }) : undefined))
}

const formOf = (call: { init?: RequestInit }) => call.init?.body as FormData

describe('advocate: enrollment verification card (Phase 16)', () => {
  it('applies with roll details and a document (multipart) and says the check is manual', async () => {
    let submitted = false
    const fetchMock = settingsApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(state())
      if (method === 'POST' && path === '/account/verification') {
        submitted = true
        return { status: 201, body: { success: true, data: state({ status: 'pending', current: request(), can_submit: false, history: [request()] }), message: 'Your verification request has been sent. The platform team checks it by hand.' } }
      }
      return undefined
    })
    renderRoute('/advocate/settings', advocate())

    const card = await screen.findByTestId('verification-card')
    expect(within(card).getByText(/There is no automatic check/)).toBeInTheDocument()
    await userEvent.click(await within(card).findByRole('button', { name: 'Apply for verification' }))
    const form = within(card).getByTestId('verification-form')
    expect(within(form).getByLabelText(/Bar council/)).toHaveValue('Bar Council of Delhi')
    await userEvent.type(within(form).getByLabelText(/Name on the roll/), 'Test User')
    const send = within(form).getByRole('button', { name: 'Send for review' })
    expect(send).toBeDisabled()
    await userEvent.upload(within(form).getByTestId('file-upload-input'), new File(['%PDF'], 'bar-card.pdf', { type: 'application/pdf' }))
    await userEvent.selectOptions(within(form).getByLabelText('What is bar-card.pdf?'), 'bar_id_card')
    await userEvent.click(send)

    await waitFor(() => expect(submitted).toBe(true))
    const body = formOf(calls(fetchMock, 'POST', '/account/verification')[0])
    expect(body.get('bar_council')).toBe('Bar Council of Delhi')
    expect(body.get('enrollment_number')).toBe('D/1234/2018')
    expect(body.get('name_on_roll')).toBe('Test User')
    expect(body.has('enrollment_date')).toBe(false)
    expect((body.get('documents[0][file]') as File).name).toBe('bar-card.pdf')
    expect(body.get('documents[0][kind]')).toBe('bar_id_card')
    expect(await screen.findByText('Your verification request has been sent. The platform team checks it by hand.')).toBeInTheDocument()
    expect(await within(card).findByTestId('my-verification-request')).toBeInTheDocument()
  })

  it('shows the reviewer question, adds documents to the open request and opens the own file through the API', async () => {
    const needsInfo = state({ status: 'pending', current: request({ status: 'needs_info', info_request: 'Please add your Bar ID card.' }), can_submit: false })
    const api = settingsApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(needsInfo)
      if (method === 'POST' && path === '/account/verification/documents') return { status: 200, body: { success: true, data: needsInfo, message: 'Documents added. Your request is back with the reviewer.' } }
      return undefined
    })
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).endsWith('/account/verification/documents/doc-1')
        ? Promise.resolve(new Response('%PDF-1.4', { status: 200, headers: { 'Content-Type': 'application/pdf' } }))
        : api(input, init),
    )
    vi.stubGlobal('fetch', fetchMock)
    const createObjectURL = vi.fn(() => 'blob:own')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    renderRoute('/advocate/settings', advocate())

    const current = await screen.findByTestId('my-verification-request')
    expect(within(current).getByText('Please add your Bar ID card.')).toBeInTheDocument()
    expect(within(screen.getByTestId('verification-card')).queryByRole('button', { name: 'Apply again' })).toBeNull()

    await userEvent.click(within(current).getByRole('button', { name: 'Open certificate.pdf' }))
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled())
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/account/verification/documents/doc-1'))).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await userEvent.click(within(current).getByRole('button', { name: 'Add documents' }))
    const form = within(current).getByTestId('verification-add-form')
    await userEvent.upload(within(form).getByTestId('file-upload-input'), new File(['%PDF'], 'id-card.pdf', { type: 'application/pdf' }))
    await userEvent.type(within(form).getByLabelText(/Reply to the reviewer/), 'Added the card.')
    await userEvent.click(within(form).getByRole('button', { name: 'Send documents' }))

    await waitFor(() => expect(calls(api, 'POST', '/account/verification/documents')).toHaveLength(1))
    const body = formOf(calls(api, 'POST', '/account/verification/documents')[0])
    expect(body.get('note')).toBe('Added the card.')
    expect(body.get('documents[0][kind]')).toBe('enrollment_certificate')
    expect(await screen.findByText('Documents added. Your request is back with the reviewer.')).toBeInTheDocument()
  })

  it('cancels an open request after confirming', async () => {
    const fetchMock = settingsApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(state({ status: 'pending', current: request(), can_submit: false }))
      if (method === 'POST' && path === '/account/verification/cancel')
        return { status: 200, body: { success: true, data: state({ current: request({ status: 'cancelled' }) }), message: 'Verification request cancelled.' } }
      return undefined
    })
    renderRoute('/advocate/settings', advocate())

    const current = await screen.findByTestId('my-verification-request')
    await userEvent.click(within(current).getByRole('button', { name: 'Cancel request' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel request' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/verification/cancel')).toHaveLength(1))
    expect(await screen.findByText('Verification request cancelled.')).toBeInTheDocument()
  })
})

describe('account deletion request card (Phase 16)', () => {
  it('lets an advocate request deletion only after confirming, and explains nothing is erased', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(state())
      if (method === 'GET' && path === '/account/deletion-request') return ok({ request: null })
      if (method === 'POST' && path === '/account/deletion-request')
        return { status: 201, body: { success: true, data: { request: deletion() }, message: 'Your request has been sent. The platform team will review it.' } }
      return undefined
    })
    renderRoute('/advocate/settings', advocate())

    const card = await screen.findByTestId('deletion-card')
    await userEvent.click(await within(card).findByRole('button', { name: 'Request account deletion' }))
    expect(within(card).getByText(/Your data is not erased automatically/)).toBeInTheDocument()
    await userEvent.type(within(card).getByLabelText(/Reason/), 'Moving abroad')
    const send = within(card).getByRole('button', { name: 'Send request' })
    expect(send).toBeDisabled()
    await userEvent.click(within(card).getByLabelText(/my account will be deactivated/))
    await userEvent.click(send)

    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/deletion-request')).toHaveLength(1))
    expect(JSON.parse(String(calls(fetchMock, 'POST', '/account/deletion-request')[0].init?.body))).toEqual({ reason: 'Moving abroad', confirm: true })
    const current = await within(card).findByTestId('my-deletion-request')
    expect(within(current).getByText('Under review')).toBeInTheDocument()
    expect(within(current).getByRole('button', { name: 'Cancel request' })).toBeInTheDocument()
  })

  it('shows a declined request with the platform response and lets an advocate ask again', async () => {
    settingsApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(state())
      if (method === 'GET' && path === '/account/deletion-request') return ok({ request: deletion({ status: 'declined', response: 'Please settle the open fee first.' }) })
      return undefined
    })
    renderRoute('/advocate/settings', advocate())

    const current = await screen.findByTestId('my-deletion-request')
    expect(within(current).getByText('Declined')).toBeInTheDocument()
    expect(within(current).getByText('Please settle the open fee first.')).toBeInTheDocument()
    expect(await within(screen.getByTestId('deletion-card')).findByRole('button', { name: 'Request account deletion' })).toBeInTheDocument()
  })

  it('is not offered to an advocate with admin access', async () => {
    settingsApi(({ method, path }) => (method === 'GET' && path === '/account/verification' ? ok(state()) : undefined))
    renderRoute(
      '/advocate/settings',
      makeUser(['advocate'], ['portal.advocate.access'], {
        admin: { level: 'admin', role: 'custom', role_name: 'Custom', permissions: ['dashboard.view'], session_active: false, reauth_fresh: false },
      }),
    )
    expect(await screen.findByTestId('verification-card')).toBeInTheDocument()
    expect(screen.queryByTestId('deletion-card')).toBeNull()
  })
})
