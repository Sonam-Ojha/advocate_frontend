import { describe, expect, it } from 'vitest'
import { notificationHref } from '@/features/notifications/links'

describe('notification links', () => {
  it('maps known link types to pages of the right portal', () => {
    expect(notificationHref({ type: 'chat', conversation: 'c-1' }, 'advocate')).toBe('/advocate/chat/c-1')
    expect(notificationHref({ type: 'post', post: 'p-1' }, 'advocate')).toBe('/advocate/community/posts/p-1')
    expect(notificationHref({ type: 'group', group: 'g-1' }, 'advocate')).toBe('/advocate/chat/g-1')
    expect(notificationHref({ type: 'group_invitation', group: 'g-1' }, 'advocate')).toBe('/advocate/chat/groups/discover')
    expect(notificationHref({ type: 'advocate', advocate: 'a-1' }, 'advocate')).toBe('/advocate/network/advocates/a-1')
    expect(notificationHref({ type: 'case', case: 'k-1' }, 'advocate')).toBe('/advocate/cases/k-1')
  })

  it('gives null for unknown types, missing uuids and pages a portal does not have', () => {
    expect(notificationHref(null, 'advocate')).toBeNull()
    expect(notificationHref({ type: 'brand_new' }, 'advocate')).toBeNull()
    expect(notificationHref({ type: 'post' }, 'advocate')).toBeNull()
    expect(notificationHref({ type: 'post', post: 'p-1' }, 'admin')).toBeNull()
    expect(notificationHref({ type: 'chat', conversation: 'c-1' }, 'admin')).toBeNull()
  })
})
