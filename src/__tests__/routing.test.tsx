import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { env } from '@/config/env'
import { makeUser, renderRoute } from '@/test/utils'

describe('routing, layouts and guards', () => {
  it('opens on sign-in: no landing page', async () => {
    const { router, container } = renderRoute('/')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument()
    expect(container.querySelector('[data-layout="auth"]')).not.toBeNull()
    // The product name comes from configuration (VITE_APP_NAME), never a fixed string.
    expect(screen.getAllByText(env.appName).length).toBeGreaterThan(0)
  })

  it('redirects signed-out visitors from a portal to sign-in, keeping the target', async () => {
    const { router, container } = renderRoute('/advocate/cases')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.search).toBe('?redirect=%2Fadvocate%2Fcases')
    // The target page is code-split, so the guard renders once its chunk has loaded.
    await waitFor(() => expect(container.querySelector('[data-layout="auth"]')).not.toBeNull())
  })

  it('shows the advocate portal with its own navigation to an advocate', async () => {
    const { container } = renderRoute('/advocate', makeUser(['advocate']))
    expect(await screen.findByRole('heading', { name: 'Advocate dashboard' })).toBeInTheDocument()
    expect(container.querySelector('[data-layout="portal-advocate"]')).not.toBeNull()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    for (const label of ['Dashboard', 'Cases', 'Hearings', 'Tasks', 'Clients', 'Documents', 'Settings']) {
      expect(nav).toHaveTextContent(label)
    }
  })

  // No client pages on the website (clients use the mobile app only): old client links go to the home page.
  it.each([
    ['client', '/client/documents'],
    ['client', '/client'],
    ['advocate', '/client/cases/case-1'],
    [null, '/client-app'],
  ] as const)('sends a %s opening %s away, never to a client portal', async (role, path) => {
    const { router, container } = renderRoute(path, role ? makeUser([role]) : undefined)
    // Home is sign-in now; an advocate goes on from there to their own portal.
    await waitFor(() => expect(router.state.location.pathname).toBe(role === 'advocate' ? '/advocate' : '/login'))
    expect(container.querySelector('[data-layout="portal-client"]')).toBeNull()
  })

  it('shows the Super Admin panel only to super admins', async () => {
    const { container } = renderRoute('/admin', makeUser(['super_admin']))
    expect(await screen.findByRole('heading', { level: 1, name: 'Platform dashboard' })).toBeInTheDocument()
    expect(container.querySelector('[data-layout="portal-admin"]')).not.toBeNull()
  })

  it.each([
    ['client', '/admin'],
    ['advocate', '/admin/users'],
    ['client', '/advocate'],
    ['client', '/advocate/settings'],
  ] as const)('sends a %s opening %s to the 403 page', async (role, path) => {
    const { router } = renderRoute(path, makeUser([role]))
    await waitFor(() => expect(router.state.location.pathname).toBe('/403'))
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('renders a 404 page for unknown URLs', async () => {
    renderRoute('/no/such/page')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
