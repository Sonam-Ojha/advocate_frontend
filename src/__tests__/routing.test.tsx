import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { env } from '@/config/env'
import { makeUser, renderRoute } from '@/test/utils'

describe('routing, layouts and guards', () => {
  it('renders the public website with the public layout', async () => {
    const { container } = renderRoute('/')
    // The product name comes from configuration (VITE_APP_NAME), never a fixed string.
    expect(await screen.findByRole('heading', { level: 1, name: env.appName })).toBeInTheDocument()
    expect(container.querySelector('[data-layout="public"]')).not.toBeNull()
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

  // KNOWN_ISSUES #190: there is no client portal on the website; old /client links lead to the "use the mobile app" page.
  it.each([
    ['client', '/client/documents'],
    ['client', '/client'],
    ['advocate', '/client/cases/case-1'],
  ] as const)('sends a %s opening %s to the mobile app notice, never a client portal', async (role, path) => {
    const { router, container } = renderRoute(path, makeUser([role]))
    await waitFor(() => expect(router.state.location.pathname).toBe('/client-app'))
    expect(await screen.findByTestId('client-app-notice')).toHaveTextContent('Clients use the mobile app')
    expect(container.querySelector('[data-layout="portal-client"]')).toBeNull()
  })

  it('shows the mobile app notice, not a portal, to a signed-out visitor of /client-app', async () => {
    renderRoute('/client-app')
    expect(await screen.findByTestId('client-app-notice')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign out of the website' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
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
