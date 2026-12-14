import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { applyFontSize, readFontSize } from '@/lib/fontSize'
import { calls, mockApi, ok, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(() => {
  window.localStorage.removeItem('lw.fontSize')
  delete document.documentElement.dataset.fontSize
})

const notifications = [
  { id: 'n-1', kind: 'hearing_reminder', title: 'Hearing tomorrow', body: 'State v. Sharma at 10:30, Court 4.', read: false, created_at: '2026-12-11T08:00:00+00:00' },
  { id: 'n-2', kind: 'document_shared', title: 'Document shared', body: 'Your advocate shared a document.', read: true, created_at: '2026-12-10T08:00:00+00:00' },
]

function api(extra?: ApiHandler): ApiHandler {
  let unread = 1
  return (request) => {
    const result = extra?.(request)
    if (result) return result
    const { method, path } = request
    if (method === 'GET' && path === '/account/notifications') {
      return { body: { success: true, data: notifications.map((item) => ({ ...item, read: item.read || unread === 0 })), meta: { unread_count: unread } } }
    }
    if (method === 'POST' && path === '/account/notifications/n-1/read') {
      unread = 0
      return { body: { success: true, data: { ...notifications[0], read: true }, meta: { unread_count: 0 } } }
    }
    if (method === 'POST' && path === '/account/notifications/read-all') {
      unread = 0
      return ok(null)
    }
    if (path === '/chat/unread') return ok({ conversations: 0, messages: 0 })
    return undefined
  }
}

describe('notification bell', () => {
  it('shows the unread count and the latest notifications, and marks one as read', async () => {
    const fetchMock = mockApi(api())
    renderRoute('/advocate/settings', advocateUser())
    const bell = await screen.findByRole('button', { name: 'Notifications, 1 unread' })
    expect(within(bell).getByTestId('bell-count')).toHaveTextContent('1')

    await userEvent.click(bell)
    const items = await screen.findAllByTestId('bell-item')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Hearing tomorrow')
    expect(items[0]).toHaveTextContent('State v. Sharma at 10:30, Court 4.')

    await userEvent.click(items[0])
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/notifications/n-1/read')).toHaveLength(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument())
    expect(screen.queryByTestId('bell-count')).toBeNull()
  })

  it('opens the page a notification points to, and only marks unknown links as read', async () => {
    const linked = [
      { id: 'n-3', kind: 'community_comment', title: 'New comment on your post', body: 'Meera Nair commented.', read: false, created_at: '2026-12-11T08:00:00+00:00', link: { type: 'post', post: 'p-9' } },
      { id: 'n-4', kind: 'future_kind', title: 'Something new', body: 'A newer kind of notice.', read: false, created_at: '2026-12-11T07:00:00+00:00', link: { type: 'future_thing', thing: 'x-1' } },
    ]
    const fetchMock = mockApi(
      api(({ method, path }) => {
        if (method === 'GET' && path === '/account/notifications') return { body: { success: true, data: linked, meta: { unread_count: 2 } } }
        if (method === 'POST' && path.startsWith('/account/notifications/')) return { body: { success: true, data: null, meta: { unread_count: 1 } } }
        return undefined
      }),
    )
    const { router } = renderRoute('/advocate/settings', advocateUser())
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }))
    const [, unknown] = await screen.findAllByTestId('bell-item')
    await userEvent.click(unknown)
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/notifications/n-4/read')).toHaveLength(1))
    expect(router.state.location.pathname).toBe('/advocate/settings')

    await userEvent.click(screen.getAllByTestId('bell-item')[0])
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/community/posts/p-9'))
    expect(calls(fetchMock, 'POST', '/account/notifications/n-3/read')).toHaveLength(1)
  })

  it('marks everything as read', async () => {
    const fetchMock = mockApi(api())
    renderRoute('/advocate/settings', advocateUser())
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/notifications/read-all')).toHaveLength(1))
    await waitFor(() => expect(screen.queryByTestId('bell-count')).toBeNull())
  })

  it('is in the Super Admin header too', async () => {
    mockApi(api())
    renderRoute('/admin/settings', makeUser(['super_admin'], ['portal.admin.access']))
    expect(await screen.findByTestId('notification-bell')).toBeInTheDocument()
  })
})

describe('text size setting', () => {
  it('applies the chosen size to the page and keeps it on this device', async () => {
    mockApi(api())
    renderRoute('/advocate/settings', advocateUser())
    const group = await screen.findByRole('radiogroup', { name: 'Text size' })
    expect(within(group).getByRole('radio', { name: 'Default' })).toBeChecked()

    await userEvent.click(within(group).getByRole('radio', { name: 'Extra large' }))
    expect(document.documentElement.dataset.fontSize).toBe('xlarge')
    expect(window.localStorage.getItem('lw.fontSize')).toBe('xlarge')

    await userEvent.click(within(group).getByRole('radio', { name: 'Default' }))
    expect(document.documentElement.dataset.fontSize).toBeUndefined()
    expect(window.localStorage.getItem('lw.fontSize')).toBeNull()
  })

  it('restores the stored size at start and ignores unknown values', () => {
    window.localStorage.setItem('lw.fontSize', 'large')
    applyFontSize(readFontSize())
    expect(document.documentElement.dataset.fontSize).toBe('large')

    window.localStorage.setItem('lw.fontSize', 'huge')
    expect(readFontSize()).toBe('default')
  })
})
