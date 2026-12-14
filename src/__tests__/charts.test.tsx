import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LineChart } from '@/components/ui'

describe('LineChart', () => {
  it('shows about seven date labels for a month, ending with the last day, and keeps every day in the data table', () => {
    const labels = Array.from({ length: 30 }, (_, i) => `Day ${i + 1}`)
    render(<LineChart title="New accounts" description="Per day" labels={labels} series={[{ name: 'Advocates', values: labels.map((_, i) => i % 3) }]} />)
    const shown = within(screen.getByTestId('line-chart-labels')).getAllByText(/^Day /).map((el) => el.textContent)
    expect(shown.length).toBeLessThanOrEqual(8)
    expect(shown.at(-1)).toBe('Day 30')
    expect(screen.getByRole('table', { hidden: true })).toHaveTextContent('Day 17')
  })

  it('shows every label when there are only a few', () => {
    render(<LineChart title="Week" labels={['Mon', 'Tue', 'Wed']} series={[{ name: 'A', values: [1, 2, 3] }]} />)
    expect(within(screen.getByTestId('line-chart-labels')).getAllByText(/^(Mon|Tue|Wed)$/)).toHaveLength(3)
  })
})
