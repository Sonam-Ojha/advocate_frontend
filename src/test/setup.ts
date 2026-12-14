import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import i18n, { loadHindi } from '@/lib/i18n'

// Phase 15: Hindi is a lazily loaded chunk in the app; tests register it up front so switching is synchronous
// (Phase 16: together with the module string files).
i18n.addResourceBundle('hi', 'common', await loadHindi(), true, true)

// The whole suite runs in parallel jsdom workers; the 1 s default made busy runs flaky.
configure({ asyncUtilTimeout: 3000 })

beforeEach(async () => {
  // The network is never reached from tests; each test stubs what it needs.
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('fetch not mocked'))))
  await i18n.changeLanguage('en')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})
