import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { addRecentSearch, clearRecentSearches, highlightParts, readRecentSearches, searchHref } from '@/features/search/utils'
import { resultSubtitle } from '@/features/search/utils'
import type { SearchItem } from '@/features/search/types'
import { calls, mockApi, ok } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const user = makeUser(['advocate'], ['portal.advocate.access'])

const caseItem = {
  type: 'cases',
  uuid: 'case-1',
  title: 'Sharma v. State of UP',
  subtitle: 'Crl.A. 12/2026',
  meta: null,
  link: { type: 'case', case: 'case-1' },
}
const clientItem = { type: 'clients', uuid: 'client-1', title: 'Ravi Sharma', subtitle: null, meta: null, link: { type: 'client', client: 'client-1' } }

describe('search helpers (D5)', () => {
  it('splits text into highlighted parts for every word, case-insensitively', () => {
    expect(highlightParts('Sharma v. State', 'sharma state')).toEqual([
      { text: 'Sharma', match: true },
      { text: ' v. ', match: false },
      { text: 'State', match: true },
    ])
    expect(highlightParts('a+b (x)', '(x)')).toEqual([
      { text: 'a+b ', match: false },
      { text: '(x)', match: true },
    ])
  })

  it('keeps recent searches per account on this device, newest first, de-duplicated and clearable', () => {
    addRecentSearch('u-1', 'sharma')
    addRecentSearch('u-1', 'bail')
    addRecentSearch('u-1', 'Sharma')
    addRecentSearch('u-1', 'x')
    expect(readRecentSearches('u-1')).toEqual(['Sharma', 'bail'])
    expect(readRecentSearches('u-2')).toEqual([])
    expect(localStorage.getItem('lw.recentSearches.u-1')).toBe(JSON.stringify(['Sharma', 'bail']))
    for (let i = 0; i < 12; i += 1) addRecentSearch('u-1', `query ${i}`)
    expect(readRecentSearches('u-1')).toHaveLength(8)
    clearRecentSearches('u-1')
    expect(readRecentSearches('u-1')).toEqual([])
  })

  it('maps every result link type to a page', () => {
    const advocate = (link: Record<string, string>) => searchHref(link as never, 'advocate')
    expect(advocate({ type: 'case', case: 'c' })).toBe('/advocate/cases/c')
    expect(advocate({ type: 'client', client: 'k' })).toBe('/advocate/clients/k')
    expect(advocate({ type: 'hearing', hearing: 'h' })).toBe('/advocate/hearings/h')
    expect(advocate({ type: 'task', task: 't' })).toBe('/advocate/tasks/t/edit')
    expect(advocate({ type: 'document', document: 'd' })).toBe('/advocate/documents/d')
    expect(advocate({ type: 'note', note: 'n', case: 'c' })).toBe('/advocate/cases/c?tab=notes')
    expect(advocate({ type: 'chat', conversation: 'v' })).toBe('/advocate/chat/v')
    expect(advocate({ type: 'conversation', conversation: 'v' })).toBe('/advocate/chat/v')
    expect(advocate({ type: 'library', source: 's' })).toBe('/advocate/ai/library/s')
    expect(advocate({ type: 'advocate', advocate: 'a' })).not.toBeNull()
    expect(advocate({ type: 'referral', referral: 'r' })).not.toBeNull()
    expect(advocate({ type: 'group', group: 'g' })).not.toBeNull()
    expect(advocate({ type: 'post', post: 'p' })).not.toBeNull()
    expect(advocate({ type: 'unknown' })).toBeNull()
  })
})

