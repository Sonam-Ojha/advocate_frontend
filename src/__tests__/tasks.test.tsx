import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bodyOf, calls, mockApi, ok, paged } from '@/test/api'
import { advocateUser, caseDetail, makeCase, makeTask } from '@/test/fixtures'
import { renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

const members = { items: [{ uuid: 'user-1', name: 'Asha Verma', me: true }, { uuid: 'user-2', name: 'Vikram Rao', me: false }] }

describe('advocate: tasks list', () => {
  it('lists tasks with priority, overdue styling and filters sent to the API', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/tasks') {
        return ok(
          paged([
            makeTask({ priority: 'urgent', due_date: '2026-12-08', overdue: true }),
            makeTask({ uuid: 'task-2', title: 'Call the client', priority: 'low', status: 'in_progress', due_date: null, case: null }),
          ]),
        )
      }
    })
    renderRoute('/advocate/tasks', advocateUser())

    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Tasks' })
    const [first, second] = within(list).getAllByTestId('task-row')
    expect(within(first).getByRole('link', { name: 'File vakalatnama' })).toHaveAttribute('href', '/advocate/tasks/task-1/edit')
    expect(within(first).getByText('Urgent')).toBeInTheDocument()
    expect(within(first).getByText('Overdue')).toBeInTheDocument()
    expect(within(first).getByText(/Due 8 Dec 2026/)).toHaveClass('text-danger-strong')
    expect(within(first).getByRole('link', { name: 'Sharma v. State of UP' })).toHaveAttribute('href', '/advocate/cases/case-1')
    expect(within(second).getByText('In progress')).toBeInTheDocument()
    expect(within(second).getByText('No due date')).toBeInTheDocument()

    const first_call = calls(fetchMock, 'GET', '/tasks')[0]
    expect(first_call.url.searchParams.get('status')).toBe('active')
    expect(first_call.url.searchParams.get('sort')).toBe('due')

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'completed')
    await userEvent.selectOptions(screen.getByLabelText('Due'), 'overdue')
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'urgent')
    await userEvent.selectOptions(screen.getByLabelText('Assigned to'), 'me')
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'priority')
    await waitFor(() => {
      const last = calls(fetchMock, 'GET', '/tasks').at(-1)!.url.searchParams
      expect([last.get('status'), last.get('due'), last.get('priority'), last.get('assigned'), last.get('sort')]).toEqual([
        'completed',
        'overdue',
        'urgent',
        'me',
        'priority',
      ])
    })

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'vakalat')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/tasks').at(-1)!.url.searchParams.get('q')).toBe('vakalat'))
  })

  it('completes and reopens tasks with the checkbox', async () => {
    let done = false
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/tasks') return ok(paged([makeTask({ status: done ? 'completed' : 'open' })]))
      if (method === 'POST' && path === '/tasks/task-1/complete') {
        done = true
        return ok({ task: makeTask({ status: 'completed' }) })
      }
      if (method === 'POST' && path === '/tasks/task-1/reopen') {
        done = false
        return ok({ task: makeTask() })
      }
    })
    renderRoute('/advocate/tasks?status=all', advocateUser())

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mark “File vakalatnama” as completed' }))
    const reopen = await screen.findByRole('checkbox', { name: 'Reopen “File vakalatnama”' })
    expect(reopen).toBeChecked()
    expect(screen.getByRole('link', { name: 'File vakalatnama' })).toHaveClass('line-through')
    expect(calls(fetchMock, 'POST', '/tasks/task-1/complete')).toHaveLength(1)

    await userEvent.click(reopen)
    expect(await screen.findByRole('checkbox', { name: 'Mark “File vakalatnama” as completed' })).not.toBeChecked()
    expect(calls(fetchMock, 'POST', '/tasks/task-1/reopen')).toHaveLength(1)
  })

  it('shows an honest empty state', async () => {
    mockApi(({ path }) => (path === '/tasks' ? ok(paged([])) : undefined))
    renderRoute('/advocate/tasks', advocateUser())
    expect(await screen.findByRole('heading', { name: 'No tasks yet' })).toBeInTheDocument()
  })
})

