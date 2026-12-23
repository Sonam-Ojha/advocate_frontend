import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { blockedFeature, featureForPath, featureState, type FeatureReason } from '@/features/auth/featureAccess'
import i18n from '@/lib/i18n'
import { mockApi, ok, paged } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const off = (reason: FeatureReason | null) => ({ enabled: false, reason })

afterEach(async () => {
  await i18n.changeLanguage('en')
})

describe('feature access (website)', () => {
  it('counts a missing key as enabled and maps pages to features', () => {
    expect(featureState({ features: undefined }, 'ai_assistant')).toEqual({ enabled: true, reason: null })
    expect(featureState({ features: { community: off(null) } }, 'community')).toEqual({ enabled: false, reason: 'disabled' })
    expect(featureForPath('/advocate/ai/new')).toBe('ai_assistant')
    expect(featureForPath('/advocate/ai/history')).toBe('ai_assistant')
    expect(featureForPath('/advocate/network/profile')).toBeNull()
    expect(featureForPath('/advocate/chat')).toBe('messaging')
    expect(featureForPath('/advocate/aide')).toBeNull()
    expect(featureForPath('/advocate/cases')).toBeNull()
    expect(blockedFeature({ features: { community: { enabled: true, reason: null } } }, '/advocate/community')).toBeNull()
  })

  it('explains a feature switched off on the platform instead of opening the page', async () => {
    mockApi(() => ok(paged([])))
    renderRoute('/advocate/community', makeUser(['advocate'], ['portal.advocate.access'], { features: { community: off('disabled') } }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Community is not available' })).toBeInTheDocument()
    expect(screen.getByText('This feature is turned off on this platform at the moment.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Go to verification' })).not.toBeInTheDocument()
  })

  it('sends an advocate waiting for verification to the verification card', async () => {
    mockApi(() => ok(paged([])))
    renderRoute('/advocate/ai', makeUser(['advocate'], ['portal.advocate.access'], { features: { ai_assistant: off('verification_required') } }))
    expect(await screen.findByText('This feature is available after your enrolment is verified.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to verification' })).toHaveAttribute('href', '/advocate/settings')
  })

  it('explains a restricted account in Hindi', async () => {
    await i18n.changeLanguage('hi')
    mockApi(() => ok(paged([])))
    renderRoute('/advocate/chat', makeUser(['advocate'], ['portal.advocate.access'], { locale: 'hi', features: { messaging: off('restricted') } }))
    expect(await screen.findByRole('heading', { level: 1, name: 'संदेश उपलब्ध नहीं है' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'सत्यापन पर जाएँ' })).not.toBeInTheDocument()
  })
})
