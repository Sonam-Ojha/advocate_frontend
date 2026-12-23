import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RichText } from '@/features/ai/RichText'

describe('RichText (AI answers)', () => {
  it('shows Markdown headings as bold lines and drops rules, never the raw marks', () => {
    const { container } = render(<RichText text={'## Which Act?\nSection 376 of the **IPC**.\n\n---\n### Punishment ##\n- Seven years\n- Fine'} />)

    expect(container.textContent).not.toContain('#')
    expect(container.textContent).not.toContain('---')
    expect(screen.getByText('Which Act?')).toHaveClass('font-semibold')
    expect(screen.getByText('Punishment')).toHaveClass('font-semibold')
    expect(screen.getByText('IPC').tagName).toBe('STRONG')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Seven years', 'Fine'])
  })

  it('keeps a hash that does not start a heading', () => {
    render(<RichText text="Ask about case #12 or section 138." />)
    expect(screen.getByText('Ask about case #12 or section 138.')).toBeInTheDocument()
  })
})