describe('advocate: task form', () => {
  it('validates, then creates a task with a case, due time and assignee', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/practice/members') return ok(members)
      if (method === 'GET' && path === '/cases') return ok(paged(search.get('q') ? [makeCase()] : []))
      if (method === 'POST' && path === '/tasks') return ok({ task: makeTask() }, 201)
      if (method === 'GET' && path === '/tasks') return ok(paged([makeTask()]))
    })
    const { router } = renderRoute('/advocate/tasks/new', advocateUser())

    expect(await screen.findByLabelText('Due time')).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Title/), 'Fi')
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }))
    expect(screen.getByText('Enter a title of at least 3 characters.')).toBeInTheDocument()
    expect(calls(fetchMock, 'POST', '/tasks')).toHaveLength(0)

    await userEvent.type(screen.getByLabelText(/Title/), 'le vakalatnama')
    await userEvent.type(screen.getByLabelText('Details'), 'Get it signed first.')
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'urgent')
    await userEvent.type(screen.getByLabelText('Due date'), '2026-12-12')
    await userEvent.type(screen.getByLabelText('Due time'), '17:00')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Case (optional)' }), 'sharma')
    await userEvent.click(await within(screen.getByRole('list', { name: 'Matching cases' })).findByRole('button', { name: /Sharma v. State of UP/ }))
    await waitFor(() => expect(screen.getByLabelText('Assigned to')).toHaveValue('user-1'))
    await userEvent.selectOptions(screen.getByLabelText('Assigned to'), 'user-2')
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/tasks'))
    expect(bodyOf(calls(fetchMock, 'POST', '/tasks')[0])).toEqual({
      title: 'File vakalatnama',
      description: 'Get it signed first.',
      priority: 'urgent',
      due_date: '2026-12-12',
      due_time: '17:00',
      case_id: 'case-1',
      assigned_to: 'user-2',
    })
  })

  it('edits a task’s status and deletes a task after confirmation', async () => {
    const fetchMock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practice/members') return ok(members)
      if (method === 'GET' && path === '/tasks/task-1') return ok({ task: makeTask({ case: null }) })
      if (method === 'PATCH' && path === '/tasks/task-1') return ok({ task: makeTask({ status: 'in_progress' }) })
      if (method === 'DELETE' && path === '/tasks/task-1') return ok(null)
      if (method === 'GET' && path === '/tasks') return ok(paged([]))
    })
    const { router } = renderRoute('/advocate/tasks/task-1/edit', advocateUser())

    await userEvent.selectOptions(await screen.findByLabelText('Status'), 'in_progress')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/tasks/task-1')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/tasks/task-1')[0])).toMatchObject({ status: 'in_progress', title: 'File vakalatnama', case_id: null })
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/tasks'))

    await router.navigate('/advocate/tasks/task-1/edit')
    // Wait for the edit form to settle (the task reloads after the save) before asking to delete.
    await screen.findByDisplayValue('File vakalatnama')
    await waitFor(() => expect(calls(fetchMock, 'GET', '/tasks/task-1').length).toBeGreaterThan(1))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(calls(fetchMock, 'DELETE', '/tasks/task-1')).toHaveLength(0)
    // The form is rebuilt when the reloaded task arrives; if that closed the question, ask again.
    const confirm = await waitFor(async () => {
      const open = screen.queryByRole('group', { name: 'Delete this task? This cannot be undone.' })
      if (open) return open
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
      return screen.getByRole('group', { name: 'Delete this task? This cannot be undone.' })
    })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/tasks/task-1')).toHaveLength(1))
    await waitFor(() => expect(router.state.location.pathname).toBe('/advocate/tasks'))
  })
})

describe('advocate: case tasks tab', () => {
  it('lists the case’s tasks and quick-adds one linked to the case', async () => {
    const fetchMock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok(caseDetail())
      if (method === 'GET' && path === '/tasks') {
        expect(search.get('case')).toBe('case-1')
        return ok(paged([makeTask()]))
      }
      if (method === 'POST' && path === '/tasks') return ok({ task: makeTask({ uuid: 'task-9' }) }, 201)
    })
    renderRoute('/advocate/cases/case-1?tab=tasks', advocateUser())

    const list = await screen.findByRole('list', { name: 'Tasks of this case' })
    expect(within(list).getByRole('link', { name: 'File vakalatnama' })).toBeInTheDocument()
    // The case is implied on its own page.
    expect(within(list).queryByRole('link', { name: 'Sharma v. State of UP' })).toBeNull()

    const form = screen.getByRole('form', { name: 'Quick add' })
    await userEvent.type(within(form).getByLabelText('Title'), 'Collect certified copy')
    await userEvent.selectOptions(within(form).getByLabelText('Priority'), 'high')
    await userEvent.type(within(form).getByLabelText('Due date'), '2026-12-15')
    await userEvent.click(within(form).getByRole('button', { name: 'Add task' }))

    await waitFor(() => expect(calls(fetchMock, 'POST', '/tasks')).toHaveLength(1))
    expect(bodyOf(calls(fetchMock, 'POST', '/tasks')[0])).toEqual({
      title: 'Collect certified copy',
      priority: 'high',
      due_date: '2026-12-15',
      case_id: 'case-1',
    })
    await waitFor(() => expect(within(form).getByLabelText('Title')).toHaveValue(''))

    await userEvent.click(screen.getByRole('checkbox', { name: 'Show completed tasks' }))
    await waitFor(() => expect(calls(fetchMock, 'GET', '/tasks').at(-1)!.url.searchParams.get('status')).toBe('all'))
  })

  it('renders the tasks page in Hindi', async () => {
    mockApi(({ path }) => (path === '/tasks' ? ok(paged([makeTask({ priority: 'urgent' })])) : undefined))
    renderRoute('/advocate/tasks', advocateUser({ locale: 'hi' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'कार्य' })).toBeInTheDocument()
    expect(await screen.findByText('अत्यावश्यक')).toBeInTheDocument()
  })
})
