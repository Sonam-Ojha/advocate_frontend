import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeUser, renderRoute } from '@/test/utils'

describe('portal shell (sidebar + bottom navigation)', () => {
  it('lists the sidebar items without section headings (as in the console) and marks the active page', async () => {
    renderRoute('/advocate/cases', makeUser(['advocate']))
    const sidebar = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(sidebar).not.toHaveTextContent('Main menu')
    expect(sidebar).not.toHaveTextContent('Manage')
    const active = within(sidebar).getByRole('link', { name: 'Cases' })
    expect(active).toHaveAttribute('aria-current', 'page')
    expect(active).toHaveClass('bg-sidebar-active')
    expect(active.querySelector('svg')).not.toBeNull()
  })

  it('shows the signed-in user and role in the sidebar', async () => {
    renderRoute('/advocate', makeUser(['advocate']))
    const sidebar = await screen.findByRole('navigation', { name: 'Main navigation' })
    const aside = sidebar.closest('aside')!
    expect(aside).toHaveTextContent('Test User')
    expect(aside).toHaveTextContent('Advocate')
  })

  it('puts overflow items behind "More" in the bottom navigation', async () => {
    renderRoute('/advocate', makeUser(['advocate']))
    const bottom = await screen.findByRole('navigation', { name: 'Bottom navigation' })
    expect(within(bottom).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Dashboard',
      'Cases',
      'Clients',
      'Messages',
    ])

    const more = within(bottom).getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(within(bottom).getByRole('link', { name: 'Hearings' })).toBeInTheDocument()
    expect(within(bottom).getByRole('link', { name: 'Community' })).toBeInTheDocument()
    expect(within(bottom).getByRole('link', { name: 'Documents' })).toBeInTheDocument()
    expect(within(bottom).getByRole('link', { name: 'Settings' })).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(more).toHaveAttribute('aria-expanded', 'false')
  })

  it('sends the old admin advocates page to the Users page, advocates tab', async () => {
    const { router } = renderRoute('/admin/advocates', makeUser(['super_admin']))
    await waitFor(() => expect(router.state.location.search).toBe('?tab=advocates'))
    expect(router.state.location.pathname).toBe('/admin/users')
  })
})
