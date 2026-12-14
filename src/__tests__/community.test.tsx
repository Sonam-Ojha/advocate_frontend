import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CommunityOverview, CommunityPost } from '@/features/community/types'
import { calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { advocateUser } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

const category = { uuid: 'cat-1', slug: 'criminal-law', name: 'Criminal law', name_en: 'Criminal law', name_hi: 'आपराधिक कानून', position: 1, is_active: true }
const me = { uuid: 'me', name: 'Asha Verma', initials: 'AV', role: 'advocate' as const, presence: null, headline: null, city: 'Lucknow', verified: false, posts: 2, followers: 4, following: 1, followed_by_me: false, me: true }

const overview: CommunityOverview = {
  categories: [category],
  guidelines: { text: 'Be respectful. Never share client or case details.', version: 3 },
  limits: { max_title: 200, max_body: 10000, max_comment: 2000, max_files: 4 },
  me,
}

function post(overrides: Partial<CommunityPost> = {}): CommunityPost {
  return {
    uuid: 'p-1',
    kind: 'question',
    title: 'Bail practice under the BNSS',
    body: 'How are courts treating default bail applications?',
    truncated: false,
    category,
    author: { uuid: 'adv-2', name: 'Meera Nair', initials: 'MN', role: 'advocate', presence: null, headline: 'Criminal defence', city: 'Delhi', verified: true },
    mine: false,
    status: 'published',
    removed_reason: null,
    like_count: 5,
    comment_count: 2,
    bookmark_count: 1,
    liked: false,
    bookmarked: false,
    answered: false,
    accepted_comment: null,
    attachments: [],
    edited: false,
    created_at: '2026-12-10T09:00:00+00:00',
    last_activity_at: '2026-12-10T09:00:00+00:00',
    ...overrides,
  }
}

function communityApi(extra?: ApiHandler): ApiHandler {
  return (request) => {
    const result = extra?.(request)
    if (result) return result
    const { method, path } = request
    if (path === '/community') return ok(overview)
    if (method === 'GET' && path === '/community/posts') return ok(paged([post(), post({ uuid: 'p-2', kind: 'knowledge', title: 'Checklist for filing a vakalatnama', author: { ...post().author!, uuid: 'adv-3', name: 'Karan Mehta', verified: false } })]))
    if (path === '/chat/unread') return ok({ conversations: 0, messages: 0 })
    if (path === '/account/notifications') return { body: { success: true, data: [], meta: { unread_count: 0 } } }
    return undefined
  }
}

describe('community: feed', () => {
  it('shows posts with the verified badge only for verified authors, and the guidelines', async () => {
    mockApi(communityApi())
    renderRoute('/advocate/community', advocateUser())
    const cards = await screen.findAllByTestId('post-card')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]).getByText('Bail practice under the BNSS')).toBeInTheDocument()
    expect(within(cards[0]).getByTestId('verified-badge')).toBeInTheDocument()
    expect(within(cards[1]).queryByTestId('verified-badge')).toBeNull()
    expect(await screen.findByText('Be respectful. Never share client or case details.')).toBeInTheDocument()
  })

  it('asks the API for the chosen sort', async () => {
    const fetchMock = mockApi(communityApi())
    renderRoute('/advocate/community', advocateUser())
    await screen.findAllByTestId('post-card')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'trending')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/community/posts').some(({ url }) => url.searchParams.get('sort') === 'trending')).toBe(true))
  })
})

describe('community: new post', () => {
  it('requires the "no client or case" confirmation before sending anything', async () => {
    const fetchMock = mockApi(communityApi())
    renderRoute('/advocate/community/posts/new', advocateUser())
    await userEvent.type(await screen.findByLabelText('Title'), 'Adjournment practice')
    await userEvent.type(screen.getByLabelText(/^Text/), 'What do courts expect in an adjournment application?')
    // The guidelines notice is visible on the form.
    expect(screen.getByText('Read the guidelines before you post. Posts that break them are removed.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Confirm that the post does not identify any client or case.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/community/posts')).toHaveLength(0)
  })

  it('shows the confidentiality refusal on the text field', async () => {
    const fetchMock = mockApi(
      communityApi(({ method, path }) =>
        method === 'POST' && path === '/community/posts'
          ? {
              status: 422,
              body: {
                success: false,
                code: 'community_confidential',
                message: 'Remove the phone number before posting. Community posts must not identify a client or a case.',
                meta: { found: ['phone'] },
              },
            }
          : undefined,
      ),
    )
    renderRoute('/advocate/community/posts/new', advocateUser())
    await userEvent.type(await screen.findByLabelText('Title'), 'Need help with a matter')
    await userEvent.type(screen.getByLabelText(/^Text/), 'Call my client on 9876543210 for the facts.')
    await userEvent.click(screen.getByLabelText('This post does not identify any client or case'))
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/community/posts')).toHaveLength(1))
    const form = calls(fetchMock, 'POST', '/community/posts')[0].init?.body as FormData
    expect(form.get('no_client_details')).toBe('1')
    expect(form.get('category')).toBe('criminal-law')
    const text = screen.getByLabelText(/^Text/)
    await waitFor(() => expect(text).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByText('Remove the phone number before posting. Community posts must not identify a client or a case.')).toBeInTheDocument()
  })
})
