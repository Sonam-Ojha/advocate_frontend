import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { ModReportDetail } from '@/features/moderation/types'
import { bodyOf, calls, mockApi, ok, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const admin = () => makeUser(['super_admin'], ['portal.admin.access', 'admin.community.moderate'], { name: 'Platform Admin' })

const report = (overrides: Partial<ModReportDetail> = {}): ModReportDetail => ({
  uuid: 'r-1',
  type: 'post',
  subject: 'p-1',
  reason: 'confidential',
  details: 'It names the client.',
  snapshot: { title: 'About my client Mr X', text: 'Mr X of Lucknow, CNR UPLK010012342025' },
  status: 'open',
  resolution: null,
  reporter: { uuid: 'u-1', name: 'Meera Nair', role: 'advocate' },
  subject_user: { uuid: 'u-2', name: 'Karan Mehta', role: 'advocate' },
  handled_by: null,
  handled_at: null,
  created_at: '2026-12-11T08:00:00+00:00',
  other_reports: 1,
  subject_state: 'published',
  author_record: {
    uuid: 'u-2',
    name: 'Karan Mehta',
    role: 'advocate',
    status: 'active',
    restrictions: [],
    reports_against: 2,
    warnings: 0,
    history: [],
  },
  ...overrides,
})

function moderationApi(extra?: ApiHandler): ApiHandler {
  return (request) => {
    const result = extra?.(request)
    if (result) return result
    const { method, path } = request
    if (method === 'GET' && path === '/admin/moderation/reports/r-1') return ok(report())
    if (path === '/account/notifications') return { body: { success: true, data: [], meta: { unread_count: 0 } } }
    return undefined
  }
}

describe('moderation: acting on a report', () => {
  it('shows the copy of the reported item and requires a reason', async () => {
    const fetchMock = mockApi(moderationApi())
    renderRoute('/admin/moderation/reports/r-1', admin())
    expect(await screen.findByText('Mr X of Lucknow, CNR UPLK010012342025')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Give a reason of at least 3 characters.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/action')).toHaveLength(0)
  })

  it('restricts the author for a number of days after confirmation', async () => {
    const fetchMock = mockApi(
      moderationApi(({ method, path }) =>
        method === 'POST' && path === '/admin/moderation/reports/r-1/action' ? ok({ ...report(), status: 'actioned', resolution: 'restrict' }) : undefined,
      ),
    )
    renderRoute('/admin/moderation/reports/r-1', admin())
    await userEvent.click(await screen.findByRole('radio', { name: 'Restrict the author' }))
    await userEvent.selectOptions(screen.getByLabelText('Restrict from'), 'messaging')
    await userEvent.type(screen.getByLabelText(/^Days/), '7')
    await userEvent.type(screen.getByLabelText(/^Reason/), 'Shared a client name and CNR in a public post.')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))

    // Destructive actions are confirmed first: nothing is sent yet.
    expect(await screen.findByText('Confirm this action')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/action')).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Yes, apply' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/action')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/action')[0])).toEqual({
      action: 'restrict',
      reason: 'Shared a client name and CNR in a public post.',
      kind: 'messaging',
      days: 7,
    })
  })

  it('dismisses a report without a confirmation step', async () => {
    const fetchMock = mockApi(
      moderationApi(({ method, path }) =>
        method === 'POST' && path === '/admin/moderation/reports/r-1/action' ? ok({ ...report(), status: 'dismissed' }) : undefined,
      ),
    )
    renderRoute('/admin/moderation/reports/r-1', admin())
    await userEvent.click(await screen.findByRole('radio', { name: 'Dismiss the report' }))
    await userEvent.type(screen.getByLabelText(/^Reason/), 'No client details in it.')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/action')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/moderation/reports/r-1/action')[0])).toEqual({ action: 'dismiss', reason: 'No client details in it.' })
  })

  it('lists moderation in the admin navigation', async () => {
    mockApi(
      moderationApi(({ path }) =>
        path === '/admin/moderation'
          ? ok({ open_reports: 4, open_by_type: { post: 3, message: 1 }, actions_last_7_days: 2, active_restrictions: 1, removed_posts: 1, published_posts: 20, closed_groups: 0 })
          : undefined,
      ),
    )
    renderRoute('/admin/moderation', admin())
    expect(await screen.findByText('Open reports')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Moderation' }).length).toBeGreaterThan(0)
  })
})
