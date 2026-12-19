import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi, ok } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

const days = ['2026-12-10', '2026-12-11', '2026-12-12']
const series = (...values: number[]) => days.map((date, index) => ({ date, value: values[index] }))
const people = { total: 3, active: 2, suspended: 1, deactivated: 0, new_in_range: 2, signed_in_in_range: 1 }

const dashboard = {
  range: { from: '2026-12-10', to: '2026-12-12', timezone: 'Asia/Kolkata' },
  generated_at: '2026-12-12T06:00:00+00:00',
  currency: 'INR',
  sections: {
    people: { advocate: { ...people, verified: 1 }, registrations: { advocate: series(0, 1, 1) }, sign_ins: series(1, 0, 2) },
    usage: { cases: { in_range: 4, series: series(1, 1, 2) }, hearings: { in_range: 2, series: series(0, 2, 0) }, tasks: { in_range: 0, series: series(0, 0, 0) } },
    billing: {
      active: 5,
      trial: 1,
      complimentary: 0,
      payments_in_range: 2,
      revenue_minor_in_range: 150_000,
      failed_payments_in_range: 0,
      revenue: series(0, 100_000, 50_000),
      plans: [{ name: 'Gold', count: 5 }],
    },
    ai: { requests: 3, failed: 0, tokens: 900, users: 2, cost_usd: 0.0123, series: { requests: series(1, 1, 1), cost_usd: series(0.004, 0.004, 0.0043) } },
  },
}

describe('Super Admin dashboard', () => {
  it('shows the figures and the daily charts from the server', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/admin/dashboard') return ok(dashboard)
      if (path === '/account/notifications') return { body: { success: true, data: [], meta: { unread_count: 0 } } }
      if (path === '/chat/unread') return ok({ conversations: 0, messages: 0 })
      return undefined
    })
    const { container } = renderRoute('/admin', makeUser(['super_admin'], [], { name: 'Platform Admin' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'App usage' })).toBeInTheDocument()
    expect(container.querySelector('[data-layout="portal-admin"]')).toHaveClass('bg-console')
    expect(screen.getByRole('figure', { name: 'Sign-ins per day' })).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'App activity per day' })).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'Revenue per day' })).toBeInTheDocument()
    expect(within(screen.getByRole('figure', { name: 'Subscribers by plan' })).getAllByText('Gold').length).toBeGreaterThan(0)
    expect(screen.getByText('₹1,500.00')).toBeInTheDocument()
    expect(screen.getByText(/\$0\.0123 in the period/)).toBeInTheDocument()
  })
})
