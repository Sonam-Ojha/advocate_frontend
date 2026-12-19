import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Plus } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, IconButton, Input, Pagination, Select, TabPanel, Tabs, Textarea } from '@/components/ui'
import { initialsOf } from '@/lib/initials'

describe('UI components', () => {
  it('Button fires clicks and blocks them while loading', async () => {
    const onClick = vi.fn()
    const { rerender } = render(
      <Button icon={Plus} onClick={onClick}>
        Save
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('bg-primary', 'rounded-control')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)

    rerender(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    )
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it('Button variants use semantic tokens', () => {
    render(
      <>
        <Button variant="secondary">A</Button>
        <Button variant="danger">B</Button>
      </>,
    )
    expect(screen.getByRole('button', { name: 'A' })).toHaveClass('bg-surface', 'border-border')
    expect(screen.getByRole('button', { name: 'B' })).toHaveClass('bg-danger')
  })

  it('IconButton has an accessible name', () => {
    render(<IconButton icon={Plus} label="Add" />)
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })

  it('Input links its label, hint and error', () => {
    const { rerender } = render(<Input label="Email" hint="We never share it" />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAccessibleDescription('We never share it')
    expect(input).not.toHaveAttribute('aria-invalid')

    rerender(<Input label="Email" hint="We never share it" error="Enter a valid email" />)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Enter a valid email')
    expect(input).toHaveClass('rounded-control')
  })

  it('Select renders a labelled native select', () => {
    render(
      <Select label="Court">
        <option value="a">A</option>
      </Select>,
    )
    expect(screen.getByRole('combobox', { name: 'Court' })).toBeInTheDocument()
  })

  it('Card uses the 16px card radius and a subtle shadow; its header is a fixed-height bar with the title only', () => {
    const { container } = render(
      <Card>
        <CardHeader title="Recent" />
      </Card>,
    )
    expect(container.firstChild).toHaveClass('rounded-card', 'shadow-card', 'bg-surface')
    expect(screen.getByRole('heading', { level: 2, name: 'Recent' }).parentElement).toHaveClass('min-h-14', 'border-b')
  })

  it('Badge and Alert apply tones; Alert exposes its role', () => {
    render(
      <>
        <Badge tone="success">Paid</Badge>
        <Alert tone="danger" role="alert">
          Failed
        </Alert>
      </>,
    )
    expect(screen.getByText('Paid')).toHaveClass('bg-success-soft', 'text-success-strong')
    expect(screen.getByRole('alert')).toHaveTextContent('Failed')
  })

  it('EmptyState renders a heading at the requested level', () => {
    render(<EmptyState icon={Plus} as="h1" title="Nothing yet" description="Later" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Nothing yet' })).toBeInTheDocument()
  })

  it('Avatar shows initials, including Devanagari names', () => {
    expect(initialsOf('Asha Verma')).toBe('AV')
    expect(initialsOf('  priya  ')).toBe('P')
    expect(initialsOf('राम कुमार')).toBe('रक')
    expect(initialsOf('')).toBe('')
    const { container } = render(<Avatar name="Asha Verma" />)
    expect(container).toHaveTextContent('AV')
  })

  it('Pagination summarises the range and moves between pages', async () => {
    const onChange = vi.fn()
    const { rerender, container } = render(<Pagination page={1} lastPage={3} total={42} perPage={15} onChange={onChange} />)
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    expect(nav).toHaveTextContent('Showing 1–15 of 42')
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(onChange).toHaveBeenCalledWith(2)

    rerender(<Pagination page={3} lastPage={3} total={42} perPage={15} onChange={onChange} />)
    expect(nav).toHaveTextContent('Showing 31–42 of 42')
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

    // Nothing to page through: no pager at all.
    rerender(<Pagination page={1} lastPage={1} total={4} perPage={15} onChange={onChange} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('Tabs follow the WAI-ARIA pattern, including arrow keys', async () => {
    const onChange = vi.fn()
    render(
      <>
        <Tabs
          label="Case sections"
          value="overview"
          onChange={onChange}
          items={[
            { value: 'overview', label: 'Overview' },
            { value: 'notes', label: 'Notes', count: 3 },
          ]}
        />
        <TabPanel label="Case sections" value="overview">
          Overview content
        </TabPanel>
      </>,
    )
    const overview = screen.getByRole('tab', { name: 'Overview' })
    expect(overview).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Notes 3' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tabpanel', { name: 'Overview' })).toHaveTextContent('Overview content')

    overview.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenCalledWith('notes')
    await userEvent.click(screen.getByRole('tab', { name: 'Notes 3' }))
    expect(onChange).toHaveBeenLastCalledWith('notes')
  })

  it('Tabs scroll the selected tab into view when the list is wider than the screen', () => {
    const scrolled = vi.fn()
    const rect = (left: number, width: number) => ({ left, right: left + width, width, top: 0, bottom: 44, height: 44, x: left, y: 0, toJSON: () => ({}) })
    const spyRect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'tablist') return rect(0, 300)
      return this.textContent === 'Audit log' ? rect(380, 100) : rect(0, 100)
    })
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft')
    Object.defineProperty(HTMLElement.prototype, 'scrollLeft', { configurable: true, get: () => 0, set: scrolled })
    try {
      render(
        <Tabs
          label="Chamber sections"
          value="audit"
          onChange={vi.fn()}
          items={[
            { value: 'overview', label: 'Overview' },
            { value: 'members', label: 'Members' },
            { value: 'audit', label: 'Audit log' },
          ]}
        />,
      )
      // The audit tab ends at 480 px, the list at 300 px: the list (not the page) scrolls by 180 px.
      expect(scrolled).toHaveBeenCalledWith(180)
    } finally {
      delete (HTMLElement.prototype as { scrollLeft?: number }).scrollLeft
      if (original) Object.defineProperty(Element.prototype, 'scrollLeft', original)
      spyRect.mockRestore()
    }
  })

  it('Textarea is labelled and announces its error', () => {
    render(<Textarea label="Note" hint="Shown to the client" error="Write a note." />)
    const field = screen.getByRole('textbox', { name: 'Note' })
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(/Write a note\./)
  })
})