describe('search dialog (D5/D8)', () => {
  it('opens with Ctrl K, debounces typing, highlights grouped results and opens one with the keyboard', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/search') {
        return ok({ query: search.get('q'), groups: [{ type: 'cases', total: 1, items: [caseItem] }, { type: 'clients', total: 1, items: [clientItem] }] })
      }
      if (path === '/cases/case-1') return { status: 404, body: { success: false, message: 'Not found' } }
      return undefined
    })
    const { router } = renderRoute('/advocate/help', user)
    await screen.findByRole('heading', { level: 1, name: 'Help and support' })

    await userEvent.keyboard('{Control>}k{/Control}')
    const dialog = await screen.findByTestId('search-dialog')
    expect(within(dialog).getByText('Type at least two characters to search.')).toBeInTheDocument()

    const input = within(dialog).getByRole('combobox', { name: 'Search everything' })
    await userEvent.type(input, 'sharma')
    const options = await within(dialog).findAllByTestId('search-option')
    expect(options).toHaveLength(2)
    expect(calls(fetchMock, 'GET', '/search')).toHaveLength(1)
    expect(calls(fetchMock, 'GET', '/search')[0].url.searchParams.get('q')).toBe('sharma')
    expect(options[0].querySelector('mark')).toHaveTextContent('Sharma')
    expect(within(dialog).getByRole('group', { name: 'Cases' })).toBeInTheDocument()
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    await userEvent.keyboard('{ArrowDown}')
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/cases/case-1'))
    expect(screen.queryByTestId('search-dialog')).toBeNull()
    expect(readRecentSearches(user.uuid)).toEqual(['sharma'])
  })

  it('shows the empty and error states', async () => {
    let fail = false
    mockApi(({ path }) => {
      if (path !== '/search') return undefined
      return fail ? { status: 500, body: { success: false, message: 'Server error' } } : ok({ query: 'zzz', groups: [] })
    })
    renderRoute('/advocate/help', user)
    await userEvent.click(await screen.findByTestId('header-search'))
    const dialog = await screen.findByTestId('search-dialog')
    await userEvent.type(within(dialog).getByRole('combobox'), 'zzz')
    expect(await within(dialog).findByText('No results for “zzz”.')).toBeInTheDocument()

    fail = true
    await userEvent.type(within(dialog).getByRole('combobox'), 'q')
    expect(await within(dialog).findByTestId('error-state')).toHaveTextContent('Search is not available right now')
  })

  it('lists recent searches and clears them', async () => {
    addRecentSearch(user.uuid, 'bail application')
    mockApi(() => undefined)
    renderRoute('/advocate/help', user)
    await userEvent.click(await screen.findByTestId('header-search'))
    const recent = await screen.findByTestId('recent-searches')
    expect(recent).toHaveTextContent('bail application')
    await userEvent.click(within(recent).getByRole('button', { name: 'Clear history' }))
    expect(readRecentSearches(user.uuid)).toEqual([])
  })
})

describe('search page', () => {
  it('shows one type with pagination from the URL', async () => {
    const fetchMock = mockApi(({ path, search }) => {
      if (path !== '/search') return undefined
      return ok({ query: search.get('q'), type: 'cases', items: [caseItem], pagination: { page: 1, per_page: 15, total: 31, last_page: 3 } })
    })
    renderRoute('/advocate/search?q=sharma&type=cases', user)
    expect(await screen.findByRole('heading', { level: 1, name: 'Search' })).toBeInTheDocument()
    expect(await screen.findByTestId('search-result')).toHaveAttribute('href', '/advocate/cases/case-1')
    const request = calls(fetchMock, 'GET', '/search')[0].url.searchParams
    expect(request.get('type')).toBe('cases')
    expect(request.get('page')).toBe('1')
    expect(screen.getByRole('navigation', { name: /pagination|pages/i })).toBeInTheDocument()
  })
})

describe('search result subtitles (Phase 15)', () => {
  const hearing = { uuid: 'h1', type: 'hearings', title: 'A v. B', subtitle: '2026-12-24', meta: { date: '2026-12-24', time: '14:15' }, link: { type: 'hearing', hearing: 'h1' } } as unknown as SearchItem
  it('formats a hearing date and time in the UI language instead of showing the raw date', () => {
    expect(resultSubtitle(hearing, 'en')).not.toBe('2026-12-24')
    expect(resultSubtitle(hearing, 'en')).toContain('2026')
    expect(resultSubtitle(hearing, 'en')).toContain('·')
  })
  it('keeps the server subtitle for other types', () => {
    expect(resultSubtitle({ ...hearing, type: 'cases', subtitle: 'O.S. 1/2026' } as SearchItem, 'en')).toBe('O.S. 1/2026')
  })
})
