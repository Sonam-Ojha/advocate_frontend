import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button, Drawer, OfflineBanner, SegmentedControl, ToastProvider, useToast } from '@/components/ui'
import { applyTheme, readTheme, resetThemeForTests, resolveTheme, setTheme, THEME_STORAGE_KEY } from '@/lib/theme'
import { calls, mockApi, ok } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

afterEach(() => {
  resetThemeForTests()
  delete document.documentElement.dataset.theme
})

describe('theme (D1)', () => {
  it('stores dark / system, forgets the light default, and sets html[data-theme]', () => {
    setTheme('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(readTheme()).toBe('dark')

    setTheme('system')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    expect(readTheme()).toBe('system')

    setTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    expect(readTheme()).toBe('light')
  })

  it('resolves "system" from the device preference; with nothing or an unknown value stored, the theme is light', () => {
    expect(readTheme()).toBe('light')
    localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    expect(readTheme()).toBe('light')
    expect(['light', 'dark']).toContain(resolveTheme('system'))
    expect(resolveTheme('dark')).toBe('dark')
    applyTheme('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
  })

  it('saves the theme to the account from the account menu', async () => {
    const fetchMock = mockApi(({ method, path, body }) => {
      if (method === 'PATCH' && path === '/account/preferences') return ok({ ...(body as object) })
      if (path === '/dashboard/advocate') return { status: 500, body: { success: false, message: 'x' } }
      return undefined
    })
    renderRoute('/advocate/help', makeUser(['advocate'], ['portal.advocate.access']))
    await userEvent.click(await screen.findByRole('button', { name: 'Account menu' }))
    const menu = screen.getByTestId('appearance-menu')
    await userEvent.click(within(within(menu).getByRole('radiogroup', { name: 'Theme' })).getByRole('radio', { name: 'Dark' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/account/preferences')).toHaveLength(1))
    expect(JSON.parse(String(calls(fetchMock, 'PATCH', '/account/preferences')[0].init?.body))).toEqual({ theme: 'dark' })
  })
})

function ToastDemo() {
  const toast = useToast()
  return (
    <>
      <Button onClick={() => toast.show({ title: 'Saved', tone: 'success' })}>Save</Button>
      <Button onClick={() => toast.show({ title: 'Failed', tone: 'danger', duration: 0 })}>Fail</Button>
    </>
  )
}

describe('toasts', () => {
  it('announces in a live region and can be dismissed', async () => {
    render(
      <ToastProvider>
        <ToastDemo />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await userEvent.click(screen.getByRole('button', { name: 'Fail' }))
    const toasts = screen.getAllByTestId('toast')
    expect(toasts).toHaveLength(2)
    expect(toasts[0].closest('[aria-live]')).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByText('Failed').closest('[aria-live]')).toHaveAttribute('aria-live', 'assertive')

    await userEvent.click(within(screen.getByText('Failed').closest('[data-testid="toast"]') as HTMLElement).getByRole('button', { name: 'Dismiss notification' }))
    expect(screen.queryByText('Failed')).toBeNull()
  })

  it('does nothing outside a provider', async () => {
    render(<ToastDemo />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.queryByTestId('toast')).toBeNull()
  })
})

function DrawerDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open filters</Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Filters" closeLabel="Close">
        <input aria-label="Name" />
        <Button>Apply</Button>
      </Drawer>
    </>
  )
}

describe('drawer', () => {
  it('moves focus inside, keeps Tab inside, closes on Escape and restores focus', async () => {
    render(<DrawerDemo />)
    const opener = screen.getByRole('button', { name: 'Open filters' })
    await userEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

    for (let i = 0; i < 5; i += 1) await userEvent.tab()
    expect(dialog.contains(document.activeElement)).toBe(true)

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(opener).toHaveFocus())
  })
})

describe('offline banner', () => {
  it('appears while the browser is offline', async () => {
    render(<OfflineBanner />)
    expect(screen.queryByTestId('offline-banner')).toBeNull()
    const original = Object.getOwnPropertyDescriptor(window.navigator, 'onLine')
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('You are offline')
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.queryByTestId('offline-banner')).toBeNull()
    if (original) Object.defineProperty(window.navigator, 'onLine', original)
  })
})

describe('sidebar (D8)', () => {
  it('collapses to the icon rail, remembers it and names icons in a tooltip', async () => {
    renderRoute('/advocate/help', makeUser(['advocate']))
    const toggle = await screen.findByTestId('sidebar-toggle')
    expect(screen.getByTestId('sidebar')).toHaveAttribute('data-collapsed', 'false')
    expect(toggle).toHaveAccessibleName('Collapse sidebar')

    await userEvent.click(toggle)
    expect(screen.getByTestId('sidebar')).toHaveAttribute('data-collapsed', 'true')
    expect(toggle).toHaveAccessibleName('Expand sidebar')
    expect(localStorage.getItem('lw.sidebarCollapsed')).toBe('1')

    const sidebar = screen.getByRole('navigation', { name: 'Main navigation' })
    await userEvent.hover(within(sidebar).getByRole('link', { name: 'Cases' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Cases')

    await userEvent.click(toggle)
    expect(localStorage.getItem('lw.sidebarCollapsed')).toBeNull()
  })

  it('starts collapsed when remembered', async () => {
    localStorage.setItem('lw.sidebarCollapsed', '1')
    renderRoute('/advocate/help', makeUser(['advocate']))
    expect(await screen.findByTestId('sidebar')).toHaveAttribute('data-collapsed', 'true')
  })
})

describe('notification centre (D8)', () => {
  const items = [
    { id: 'n-1', kind: 'x', title: 'Hearing moved', body: 'Sharma v. State', read: false, created_at: '2026-12-10T09:00:00+00:00', link: { type: 'case', case: 'case-1' } },
    { id: 'n-2', kind: 'x', title: 'Welcome', body: 'Your account is ready', read: true, created_at: '2026-12-01T09:00:00+00:00', link: null },
  ]

  it('filters read / unread and marks all as read', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/account/notifications') return { body: { success: true, data: items, meta: { unread_count: 1 } } }
      if (method === 'POST' && path === '/account/notifications/read-all') return ok(null)
      return undefined
    })
    renderRoute('/advocate/notifications', makeUser(['advocate']))
    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByTestId('centre-item')).toHaveLength(2))
    expect(screen.getByText('1 unread notification')).toBeInTheDocument()

    const filter = screen.getByRole('radiogroup', { name: 'Show' })
    await userEvent.click(within(filter).getByRole('radio', { name: 'Unread' }))
    expect(screen.getAllByTestId('centre-item')).toHaveLength(1)
    expect(screen.getByTestId('centre-item')).toHaveTextContent('Hearing moved')

    await userEvent.click(within(filter).getByRole('radio', { name: 'Read' }))
    expect(screen.getByTestId('centre-item')).toHaveTextContent('Welcome')

    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(calls(fetchMock, 'POST', '/account/notifications/read-all')).toHaveLength(1))
    await userEvent.click(within(filter).getByRole('radio', { name: 'Unread' }))
    expect(await screen.findByText('No unread notifications.')).toBeInTheDocument()
  })
})

describe('segmented control labels (Phase 15)', () => {
  it('wraps long option labels instead of cutting them with an ellipsis', () => {
    render(
      <SegmentedControl
        label="Text size"
        value="xlarge"
        onChange={() => undefined}
        options={[
          { value: 'small', label: 'Small' },
          { value: 'xlarge', label: 'Extra large' },
        ]}
      />,
    )
    const option = screen.getByRole('radio', { name: 'Extra large' })
    expect(option.className).toContain('min-h-9')
    expect(option.className.split(/\s+/)).not.toContain('h-9')
    expect(option.querySelector('span')?.className).not.toContain('truncate')
  })
})
